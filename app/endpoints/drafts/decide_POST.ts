// The approval gate. "approve" is the only path in the app that sends a post to Zernio,
// and it runs only when a signed-in person presses Approve on specific drafts.
import superjson from "superjson";
import { requireViewer, ViewerRequiredError } from "@floot/viewer";
import { db } from "../../helpers/db";
import { zernioApi } from "../../helpers/zernioApi";
import { zernioPostBody, type DraftTarget } from "../../helpers/zernioPostBody";
import { validateDraft } from "../../helpers/validateDraft";
import { logActivity } from "../../helpers/logActivity";
import { schema, type OutputType } from "./decide_POST.schema";

export async function handle(request: Request) {
  try {
    const viewer = requireViewer();
    const actorName = viewer.name ?? viewer.email;
    const input = schema.parse(superjson.parse(await request.text()));
    const rows = await db
      .selectFrom("postDrafts")
      .innerJoin("brands", "brands.id", "postDrafts.brandId")
      .selectAll("postDrafts")
      .select(["brands.zernioProfileId as profileId", "brands.brandType as brandType", "brands.name as brandName"])
      .where("postDrafts.id", "in", input.ids)
      .execute();

    const results: OutputType["results"] = [];
    for (const id of input.ids) {
      const row = rows.find((r) => r.id === id);
      if (!row) {
        results.push({ id, outcome: "skipped", message: "Not found" });
        continue;
      }

      if (input.decision === "reject") {
        if (row.status !== "pending_approval") {
          results.push({ id, outcome: "skipped", message: "Only posts waiting for approval can be rejected." });
          continue;
        }
        await db
          .updateTable("postDrafts")
          .set({ status: "rejected", rejectReason: input.reason, decidedById: viewer.userId, decidedByName: actorName, decidedAt: new Date(), updatedAt: new Date() })
          .where("id", "=", id)
          .execute();
        results.push({ id, outcome: "rejected", message: null });
        continue;
      }

      if (input.decision === "cancel") {
        if (!["draft", "pending_approval", "rejected", "failed"].includes(row.status)) {
          results.push({ id, outcome: "skipped", message: "Scheduled posts are cancelled in Zernio." });
          continue;
        }
        await db.updateTable("postDrafts").set({ status: "cancelled", updatedAt: new Date() }).where("id", "=", id).execute();
        results.push({ id, outcome: "cancelled", message: null });
        continue;
      }

      // approve
      if (row.status !== "pending_approval") {
        results.push({ id, outcome: "skipped", message: "Only posts waiting for approval can be approved." });
        continue;
      }
      if (!row.profileId) {
        results.push({ id, outcome: "blocked", message: `${row.brandName} isn't linked to a Zernio profile.` });
        continue;
      }
      const targets = (Array.isArray(row.targets) ? row.targets : []) as DraftTarget[];
      const issues = await validateDraft({
        profileId: row.profileId,
        brandType: row.brandType,
        content: row.content,
        targets,
        mediaUrls: row.mediaUrls,
        firstComment: row.firstComment,
        scheduledFor: row.scheduledFor,
        useQueue: row.useQueue,
      });
      await db.updateTable("postDrafts").set({ validation: issues as never }).where("id", "=", id).execute();
      const blocking = issues.filter((issue) => issue.severity === "error");
      if (blocking.length > 0) {
        results.push({ id, outcome: "blocked", message: blocking.map((issue) => issue.message).join(" ") });
        continue;
      }

      try {
        const body = zernioPostBody({
          draftId: row.id,
          profileId: row.profileId,
          content: row.content,
          targets,
          mediaUrls: row.mediaUrls,
          firstComment: row.firstComment,
          scheduledFor: row.scheduledFor,
          useQueue: row.useQueue,
        });
        const created = await zernioApi.post<{ id?: string; scheduledFor?: string; jobId?: string }>(
          "/posts",
          body,
          `gdm-draft-${row.id}-${row.updatedAt.getTime()}`
        );
        const zernioPostId = created.id ?? null;
        const scheduledFor = created.scheduledFor ? new Date(created.scheduledFor) : row.scheduledFor;
        await db
          .updateTable("postDrafts")
          .set({ status: "scheduled", zernioPostId, scheduledFor, decidedById: viewer.userId, decidedByName: actorName, decidedAt: new Date(), error: null, updatedAt: new Date() })
          .where("id", "=", id)
          .execute();
        if (zernioPostId) {
          const postValues = {
            zernioProfileId: row.profileId,
            brandId: row.brandId,
            status: "scheduled",
            content: row.content.slice(0, 2000),
            platforms: [...new Set(targets.map((t) => t.platform))],
            scheduledFor,
            syncedAt: new Date(),
          };
          await db
            .insertInto("posts")
            .values({ zernioPostId, ...postValues })
            .onConflict((conflict) => conflict.column("zernioPostId").doUpdateSet(postValues))
            .execute();
        }
        results.push({ id, outcome: "scheduled", message: null });
      } catch (error) {
        const message = (error instanceof Error ? error.message : String(error)).slice(0, 1000);
        await db.updateTable("postDrafts").set({ status: "failed", error: message, updatedAt: new Date() }).where("id", "=", id).execute();
        results.push({ id, outcome: "failed", message });
      }
    }

    await logActivity({
      actorId: viewer.userId,
      actorName,
      action: `decision_${input.decision}`,
      entity: "post_drafts",
      entityId: input.ids.join(","),
      detail: { results, reason: input.reason },
    });
    return new Response(superjson.stringify({ results } satisfies OutputType));
  } catch (error) {
    if (error instanceof ViewerRequiredError) throw error;
    return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "Failed" }), { status: 400 });
  }
}
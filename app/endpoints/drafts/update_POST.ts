import superjson from "superjson";
import { requireViewer, ViewerRequiredError } from "@floot/viewer";
import { db } from "../../helpers/db";
import { prepareDraft } from "../../helpers/prepareDraft";
import { logActivity } from "../../helpers/logActivity";
import { schema, type OutputType } from "./update_POST.schema";

const EDITABLE = ["draft", "pending_approval", "rejected", "failed"] as const;

export async function handle(request: Request) {
  try {
    const viewer = requireViewer();
    const input = schema.parse(superjson.parse(await request.text()));
    const existing = await db.selectFrom("postDrafts").select(["id", "status"]).where("id", "=", input.id).executeTakeFirst();
    if (!existing) return new Response(superjson.stringify({ error: "Draft not found" }), { status: 404 });
    if (!(EDITABLE as readonly string[]).includes(existing.status)) {
      return new Response(superjson.stringify({ error: "Scheduled or cancelled posts can't be edited here." }), { status: 409 });
    }

    const prepared = await prepareDraft(input);
    const status = input.submit ? "pending_approval" : "draft";
    await db
      .updateTable("postDrafts")
      .set({
        brandId: prepared.brandId,
        status,
        content: input.content,
        targets: prepared.targets as never,
        mediaUrls: input.mediaUrls,
        firstComment: input.firstComment?.trim() || null,
        scheduledFor: input.useQueue ? null : input.scheduledFor,
        useQueue: input.useQueue,
        validation: prepared.issues as never,
        decidedById: null,
        decidedByName: null,
        decidedAt: null,
        rejectReason: null,
        error: null,
        updatedAt: new Date(),
      })
      .where("id", "=", input.id)
      .execute();

    await logActivity({
      actorId: viewer.userId,
      actorName: viewer.name ?? viewer.email,
      action: input.submit ? "edited_and_submitted" : "edited_draft",
      entity: "post_drafts",
      entityId: String(input.id),
    });
    const output: OutputType = {
      id: input.id,
      status,
      errors: prepared.issues.filter((issue) => issue.severity === "error").length,
      warnings: prepared.issues.filter((issue) => issue.severity === "warning").length,
    };
    return new Response(superjson.stringify(output));
  } catch (error) {
    if (error instanceof ViewerRequiredError) throw error;
    return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "Could not save" }), { status: 400 });
  }
}
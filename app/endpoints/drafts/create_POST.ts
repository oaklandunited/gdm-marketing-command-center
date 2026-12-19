import superjson from "superjson";
import { requireViewer, ViewerRequiredError } from "@floot/viewer";
import { db } from "../../helpers/db";
import { prepareDraft } from "../../helpers/prepareDraft";
import { logActivity } from "../../helpers/logActivity";
import { schema, type OutputType } from "./create_POST.schema";

export async function handle(request: Request) {
  try {
    const viewer = requireViewer();
    const input = schema.parse(superjson.parse(await request.text()));
    const created: OutputType["created"] = [];
    const status = input.submit ? "pending_approval" : "draft";

    // Check every row first so a bad row saves nothing.
    const prepared: Awaited<ReturnType<typeof prepareDraft>>[] = [];
    for (const [index, draft] of input.drafts.entries()) {
      try {
        prepared.push(await prepareDraft(draft));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(input.drafts.length > 1 ? `Row ${index + 1}: ${message}` : message);
      }
    }

    await db.transaction().execute(async (trx) => {
      for (const [index, draft] of input.drafts.entries()) {
        const ready = prepared[index];
        const row = await trx
          .insertInto("postDrafts")
          .values({
            brandId: ready.brandId,
            status,
            source: input.source,
            batchLabel: input.batchLabel,
            content: draft.content,
            targets: ready.targets as never,
            mediaUrls: draft.mediaUrls,
            firstComment: draft.firstComment?.trim() || null,
            scheduledFor: draft.useQueue ? null : draft.scheduledFor,
            useQueue: draft.useQueue,
            validation: ready.issues as never,
            createdById: viewer.userId,
            createdByName: viewer.name ?? viewer.email,
          })
          .returning("id")
          .executeTakeFirstOrThrow();
        created.push({
          id: row.id,
          status,
          errors: ready.issues.filter((issue) => issue.severity === "error").length,
          warnings: ready.issues.filter((issue) => issue.severity === "warning").length,
        });
      }
    });

    await logActivity({
      actorId: viewer.userId,
      actorName: viewer.name ?? viewer.email,
      action: input.submit ? "submitted_for_approval" : "saved_draft",
      entity: "post_drafts",
      entityId: created.map((item) => item.id).join(","),
      detail: { count: created.length, source: input.source, batchLabel: input.batchLabel },
    });
    return new Response(superjson.stringify({ created } satisfies OutputType));
  } catch (error) {
    if (error instanceof ViewerRequiredError) throw error;
    return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "Could not save" }), { status: 400 });
  }
}
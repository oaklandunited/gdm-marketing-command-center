import superjson from "superjson";
import { requireViewer, ViewerRequiredError } from "@floot/viewer";
import { db } from "../../helpers/db";
import { schema, type DraftItem, type OutputType } from "./list_GET.schema";

export async function handle(request: Request) {
  try {
    requireViewer();
    const url = new URL(request.url);
    const input = schema.parse({
      status: url.searchParams.get("status") ?? undefined,
      brand: url.searchParams.get("brand") ?? undefined,
    });

    let query = db
      .selectFrom("postDrafts")
      .innerJoin("brands", "brands.id", "postDrafts.brandId")
      .selectAll("postDrafts")
      .select(["brands.slug as brandSlug", "brands.name as brandName", "brands.color as brandColor", "brands.brandType as brandType"]);
    if (input.status !== "all") query = query.where("postDrafts.status", "=", input.status);
    if (input.brand !== "all") query = query.where("brands.slug", "=", input.brand);
    query =
      input.status === "pending_approval" || input.status === "scheduled" || input.status === "draft"
        ? query.orderBy("postDrafts.scheduledFor", (ob) => ob.asc().nullsLast()).orderBy("postDrafts.id")
        : query.orderBy("postDrafts.updatedAt", "desc");

    const [rows, countRows] = await Promise.all([
      query.limit(200).execute(),
      db.selectFrom("postDrafts").select(["status", db.fn.countAll<string>().as("count")]).groupBy("status").execute(),
    ]);

    const counts: OutputType["counts"] = { draft: 0, pending_approval: 0, scheduled: 0, failed: 0, rejected: 0, cancelled: 0 };
    for (const row of countRows) counts[row.status] = Number(row.count);

    const drafts: DraftItem[] = rows.map((row) => ({
      id: row.id,
      status: row.status,
      source: row.source,
      batchLabel: row.batchLabel,
      brand: { slug: row.brandSlug, name: row.brandName, color: row.brandColor, type: row.brandType },
      content: row.content,
      targets: (Array.isArray(row.targets) ? row.targets : []) as DraftItem["targets"],
      mediaUrls: row.mediaUrls,
      firstComment: row.firstComment,
      scheduledFor: row.scheduledFor,
      useQueue: row.useQueue,
      issues: (Array.isArray(row.validation) ? row.validation : []) as DraftItem["issues"],
      createdByName: row.createdByName,
      createdAt: row.createdAt,
      decidedByName: row.decidedByName,
      decidedAt: row.decidedAt,
      rejectReason: row.rejectReason,
      error: row.error,
      zernioPostId: row.zernioPostId,
    }));
    return new Response(superjson.stringify({ drafts, counts } satisfies OutputType));
  } catch (error) {
    if (error instanceof ViewerRequiredError) throw error;
    return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "Failed" }), { status: 400 });
  }
}
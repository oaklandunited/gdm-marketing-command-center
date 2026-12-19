import superjson from "superjson";
import { requireViewer, ViewerRequiredError } from "@floot/viewer";
import { db } from "../helpers/db";
import { schema, type CalendarItem, type OutputType } from "./calendar_GET.schema";

export async function handle(request: Request) {
  try {
    requireViewer();
    const url = new URL(request.url);
    const input = schema.parse({
      month: url.searchParams.get("month") ?? undefined,
      brand: url.searchParams.get("brand") ?? undefined,
    });
    const [year, month] = input.month.split("-").map(Number);
    // The month grid shows up to a week either side.
    const from = new Date(Date.UTC(year, month - 1, 1) - 8 * 86_400_000);
    const to = new Date(Date.UTC(year, month, 1) + 8 * 86_400_000);

    const brands = await db.selectFrom("brands").selectAll().execute();
    const brandById = new Map(brands.map((brand) => [brand.id, brand]));
    const brandFilter = input.brand === "all" ? null : brands.find((brand) => brand.slug === input.brand)?.id ?? -1;

    let postsQuery = db.selectFrom("posts").selectAll().where("scheduledFor", ">=", from).where("scheduledFor", "<", to);
    let draftsQuery = db
      .selectFrom("postDrafts")
      .selectAll()
      .where("status", "in", ["draft", "pending_approval", "scheduled", "failed"])
      .where("scheduledFor", ">=", from)
      .where("scheduledFor", "<", to);
    if (brandFilter !== null) {
      postsQuery = postsQuery.where("brandId", "=", brandFilter);
      draftsQuery = draftsQuery.where("brandId", "=", brandFilter);
    }
    const [posts, drafts] = await Promise.all([postsQuery.execute(), draftsQuery.execute()]);

    const items: CalendarItem[] = [];
    const zernioIds = new Set(posts.map((post) => post.zernioPostId));
    for (const post of posts) {
      if (!post.scheduledFor) continue;
      const brand = post.brandId != null ? brandById.get(post.brandId) : undefined;
      items.push({
        key: `z-${post.zernioPostId}`,
        kind: "zernio",
        status: post.status,
        draftId: null,
        scheduledFor: post.scheduledFor,
        content: post.content,
        platforms: post.platforms,
        brandName: brand?.name ?? "Unassigned",
        brandColor: brand?.color ?? "#8a8579",
      });
    }
    for (const draft of drafts) {
      if (!draft.scheduledFor || (draft.zernioPostId && zernioIds.has(draft.zernioPostId))) continue;
      const brand = brandById.get(draft.brandId);
      const targets = (Array.isArray(draft.targets) ? draft.targets : []) as { platform?: string }[];
      items.push({
        key: `d-${draft.id}`,
        kind: "draft",
        status: draft.status,
        draftId: draft.id,
        scheduledFor: draft.scheduledFor,
        content: draft.content,
        platforms: [...new Set(targets.map((t) => t.platform).filter((p): p is string => Boolean(p)))],
        brandName: brand?.name ?? "Unassigned",
        brandColor: brand?.color ?? "#8a8579",
      });
    }
    items.sort((a, b) => a.scheduledFor.getTime() - b.scheduledFor.getTime());
    return new Response(superjson.stringify({ items } satisfies OutputType));
  } catch (error) {
    if (error instanceof ViewerRequiredError) throw error;
    return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "Failed" }), { status: 400 });
  }
}
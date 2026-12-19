import superjson from "superjson";
import { requireViewer, ViewerRequiredError } from "@floot/viewer";
import { db } from "../../helpers/db";
import type { OutputType } from "./options_GET.schema";

// Platforms that hold posts. Ads, analytics and CRM connections are left out of the composer.
const POSTING_PLATFORMS = new Set([
  "facebook", "instagram", "linkedin", "twitter", "tiktok", "youtube", "threads",
  "pinterest", "bluesky", "googlebusiness", "snapchat",
]);

export async function handle() {
  try {
    requireViewer();
    const [brands, accounts] = await Promise.all([
      db.selectFrom("brands").selectAll().where("status", "!=", "archived").orderBy("brandType", "asc").orderBy("name").execute(),
      db.selectFrom("socialAccounts").selectAll().where("needsReconnect", "=", false).orderBy("platform").execute(),
    ]);
    const output: OutputType = {
      brands: brands.map((brand) => ({
        slug: brand.slug,
        name: brand.name,
        color: brand.color,
        type: brand.brandType,
        status: brand.status,
        linked: Boolean(brand.zernioProfileId),
        accounts: accounts
          .filter((account) => account.brandId === brand.id && POSTING_PLATFORMS.has(account.platform))
          .map((account) => ({
            accountId: account.zernioAccountId,
            platform: account.platform,
            username: account.displayName ?? account.username,
          })),
      })),
    };
    return new Response(superjson.stringify(output));
  } catch (error) {
    if (error instanceof ViewerRequiredError) throw error;
    return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "Failed" }), { status: 500 });
  }
}
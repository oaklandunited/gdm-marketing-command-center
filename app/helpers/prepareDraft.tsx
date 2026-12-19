// Backend only. Checks a composer/spreadsheet draft against the brand's own
// accounts and runs validation. Shared by create and update.
import { db } from "./db";
import { validateDraft, type DraftIssue } from "./validateDraft";
import type { DraftTarget } from "./zernioPostBody";

export async function prepareDraft(input: {
  brandSlug: string;
  accountIds: string[];
  content: string;
  customContent: { accountId: string; content: string }[];
  mediaUrls: string[];
  firstComment: string | null;
  scheduledFor: Date | null;
  useQueue: boolean;
}): Promise<{ brandId: number; targets: DraftTarget[]; issues: DraftIssue[] }> {
  const brand = await db.selectFrom("brands").selectAll().where("slug", "=", input.brandSlug).executeTakeFirst();
  if (!brand) throw new Error(`Unknown brand "${input.brandSlug}"`);
  if (!brand.zernioProfileId) throw new Error(`${brand.name} isn't linked to a Zernio profile yet.`);
  if (input.content.trim() === "" && input.mediaUrls.length === 0) throw new Error("A post needs text or media.");

  const accounts =
    input.accountIds.length === 0
      ? []
      : await db
          .selectFrom("socialAccounts")
          .selectAll()
          .where("zernioAccountId", "in", input.accountIds)
          .where("brandId", "=", brand.id)
          .execute();
  if (accounts.length !== new Set(input.accountIds).size) {
    throw new Error(`One or more accounts don't belong to ${brand.name}.`);
  }
  const custom = new Map(input.customContent.map((item) => [item.accountId, item.content.trim()]));
  const targets: DraftTarget[] = accounts.map((account) => ({
    accountId: account.zernioAccountId,
    platform: account.platform,
    username: account.displayName ?? account.username,
    customContent: custom.get(account.zernioAccountId) || null,
  }));

  const issues = await validateDraft({
    profileId: brand.zernioProfileId,
    brandType: brand.brandType,
    content: input.content,
    targets,
    mediaUrls: input.mediaUrls,
    firstComment: input.firstComment?.trim() || null,
    scheduledFor: input.scheduledFor,
    useQueue: input.useQueue,
  });
  return { brandId: brand.id, targets, issues };
}
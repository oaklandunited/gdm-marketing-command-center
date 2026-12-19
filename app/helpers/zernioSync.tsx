// Backend only. Pulls profiles, accounts, health, metrics, posts and ad metrics
// from Zernio into the database. Read-only on Zernio's side.
// Runs on a schedule (static/__dev/scheduled-jobs.json) and from the Sync button.
import { db } from "./db";
import { zernioApi } from "./zernioApi";
import { easternDate } from "./easternDate";

type ZProfile = { id: string; name: string };
type ZAccount = {
  id: string;
  platform: string;
  profileId: string;
  username?: string | null;
  displayName?: string | null;
  status?: string | null;
  needsReconnection?: boolean;
  tokenExpiresAt?: string | null;
  followersCount?: number | null;
};
type ZHealth = {
  id: string;
  status?: string;
  needsReconnect?: boolean;
  tokenExpiresAt?: string | null;
  issues?: string[];
};
type ZShareCard = {
  exposure?: { metric?: string; value?: number };
  followers?: { total?: number; gained?: number };
  engagementRate?: number;
  postsPublished?: number;
  dataAsOf?: string | null;
};
type ZPost = {
  id: string;
  status: string;
  content?: string | null;
  profileId?: string | null;
  scheduledFor?: string | null;
  platforms?: Array<{ platform?: string }>;
};
type ZAdAccount = {
  id: string;
  platform: string;
  platformAdAccountId?: string | null;
  name?: string | null;
  currency?: string | null;
};
type ZAdDay = {
  date: string;
  currency?: string | null;
  spend?: number;
  impressions?: number;
  clicks?: number;
  conversions?: number;
};

const PERIODS = [7, 30, 90];
const EMPTY_CARD: ZShareCard = {};

export type ZernioSyncResult = {
  runId: number;
  status: "succeeded" | "failed";
  summary: {
    profiles: number;
    accounts: number;
    linkedBrands: number;
    snapshots: number;
    posts: number;
    adAccounts: number;
    adDays: number;
    warnings: string[];
  };
  error: string | null;
};

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

async function shareCard(profileId: string, fromDate: string, toDate: string) {
  try {
    return await zernioApi.request<ZShareCard>("/metrics/share-card", {
      profileId,
      fromDate,
      toDate,
    });
  } catch (error) {
    // A period with no activity answers 422 share_card_empty: that is zero, not a failure.
    if ((error as { code?: string }).code === "share_card_empty") return EMPTY_CARD;
    throw error;
  }
}

export async function zernioSync(triggeredBy: string = "schedule"): Promise<ZernioSyncResult> {
  const runStart = new Date();
  const run = await db
    .insertInto("syncRuns")
    .values({ triggeredBy, status: "running", startedAt: runStart })
    .returning("id")
    .executeTakeFirstOrThrow();

  const summary: ZernioSyncResult["summary"] = {
    profiles: 0,
    accounts: 0,
    linkedBrands: 0,
    snapshots: 0,
    posts: 0,
    adAccounts: 0,
    adDays: 0,
    warnings: [],
  };
  const warn = (section: string, error: unknown) =>
    summary.warnings.push(`${section}: ${errorText(error)}`.slice(0, 500));

  try {
    const today = easternDate(0);
    const profiles = await zernioApi.listAll<ZProfile>("/profiles");
    summary.profiles = profiles.length;

    // Link brands to Zernio profiles: by stored id, else by matching name or slug.
    const brands = await db.selectFrom("brands").selectAll().execute();
    for (const profile of profiles) {
      if (brands.some((brand) => brand.zernioProfileId === profile.id)) continue;
      const name = profile.name.trim().toLowerCase();
      const match = brands.find(
        (brand) =>
          !brand.zernioProfileId &&
          (brand.name.toLowerCase() === name || brand.slug === name)
      );
      if (match) {
        await db
          .updateTable("brands")
          .set({ zernioProfileId: profile.id, updatedAt: new Date() })
          .where("id", "=", match.id)
          .execute();
        match.zernioProfileId = profile.id;
      }
    }
    const brandByProfile = new Map(
      brands
        .filter((brand) => brand.zernioProfileId)
        .map((brand) => [brand.zernioProfileId as string, brand])
    );

    // Accounts and their health.
    const accounts = await zernioApi.listAll<ZAccount>("/accounts");
    let health: ZHealth[] = [];
    try {
      health = await zernioApi.listAll<ZHealth>("/account-health");
    } catch (error) {
      warn("Account health", error);
    }
    const healthById = new Map(health.map((item) => [item.id, item]));
    const accountsPerProfile = new Map<string, number>();

    for (const account of accounts) {
      const accountHealth = healthById.get(account.id);
      const brand = brandByProfile.get(account.profileId);
      accountsPerProfile.set(account.profileId, (accountsPerProfile.get(account.profileId) ?? 0) + 1);
      const values = {
        zernioProfileId: account.profileId,
        brandId: brand?.id ?? null,
        platform: account.platform,
        username: account.username ?? null,
        displayName: account.displayName ?? null,
        connectionStatus: account.status ?? null,
        healthStatus: accountHealth?.status ?? null,
        needsReconnect: Boolean(accountHealth?.needsReconnect ?? account.needsReconnection),
        tokenExpiresAt: accountHealth?.tokenExpiresAt ?? account.tokenExpiresAt ?? null,
        followersCount: account.followersCount ?? null,
        issues: accountHealth?.issues ?? [],
        lastSyncedAt: runStart,
      };
      await db
        .insertInto("socialAccounts")
        .values({ zernioAccountId: account.id, ...values })
        .onConflict((conflict) => conflict.column("zernioAccountId").doUpdateSet(values))
        .execute();
    }
    summary.accounts = accounts.length;
    await db.deleteFrom("socialAccounts").where("lastSyncedAt", "<", runStart).execute();

    // Brand status follows its connections (paused and archived are left alone).
    for (const brand of brands) {
      if (!brand.zernioProfileId || brand.status === "paused" || brand.status === "archived") continue;
      const next = (accountsPerProfile.get(brand.zernioProfileId) ?? 0) > 0 ? "live" : "connecting";
      if (next !== brand.status) {
        await db
          .updateTable("brands")
          .set({ status: next, updatedAt: new Date() })
          .where("id", "=", brand.id)
          .execute();
      }
    }

    const linked = brands.filter(
      (brand) =>
        brand.zernioProfileId &&
        brand.status !== "archived" &&
        (accountsPerProfile.get(brand.zernioProfileId) ?? 0) > 0
    );
    summary.linkedBrands = linked.length;
    const profilesWithPostsSynced: string[] = [];

    for (const brand of linked) {
      const profileId = brand.zernioProfileId as string;

      // Social metrics for 7, 30 and 90 days, each with the period before it.
      for (const days of PERIODS) {
        try {
          const current = await shareCard(profileId, easternDate(-(days - 1)), today);
          const previous = await shareCard(profileId, easternDate(-(2 * days - 1)), easternDate(-days));
          const values = {
            fromDate: easternDate(-(days - 1)),
            toDate: today,
            exposureMetric: current.exposure?.metric ?? null,
            exposure: Math.round(current.exposure?.value ?? 0),
            followersTotal: Math.round(current.followers?.total ?? 0),
            followersGained: Math.round(current.followers?.gained ?? 0),
            engagementRate: current.engagementRate ?? 0,
            postsPublished: Math.round(current.postsPublished ?? 0),
            prevExposure: Math.round(previous.exposure?.value ?? 0),
            prevFollowersGained: Math.round(previous.followers?.gained ?? 0),
            prevEngagementRate: previous.engagementRate ?? 0,
            prevPostsPublished: Math.round(previous.postsPublished ?? 0),
            dataAsOf: current.dataAsOf ?? null,
            capturedAt: new Date(),
          };
          await db
            .insertInto("metricSnapshots")
            .values({ brandId: brand.id, periodDays: days, ...values })
            .onConflict((conflict) => conflict.columns(["brandId", "periodDays"]).doUpdateSet(values))
            .execute();
          summary.snapshots++;
        } catch (error) {
          warn(`${brand.name} ${days}-day metrics`, error);
        }
      }

      // Scheduled posts (next 30 days) and failed posts (last 30 days). /posts wants ISO datetimes.
      try {
        const nowIso = runStart.toISOString();
        const scheduled = await zernioApi.listAll<ZPost>(
          "/posts",
          {
            profileId,
            status: "scheduled",
            fromDate: nowIso,
            toDate: new Date(runStart.getTime() + 30 * 86_400_000).toISOString(),
            sort: "scheduled-asc",
          },
          3
        );
        const failed = await zernioApi.listAll<ZPost>(
          "/posts",
          {
            profileId,
            status: "failed",
            fromDate: new Date(runStart.getTime() - 30 * 86_400_000).toISOString(),
            toDate: nowIso,
          },
          2
        );
        for (const post of [...scheduled, ...failed]) {
          const values = {
            zernioProfileId: post.profileId ?? profileId,
            brandId: brand.id,
            status: post.status,
            content: post.content ? post.content.slice(0, 2000) : null,
            platforms: [
              ...new Set((post.platforms ?? []).map((item) => item.platform).filter((p): p is string => Boolean(p))),
            ],
            scheduledFor: post.scheduledFor ?? null,
            syncedAt: runStart,
          };
          await db
            .insertInto("posts")
            .values({ zernioPostId: post.id, ...values })
            .onConflict((conflict) => conflict.column("zernioPostId").doUpdateSet(values))
            .execute();
          summary.posts++;
        }
        profilesWithPostsSynced.push(profileId);
      } catch (error) {
        warn(`${brand.name} posts`, error);
      }

      // Ad accounts and their daily metrics for the last 90 days.
      try {
        const adAccounts = await zernioApi.listAll<ZAdAccount>("/ad-accounts", { profileId });
        for (const adAccount of adAccounts) {
          const accountValues = {
            zernioProfileId: profileId,
            brandId: brand.id,
            platform: adAccount.platform,
            name: adAccount.name ?? null,
            currency: adAccount.currency ?? null,
            platformAdAccountId: adAccount.platformAdAccountId ?? null,
            lastSyncedAt: runStart,
          };
          await db
            .insertInto("adAccounts")
            .values({ zernioAdAccountId: adAccount.id, ...accountValues })
            .onConflict((conflict) => conflict.column("zernioAdAccountId").doUpdateSet(accountValues))
            .execute();
          summary.adAccounts++;

          try {
            const metrics = await zernioApi.request<{ daily?: ZAdDay[] }>("/metrics/ad-accounts", {
              adAccountId: adAccount.id,
              fromDate: easternDate(-89),
              toDate: today,
              granularity: "day",
            });
            for (const day of metrics.daily ?? []) {
              const dayValues = {
                brandId: brand.id,
                currency: day.currency ?? adAccount.currency ?? null,
                spend: day.spend ?? 0,
                impressions: Math.round(day.impressions ?? 0),
                clicks: Math.round(day.clicks ?? 0),
                conversions: day.conversions ?? 0,
              };
              await db
                .insertInto("adDaily")
                .values({ zernioAdAccountId: adAccount.id, date: day.date.slice(0, 10), ...dayValues })
                .onConflict((conflict) => conflict.columns(["zernioAdAccountId", "date"]).doUpdateSet(dayValues))
                .execute();
              summary.adDays++;
            }
          } catch (error) {
            warn(`${brand.name} ${adAccount.platform} ad metrics`, error);
          }
        }
      } catch (error) {
        warn(`${brand.name} ad accounts`, error);
      }
    }

    // Drop scheduled/failed posts that Zernio no longer lists, for profiles synced cleanly.
    if (profilesWithPostsSynced.length > 0) {
      await db
        .deleteFrom("posts")
        .where("syncedAt", "<", runStart)
        .where("status", "in", ["scheduled", "failed"])
        .where("zernioProfileId", "in", profilesWithPostsSynced)
        .execute();
    }

    await db
      .updateTable("syncRuns")
      .set({ status: "succeeded", finishedAt: new Date(), summary })
      .where("id", "=", run.id)
      .execute();
    return { runId: run.id, status: "succeeded", summary, error: null };
  } catch (error) {
    const message = errorText(error).slice(0, 1000);
    await db
      .updateTable("syncRuns")
      .set({ status: "failed", finishedAt: new Date(), summary, error: message })
      .where("id", "=", run.id)
      .execute();
    return { runId: run.id, status: "failed", summary, error: message };
  }
}
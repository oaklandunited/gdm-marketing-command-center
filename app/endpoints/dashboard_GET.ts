import superjson from "superjson";
import { requireViewer, ViewerRequiredError } from "@floot/viewer";
import { db } from "../helpers/db";
import { easternDate } from "../helpers/easternDate";
import { schema, type AlertItem, type BrandSummary, type OutputType } from "./dashboard_GET.schema";

const DAY_MS = 86_400_000;

function toDateKey(value: Date | string) {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

export async function handle(request: Request) {
  try {
    requireViewer();
    const url = new URL(request.url);
    const input = schema.parse({
      brand: url.searchParams.get("brand") ?? undefined,
      days: url.searchParams.get("days") ?? undefined,
    });
    const days = input.days;
    const now = new Date();
    const fromDate = easternDate(-(days - 1));
    const toDate = easternDate(0);
    const prevFromDate = easternDate(-(2 * days - 1));
    const prevToDate = easternDate(-days);

    const allBrands = await db.selectFrom("brands").selectAll().where("status", "!=", "archived").orderBy("brandType", "asc").orderBy("name").execute();
    const brands = input.brand === "all" ? allBrands : allBrands.filter((brand) => brand.slug === input.brand);
    if (input.brand !== "all" && brands.length === 0) {
      return new Response(superjson.stringify({ error: `Unknown brand "${input.brand}"` }), { status: 404 });
    }
    const brandIds = brands.map((brand) => brand.id);
    const brandById = new Map(allBrands.map((brand) => [brand.id, brand]));
    const safeIds = brandIds.length > 0 ? brandIds : [-1];

    const [snapshots, accounts, upcoming, failed, adRows, lastRun] = await Promise.all([
      db.selectFrom("metricSnapshots").selectAll().where("periodDays", "=", days).where("brandId", "in", safeIds).execute(),
      db.selectFrom("socialAccounts").selectAll().orderBy("platform").execute(),
      db
        .selectFrom("posts")
        .selectAll()
        .where("status", "=", "scheduled")
        .where("brandId", "in", safeIds)
        .where("scheduledFor", ">=", now)
        .where("scheduledFor", "<=", new Date(now.getTime() + 14 * DAY_MS))
        .orderBy("scheduledFor")
        .limit(40)
        .execute(),
      db
        .selectFrom("posts")
        .selectAll()
        .where("status", "=", "failed")
        .where("brandId", "in", safeIds)
        .orderBy("scheduledFor", "desc")
        .limit(10)
        .execute(),
      db
        .selectFrom("adDaily")
        .selectAll()
        .where("brandId", "in", safeIds)
        .where("date", ">=", new Date(`${prevFromDate}T00:00:00Z`))
        .where("date", "<=", new Date(`${toDate}T00:00:00Z`))
        .execute(),
      db.selectFrom("syncRuns").selectAll().orderBy("startedAt", "desc").limit(1).executeTakeFirst(),
    ]);

    // Ads: current vs previous period, plus a day-by-day series aligned by position.
    const spendByDay = new Map<string, { spend: number; clicks: number; conversions: number }>();
    let currency = "USD";
    for (const row of adRows) {
      const key = toDateKey(row.date);
      const entry = spendByDay.get(key) ?? { spend: 0, clicks: 0, conversions: 0 };
      entry.spend += Number(row.spend);
      entry.clicks += Number(row.clicks);
      entry.conversions += Number(row.conversions);
      spendByDay.set(key, entry);
      if (row.currency) currency = row.currency;
    }
    const adSeries: OutputType["adSeries"] = [];
    let adSpend = 0, prevAdSpend = 0, adClicks = 0, adConversions = 0, prevAdConversions = 0;
    for (let index = 0; index < days; index++) {
      const date = easternDate(-(days - 1) + index);
      const prevDate = easternDate(-(2 * days - 1) + index);
      const current = spendByDay.get(date);
      const previous = spendByDay.get(prevDate);
      adSpend += current?.spend ?? 0;
      adClicks += current?.clicks ?? 0;
      adConversions += current?.conversions ?? 0;
      prevAdSpend += previous?.spend ?? 0;
      prevAdConversions += previous?.conversions ?? 0;
      adSeries.push({ date, spend: round2(current?.spend ?? 0), previousSpend: round2(previous?.spend ?? 0) });
    }

    // Social KPIs: sums across brands; engagement rate weighted by exposure.
    const sum = (pick: (s: (typeof snapshots)[number]) => number) => snapshots.reduce((total, s) => total + pick(s), 0);
    const weighted = (rate: (s: (typeof snapshots)[number]) => number, weight: (s: (typeof snapshots)[number]) => number) => {
      const totalWeight = sum(weight);
      if (snapshots.length === 0) return 0;
      if (totalWeight === 0) return sum(rate) / snapshots.length;
      return sum((s) => rate(s) * weight(s)) / totalWeight;
    };

    const snapshotByBrand = new Map(snapshots.map((s) => [s.brandId, s]));
    const accountsByBrand = new Map<number, typeof accounts>();
    for (const account of accounts) {
      if (account.brandId == null) continue;
      accountsByBrand.set(account.brandId, [...(accountsByBrand.get(account.brandId) ?? []), account]);
    }
    const adSpendByBrand = new Map<number, number>();
    for (const row of adRows) {
      if (row.brandId == null || toDateKey(row.date) < fromDate) continue;
      adSpendByBrand.set(row.brandId, (adSpendByBrand.get(row.brandId) ?? 0) + Number(row.spend));
    }
    const weekAhead = now.getTime() + 7 * DAY_MS;

    const brandSummaries: BrandSummary[] = brands.map((brand) => {
      const snap = snapshotByBrand.get(brand.id);
      const brandAccounts = accountsByBrand.get(brand.id) ?? [];
      const brandPosts = upcoming.filter((post) => post.brandId === brand.id);
      const next = brandPosts[0];
      return {
        slug: brand.slug,
        name: brand.name,
        type: brand.brandType,
        status: brand.status,
        color: brand.color,
        domain: brand.domain,
        platforms: [...new Set(brandAccounts.map((account) => account.platform))],
        accountCount: brandAccounts.length,
        followers: snap ? snap.followersTotal : brandAccounts.reduce((total, a) => total + (a.followersCount ?? 0), 0),
        exposure: snap ? Number(snap.exposure) : 0,
        engagementRate: snap ? Number(snap.engagementRate) : 0,
        postsPublished: snap?.postsPublished ?? 0,
        adSpend: round2(adSpendByBrand.get(brand.id) ?? 0),
        scheduledNext7Days: brandPosts.filter((post) => post.scheduledFor && post.scheduledFor.getTime() <= weekAhead).length,
        nextPost: next ? { scheduledFor: next.scheduledFor as Date, content: next.content, platforms: next.platforms } : null,
        monthlyAdCap: brand.monthlyAdCap == null ? null : Number(brand.monthlyAdCap),
      };
    });

    const postRow = (post: (typeof upcoming)[number]) => {
      const brand = post.brandId != null ? brandById.get(post.brandId) : undefined;
      return {
        id: post.zernioPostId,
        brandName: brand?.name ?? "Unassigned",
        brandColor: brand?.color ?? "#8a8579",
        scheduledFor: post.scheduledFor,
        content: post.content,
        platforms: post.platforms,
      };
    };

    const scopedAccounts =
      input.brand === "all" ? accounts : accounts.filter((a) => a.brandId != null && brandIds.includes(a.brandId));

    // Alerts.
    const alerts: AlertItem[] = [];
    for (const account of scopedAccounts) {
      const brand = account.brandId != null ? brandById.get(account.brandId) : undefined;
      const label = `${brand?.name ?? "Unassigned"} ${platformLabel(account.platform)}`;
      if (account.needsReconnect || account.healthStatus === "error") {
        alerts.push({ severity: "error", title: `${label} needs reconnecting`, detail: issuesText(account.issues) || "Reconnect it in Zernio.", brandSlug: brand?.slug ?? null });
        continue;
      }
      if (account.tokenExpiresAt) {
        const daysLeft = Math.ceil((account.tokenExpiresAt.getTime() - now.getTime()) / DAY_MS);
        if (daysLeft <= 7) {
          alerts.push({
            severity: "error",
            title: `${label} connection ${daysLeft <= 0 ? "has expired" : `expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`}`,
            detail: "Reconnect it in Zernio before it stops syncing.",
            brandSlug: brand?.slug ?? null,
          });
          continue;
        }
      }
      if (account.healthStatus === "warning") {
        alerts.push({ severity: "warning", title: `${label} has a warning`, detail: issuesText(account.issues) || "Check it in Zernio.", brandSlug: brand?.slug ?? null });
      }
    }
    if (failed.length > 0) {
      alerts.push({ severity: "warning", title: `${failed.length} failed post${failed.length === 1 ? "" : "s"} in the last 30 days`, detail: "Listed under Failed posts below. Retry or fix them in Zernio.", brandSlug: null });
    }
    for (const summary of brandSummaries) {
      if (summary.status === "live" && summary.scheduledNext7Days === 0) {
        alerts.push({ severity: "warning", title: `${summary.name} has nothing scheduled for the next 7 days`, detail: "Fill the queue with the bulk scheduler.", brandSlug: summary.slug });
      }
      if (summary.monthlyAdCap) {
        const monthStart = toDate.slice(0, 8) + "01";
        const elapsed = Number(toDate.slice(8, 10));
        const daysInMonth = new Date(Number(toDate.slice(0, 4)), Number(toDate.slice(5, 7)), 0).getDate();
        const brand = brands.find((b) => b.slug === summary.slug);
        const monthSpend = adRows
          .filter((row) => row.brandId === brand?.id && toDateKey(row.date) >= monthStart)
          .reduce((total, row) => total + Number(row.spend), 0);
        const projected = (monthSpend / Math.max(elapsed, 1)) * daysInMonth;
        if (monthSpend > 0 && projected > summary.monthlyAdCap * 1.1) {
          alerts.push({ severity: "warning", title: `${summary.name} ad spend is pacing over its cap`, detail: `Projected ${formatMoney(projected, currency)} this month against a ${formatMoney(summary.monthlyAdCap, currency)} cap.`, brandSlug: summary.slug });
        }
      }
    }
    const notConnected = brandSummaries.filter((b) => b.status === "not_connected" || b.status === "connecting");
    if (notConnected.length > 0) {
      alerts.push({
        severity: "info",
        title: `${notConnected.length} brand${notConnected.length === 1 ? " isn't" : "s aren't"} connected yet`,
        detail: `${notConnected.map((b) => b.name).join(", ")}. Create a Zernio profile with the brand's exact name and connect its accounts; the next sync links it.`,
        brandSlug: null,
      });
    }
    const unassigned = accounts.filter((a) => a.brandId == null);
    if (input.brand === "all" && unassigned.length > 0) {
      alerts.push({ severity: "info", title: `${unassigned.length} Zernio account${unassigned.length === 1 ? "" : "s"} not linked to a brand`, detail: "Move them to a profile named after the brand.", brandSlug: null });
    }
    const order = { error: 0, warning: 1, info: 2 } as const;
    alerts.sort((a, b) => order[a.severity] - order[b.severity]);

    const output: OutputType = {
      generatedAt: now,
      zernioConnected: Boolean(process.env.ZERNIO_API_KEY),
      period: { days, fromDate, toDate },
      brandOptions: allBrands.map((brand) => ({ slug: brand.slug, name: brand.name, color: brand.color })),
      kpis: {
        exposure: sum((s) => Number(s.exposure)),
        prevExposure: sum((s) => Number(s.prevExposure)),
        followersGained: sum((s) => s.followersGained),
        prevFollowersGained: sum((s) => s.prevFollowersGained),
        engagementRate: round2(weighted((s) => Number(s.engagementRate), (s) => Number(s.exposure))),
        prevEngagementRate: round2(weighted((s) => Number(s.prevEngagementRate), (s) => Number(s.prevExposure))),
        postsPublished: sum((s) => s.postsPublished),
        prevPostsPublished: sum((s) => s.prevPostsPublished),
        adSpend: round2(adSpend),
        prevAdSpend: round2(prevAdSpend),
        adConversions: round2(adConversions),
        prevAdConversions: round2(prevAdConversions),
        adClicks,
        currency,
      },
      adSeries,
      brands: brandSummaries,
      upcomingPosts: upcoming.slice(0, 12).map(postRow),
      failedPosts: failed.map(postRow),
      accounts: scopedAccounts.map((account) => {
        const brand = account.brandId != null ? brandById.get(account.brandId) : undefined;
        return {
          id: account.zernioAccountId,
          brandName: brand?.name ?? null,
          brandColor: brand?.color ?? null,
          platform: account.platform,
          username: account.displayName ?? account.username,
          healthStatus: account.healthStatus,
          needsReconnect: account.needsReconnect,
          tokenExpiresAt: account.tokenExpiresAt,
          followers: account.followersCount,
          issues: Array.isArray(account.issues) ? account.issues.map(String) : [],
        };
      }),
      alerts,
      lastSync: lastRun
        ? {
            status: lastRun.status,
            startedAt: lastRun.startedAt,
            finishedAt: lastRun.finishedAt,
            error: lastRun.error,
            warnings: Array.isArray((lastRun.summary as { warnings?: unknown })?.warnings)
              ? ((lastRun.summary as { warnings: unknown[] }).warnings.map(String))
              : [],
          }
        : null,
    };
    return new Response(superjson.stringify(output));
  } catch (error) {
    if (error instanceof ViewerRequiredError) throw error;
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Could not load the dashboard" }),
      { status: 400 }
    );
  }
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function formatMoney(value: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
}

function issuesText(issues: unknown) {
  return Array.isArray(issues) ? issues.map(String).join(" ") : "";
}

function platformLabel(platform: string) {
  const labels: Record<string, string> = {
    facebook: "Facebook", instagram: "Instagram", linkedin: "LinkedIn", twitter: "X", tiktok: "TikTok",
    youtube: "YouTube", threads: "Threads", pinterest: "Pinterest", bluesky: "Bluesky",
    googlebusiness: "Google Business", metaads: "Meta Ads", googleads: "Google Ads", linkedinads: "LinkedIn Ads",
    tiktokads: "TikTok Ads", microsoftads: "Microsoft Ads", googleanalytics: "Google Analytics",
  };
  return labels[platform] ?? platform;
}
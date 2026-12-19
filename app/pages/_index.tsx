import { useState } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  Info,
  Plug,
  RefreshCw,
} from "lucide-react";
import { Button } from "../components/Button";
import { Badge } from "../components/Badge";
import { Skeleton } from "../components/Skeleton";
import { ToggleGroup, ToggleGroupItem } from "../components/ToggleGroup";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/Select";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "../components/Chart";
import { useDashboard } from "../helpers/useDashboard";
import { useSyncNow } from "../helpers/useSyncNow";
import { toast } from "../helpers/toast";
import type { OutputType } from "../endpoints/dashboard_GET.schema";
import styles from "./_index.module.css";

type Days = 7 | 30 | 90;

const TZ = "America/New_York";
const PLATFORM_LABELS: Record<string, string> = {
  facebook: "Facebook", instagram: "Instagram", linkedin: "LinkedIn", twitter: "X", tiktok: "TikTok",
  youtube: "YouTube", threads: "Threads", pinterest: "Pinterest", bluesky: "Bluesky",
  googlebusiness: "Google Business", snapchat: "Snapchat", metaads: "Meta Ads", googleads: "Google Ads",
  linkedinads: "LinkedIn Ads", tiktokads: "TikTok Ads", microsoftads: "Microsoft Ads",
  googleanalytics: "Google Analytics",
};
const STATUS_LABELS: Record<string, string> = {
  live: "Live", connecting: "Connecting", not_connected: "Not connected", paused: "Paused", archived: "Archived",
};

const platformLabel = (platform: string) => PLATFORM_LABELS[platform] ?? platform;
const compact = (value: number) =>
  new Intl.NumberFormat("en-US", { notation: value >= 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(value);
const money = (value: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: value < 100 ? 2 : 0 }).format(value);
const when = (value: Date | null) =>
  value
    ? new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value))
    : "Not set";
const clock = (value: Date) =>
  new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
const shortDay = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(new Date(`${iso}T00:00:00Z`));

function delta(current: number, previous: number) {
  if (previous === 0) return current === 0 ? null : { text: "New", up: true };
  const change = ((current - previous) / previous) * 100;
  return { text: `${Math.abs(change).toFixed(change >= 10 || change <= -10 ? 0 : 1)}%`, up: change >= 0 };
}

const chartConfig: ChartConfig = {
  spend: { label: "This period", color: "var(--chart-color-1)" },
  previousSpend: { label: "Previous period", color: "var(--chart-color-2)" },
};

export default function CommandCenterPage() {
  const [brand, setBrand] = useState("all");
  const [days, setDays] = useState<Days>(30);
  const { data, isFetching, error, refetch } = useDashboard({ brand, days });
  const sync = useSyncNow();

  const runSync = () => {
    sync.mutate(undefined, {
      onSuccess: (result) => {
        if (result.status === "succeeded") {
          toast.success("Synced with Zernio", {
            description: `${result.summary.accounts} accounts, ${result.summary.linkedBrands} brands with data`,
          });
        } else {
          toast.error("Sync failed", { description: result.error ?? undefined });
        }
      },
      onError: (syncError) => toast.error("Sync failed", { description: syncError.message }),
    });
  };

  return (
    <div className={styles.page}>
      <title>Marketing Command Center</title>
      <header className={styles.header}>
        <div className={styles.titleBlock}>
          <div>
            <h1 className={styles.title}>Overview</h1>
            <p className={styles.subtitle}>
              {data?.lastSync
                ? `Last sync ${clock(data.lastSync.finishedAt ?? data.lastSync.startedAt)}${data.lastSync.status === "failed" ? " (failed)" : ""}`
                : "Not synced yet"}
              {data ? ` · ${data.period.fromDate} to ${data.period.toDate}` : ""}
            </p>
          </div>
        </div>
        <div className={styles.controls}>
          <Select value={brand} onValueChange={setBrand}>
            <SelectTrigger className={styles.brandSelect} aria-label="Brand">
              <SelectValue placeholder="All brands" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All brands</SelectItem>
              {data?.brandOptions.map((option) => (
                <SelectItem key={option.slug} value={option.slug}>
                  {option.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ToggleGroup
            type="single"
            size="sm"
            value={String(days)}
            onValueChange={(value) => value && setDays(Number(value) as Days)}
            aria-label="Period"
          >
            <ToggleGroupItem value="7">7D</ToggleGroupItem>
            <ToggleGroupItem value="30">30D</ToggleGroupItem>
            <ToggleGroupItem value="90">90D</ToggleGroupItem>
          </ToggleGroup>
          <Button onClick={runSync} disabled={sync.isPending} size="sm">
            <RefreshCw className={`${styles.icon} ${sync.isPending ? styles.spin : ""}`} />
            {sync.isPending ? "Syncing" : "Sync now"}
          </Button>
        </div>
      </header>

      {error && !data ? (
        <div className={styles.errorPanel}>
          <AlertCircle className={styles.icon} />
          <div>
            <strong>The dashboard didn't load.</strong> {error.message}
          </div>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : !data ? (
        <LoadingState />
      ) : (
        <Dashboard data={data} fetching={isFetching} onPickBrand={setBrand} />
      )}
    </div>
  );
}

function Dashboard({ data, fetching, onPickBrand }: { data: OutputType; fetching: boolean; onPickBrand: (slug: string) => void }) {
  const { kpis } = data;
  const kpiCards = [
    { label: data.brands.length === 1 ? "Exposure" : "Exposure, all brands", value: compact(kpis.exposure), change: delta(kpis.exposure, kpis.prevExposure), signal: true },
    { label: "Followers gained", value: compact(kpis.followersGained), change: delta(kpis.followersGained, kpis.prevFollowersGained) },
    { label: "Engagement rate", value: `${kpis.engagementRate.toFixed(2)}%`, change: delta(kpis.engagementRate, kpis.prevEngagementRate) },
    { label: "Posts published", value: compact(kpis.postsPublished), change: delta(kpis.postsPublished, kpis.prevPostsPublished) },
    { label: "Ad spend", value: money(kpis.adSpend, kpis.currency), change: delta(kpis.adSpend, kpis.prevAdSpend), neutral: true },
    { label: "Ad results", value: compact(kpis.adConversions), change: delta(kpis.adConversions, kpis.prevAdConversions), sub: kpis.adConversions > 0 ? `${money(kpis.adSpend / kpis.adConversions, kpis.currency)} each` : `${compact(kpis.adClicks)} clicks` },
  ];
  const hasAdData = data.adSeries.some((point) => point.spend > 0 || point.previousSpend > 0);

  return (
    <div className={`${styles.body} ${fetching ? styles.refreshing : ""}`}>
      {!data.zernioConnected && (
        <div className={styles.banner}>
          <Plug className={styles.icon} />
          Zernio isn't connected. Add the Zernio API key in Floot to start syncing.
        </div>
      )}

      {data.alerts.length > 0 && (
        <section className={styles.alerts} aria-label="Alerts">
          {data.alerts.map((alert, index) => (
            <div key={`${alert.title}-${index}`} className={`${styles.alert} ${styles[`alert-${alert.severity}`]}`}>
              {alert.severity === "error" ? (
                <AlertCircle className={styles.alertIcon} />
              ) : alert.severity === "warning" ? (
                <AlertTriangle className={styles.alertIcon} />
              ) : (
                <Info className={styles.alertIcon} />
              )}
              <div>
                <div className={styles.alertTitle}>{alert.title}</div>
                <div className={styles.alertDetail}>{alert.detail}</div>
              </div>
            </div>
          ))}
        </section>
      )}

      <section className={styles.kpis} aria-label="Key numbers">
        {kpiCards.map((card) => (
          <div key={card.label} className={`${styles.kpi} ${card.signal ? styles.kpiSignal : ""}`}>
            <div className={styles.label}>{card.label}</div>
            <div className={styles.kpiValue}>{card.value}</div>
            <div className={styles.kpiFoot}>
              {card.change ? (
                <span className={`${styles.delta} ${card.neutral ? styles.deltaNeutral : card.change.up ? styles.deltaUp : styles.deltaDown}`}>
                  {card.change.up ? <ArrowUpRight className={styles.deltaIcon} /> : <ArrowDownRight className={styles.deltaIcon} />}
                  {card.change.text}
                </span>
              ) : (
                <span className={styles.muted}>No change</span>
              )}
              <span className={styles.muted}>{card.sub ?? `vs prior ${data.period.days}d`}</span>
            </div>
          </div>
        ))}
      </section>

      <div className={styles.grid}>
        <div className={styles.mainCol}>
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>Ad spend</h2>
              <span className={styles.mono}>{money(kpis.adSpend, kpis.currency)} this period</span>
            </div>
            {hasAdData ? (
              <ChartContainer config={chartConfig} className={styles.chart}>
                <AreaChart data={data.adSeries} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--hairline)" />
                  <XAxis dataKey="date" tickFormatter={shortDay} tickLine={false} axisLine={false} minTickGap={24} fontSize={11} />
                  <YAxis tickLine={false} axisLine={false} width={48} fontSize={11} tickFormatter={(v: number) => money(v, kpis.currency)} />
                  <ChartTooltip content={<ChartTooltipContent labelFormatter={(label) => shortDay(String(label))} />} />
                  <Area type="monotone" dataKey="previousSpend" stroke="var(--color-previousSpend)" fill="transparent" strokeDasharray="4 4" strokeWidth={1.5} />
                  <Area type="monotone" dataKey="spend" stroke="var(--color-spend)" fill="var(--color-spend)" fillOpacity={0.12} strokeWidth={2} />
                </AreaChart>
              </ChartContainer>
            ) : (
              <div className={styles.empty}>
                No ad spend in this period. Ad accounts connected to a brand's Zernio profile (Meta, Google, LinkedIn, TikTok and others) show up here after the next sync.
              </div>
            )}
          </section>

          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>Coming up</h2>
              <span className={styles.mono}>next 14 days</span>
            </div>
            {data.upcomingPosts.length === 0 ? (
              <div className={styles.empty}>Nothing scheduled in Zernio for the next 14 days.</div>
            ) : (
              <ul className={styles.postList}>
                {data.upcomingPosts.map((post) => (
                  <li key={post.id} className={styles.postRow}>
                    <span className={styles.chip} style={{ background: post.brandColor }} />
                    <div className={styles.postWhen}>
                      <CalendarClock className={styles.iconSm} />
                      {when(post.scheduledFor)}
                    </div>
                    <div className={styles.postText}>
                      <span className={styles.postBrand}>{post.brandName}</span>
                      {post.content ? post.content.split("\n")[0] : "Media post"}
                    </div>
                    <div className={styles.postPlatforms}>{post.platforms.map(platformLabel).join(", ")}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {data.failedPosts.length > 0 && (
            <section className={styles.card}>
              <div className={styles.cardHead}>
                <h2 className={styles.cardTitle}>Failed posts</h2>
                <span className={styles.mono}>last 30 days</span>
              </div>
              <ul className={styles.postList}>
                {data.failedPosts.map((post) => (
                  <li key={post.id} className={styles.postRow}>
                    <span className={styles.chip} style={{ background: post.brandColor }} />
                    <div className={styles.postWhen}>{when(post.scheduledFor)}</div>
                    <div className={styles.postText}>
                      <span className={styles.postBrand}>{post.brandName}</span>
                      {post.content ? post.content.split("\n")[0] : "Media post"}
                    </div>
                    <div className={styles.postPlatforms}>{post.platforms.map(platformLabel).join(", ")}</div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className={styles.sideCol}>
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>Brands</h2>
              <span className={styles.mono}>{data.brands.filter((b) => b.status === "live").length} live</span>
            </div>
            <div className={styles.brandList}>
              {data.brands.map((summary) => (
                <button key={summary.slug} type="button" className={styles.brandCard} onClick={() => onPickBrand(summary.slug)}>
                  <div className={styles.brandTop}>
                    <span className={styles.chip} style={{ background: summary.color }} />
                    <span className={styles.brandName}>{summary.name}</span>
                    <Badge variant={summary.status === "live" ? "success" : summary.status === "connecting" ? "warning" : "outline"}>
                      {STATUS_LABELS[summary.status]}
                    </Badge>
                  </div>
                  {summary.accountCount > 0 ? (
                    <>
                      <div className={styles.brandPlatforms}>{summary.platforms.map(platformLabel).join(" · ")}</div>
                      <dl className={styles.brandStats}>
                        <div><dt>Followers</dt><dd>{compact(summary.followers)}</dd></div>
                        <div><dt>Eng. rate</dt><dd>{summary.engagementRate.toFixed(2)}%</dd></div>
                        <div><dt>Posts</dt><dd>{summary.postsPublished}</dd></div>
                        <div><dt>Ad spend</dt><dd>{money(summary.adSpend, data.kpis.currency)}</dd></div>
                      </dl>
                      <div className={styles.brandNext}>
                        {summary.nextPost ? `Next post ${when(summary.nextPost.scheduledFor)}` : "No posts scheduled"}
                      </div>
                    </>
                  ) : (
                    <div className={styles.brandEmpty}>
                      {summary.type === "client" ? "Client" : summary.domain ?? "Own brand"}: no Zernio accounts connected yet.
                    </div>
                  )}
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>

      <section className={styles.card}>
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle}>Connections</h2>
          <span className={styles.mono}>{data.accounts.length} in Zernio</span>
        </div>
        {data.accounts.length === 0 ? (
          <div className={styles.empty}>No connected accounts yet.</div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Brand</th>
                  <th>Platform</th>
                  <th className={styles.num}>Followers</th>
                  <th>Health</th>
                  <th>Connection expires</th>
                </tr>
              </thead>
              <tbody>
                {data.accounts.map((account) => (
                  <tr key={account.id}>
                    <td className={styles.strong}>{account.username ?? account.id}</td>
                    <td>
                      {account.brandName ? (
                        <span className={styles.brandCell}>
                          <span className={styles.chip} style={{ background: account.brandColor ?? undefined }} />
                          {account.brandName}
                        </span>
                      ) : (
                        <span className={styles.muted}>Not linked</span>
                      )}
                    </td>
                    <td>{platformLabel(account.platform)}</td>
                    <td className={styles.num}>{account.followers == null ? "–" : compact(account.followers)}</td>
                    <td>
                      <span className={`${styles.dot} ${styles[`dot-${account.needsReconnect ? "error" : account.healthStatus ?? "unknown"}`]}`} />
                      {account.needsReconnect ? "Reconnect" : account.healthStatus ?? "Unknown"}
                    </td>
                    <td className={styles.mono}>{account.tokenExpiresAt ? clock(account.tokenExpiresAt) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data.lastSync && data.lastSync.warnings.length > 0 && (
          <details className={styles.warnings}>
            <summary>{data.lastSync.warnings.length} note{data.lastSync.warnings.length === 1 ? "" : "s"} from the last sync</summary>
            <ul>
              {data.lastSync.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </div>
  );
}

function LoadingState() {
  return (
    <div className={styles.body}>
      <div className={styles.kpis}>
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className={styles.kpiSkeleton} />
        ))}
      </div>
      <div className={styles.grid}>
        <div className={styles.mainCol}>
          <Skeleton className={styles.blockSkeleton} />
          <Skeleton className={styles.blockSkeleton} />
        </div>
        <div className={styles.sideCol}>
          <Skeleton className={styles.tallSkeleton} />
        </div>
      </div>
    </div>
  );
}
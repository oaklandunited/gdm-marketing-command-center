# Dashboard spec: "Marketing Command Center"

A Claude **Data** artifact. The type's own instructions (returned by `create_from_type`) govern mechanics: datasets, marks, calcs, filters, checks. This file decides content and layout.

## Look

- Executive and calm: neutral surface, one accent per brand (its Zernio profile color / brand primary), brand color chips on every brand-scoped element.
- Reads at full width and at about 400px beside a chat.
- Every chart has a tooltip. Every number is marked to its dataset.
- Empty state per panel says why ("No ads account connected for TPB yet") instead of a blank chart.

## Filters

| Filter | Values | Default | Used by |
|---|---|---|---|
| `profile_id` | `all` plus each Zernio profile ID (labels from the `brands` dataset) | `all` | every Zernio dataset that takes `profile_id` |
| `from_date` | 7, 30, 90 days back, or a date | 30 days back | analytics, ads, web datasets |
| `to_date` | date | today | same |

Write rules for each `{{name}}` as the type requires (profile IDs are 24-character hex or `all`; dates are YYYY-MM-DD).

## Datasets

All Zernio tools below that are not in the connector's first list run through `call_tool` (`tool: "call_tool"`, `args: {"name": "<tool>", "arguments": {...}}`). Test each one yourself first and look at the answer's shape; write a loader where the rows are nested.

| id | Source | Call | Notes |
|---|---|---|---|
| `brands` | Zernio | `profiles_list` `{limit: 100}` | Labels and colors for the brand filter and cards. |
| `accounts` | Zernio | `accounts_list` `{profile_id: "{{profile_id}}"}` (omit when all) | Platform icons per brand card. |
| `health` | Zernio | `accounts_get_all_accounts_health` `{profile_id}` | Status, `tokenExpiresAt`, `needsReconnect`, issues. |
| `summary` | Zernio | `analytics_get_analytics_share_card` `{from_date, to_date, profile_id}` | Exposure, followers total and gained, engagement rate, interactions, posts published, top post. One row; also one per brand via the brand cards' own query or a loop of calls if the type allows several datasets with the same tool. |
| `weekly_by_platform` | Zernio | `metrics_get_account_metrics` `{profile_id, granularity: "week", group_by: "platform", metrics: "followers,postCount,engagementRate,impressions", from_date, to_date}` | Trend lines. Confirm metric names with `search_tools` first. |
| `top_posts` | Zernio | `analytics_get_analytics` `{profile_id, from_date, to_date, sort_by: "engagement", limit: 20, view: "summary"}` | Table with thumbnail, platform, text, engagement, clicks. |
| `best_times` | Zernio | `analytics_get_best_time_to_post` `{profile_id}` | Heatmap of weekday by hour (UTC from the API; convert to America/New_York in a calc). |
| `scheduled` | Zernio | `posts_list` `{status: "scheduled", profile_id, date_from: today, date_to: today+14, limit: 100}` | 14-day calendar strip. |
| `failed` | Zernio | `posts_list` `{status: "failed", profile_id, date_from: from_date, limit: 50}` | Health panel. |
| `ads_timeline_<brand>` | Zernio | `ad_campaigns_get_ads_timeline` `{account_id: <ads account ID>, from_date, to_date, compare: "previous"}` | One dataset per ads connection in the registry (the call needs an account ID). |
| `ads_campaigns` | Zernio | `ad_campaigns_list_ad_campaigns` `{profile_id, from_date, to_date, has_delivery: true, limit: 50}` | Campaign table: spend, impressions, clicks, results, status, budget. |
| `ads_top` | Zernio | `ad_campaigns_list_ads_by_performance` `{account_id, from_date, to_date, sort_by: "conversions", limit: 12}` per ads account | Creative leaderboard with thumbnails. |
| `web_<brand>` | OpenSEO | `get_google_analytics_traffic_acquisition` for the brand's GA4 property | Sessions by channel; highlight Organic Social and Paid Social. Only for brands with a GA4 property in the registry. |
| `conversions` | Zernio | `conversions_get_events_overview` `{profile_id}` | Only once conversion tracking is set up. |
| `targets` | Saved rows | store path for KPI targets | Editors set per-brand monthly targets on the page: posts/week, engagement rate, followers gained, leads, CPL ceiling, monthly ad cap. Seed from brand files. |

Where Zernio can't filter by profile (ads timeline needs an account ID), the page shows the datasets for the brands the profile filter selects.

## Calcs

- `kpi_vs_target`: summary + targets → each KPI with target, % of target, status (on track ≥ 90%, watch 70 to 90%, behind < 70%).
- `ads_totals`: all `ads_timeline_*` → spend, results, cost per result, CTR for the range and the previous range, with change %.
- `pacing`: ads totals + targets → projected month spend = spend so far ÷ days elapsed × days in month; flag over 110% or under 70% of the cap.
- `queue_depth`: scheduled → days of scheduled content ahead per brand.
- `alerts`: health + failed + pacing + queue_depth + ads campaigns → rows of {severity, brand, message, fix-with skill}. Rules:
  - error: account `needsReconnect` or status `error`; token expiring within 7 days; campaign with spend and zero results 3+ days.
  - warning: failed posts in range; queue under 7 days; pacing over 110%; engagement rate down 30%+ vs previous period.
  - info: Zernio connector on API v1 (retires March 7, 2027).

## Layout (top to bottom)

1. **Header**: title, brand filter, date range, "data as of" from the summary.
2. **Alerts strip**: the `alerts` calc, most severe first, each naming the skill that fixes it.
3. **KPI row** (cards, each `data-embeddable`): Exposure, Followers gained, Engagement rate, Posts published, Ad spend, Cost per result, Website sessions from social, Conversions. Each shows value, change vs previous period, and target status.
4. **Brand cards grid**: one card per Zernio profile: color chip, name, connected platform icons, followers, engagement rate, posts this period, ad spend, next scheduled post, health dot. Clicking a card sets the brand filter.
5. **Content calendar**: next 14 days, one row per brand, post chips colored by platform. Hover shows the caption's first line.
6. **Social performance**: weekly trend (line, by platform), engagement rate by platform (bar), best-time heatmap.
7. **Top posts**: table with thumbnail, brand, platform, date, first line, impressions, engagement, clicks.
8. **Paid ads**: daily spend and results (dual series, current vs previous), pacing gauge per brand against the cap, campaign table, creative leaderboard.
9. **Website and conversions**: sessions by channel for brands with GA4, conversion events overview.
10. **Account health**: table of every connection with status, token expiry and issues; failed posts list.

## Not on the page

- No buttons that post, spend or change anything. Actions run in chat through the mcc skills, behind their approval gates.
- No copies of query rows into saved rows.

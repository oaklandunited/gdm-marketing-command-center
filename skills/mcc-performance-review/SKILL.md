---
name: mcc-performance-review
description: Weekly or monthly marketing performance review across all of Gregg's businesses. Scores each brand's social, paid and web results against its targets and the prior period, names what worked and what to cut, and turns findings into next actions for the other mcc- skills. Use for "weekly review", "monthly report", "what should I change", or a scheduled Monday run.
---

# Performance review

Read `references/conventions.md` first. The report layout is in `references/report-outline.md`.

## Scope

- **Period:** "weekly" (default) = last full Monday to Sunday vs the week before. "Monthly" = last full calendar month vs the month before, plus the same month last year when data exists.
- **Brands:** all live brands in the registry, or the ones Gregg names.
- **Unattended run** (scheduled task): take the defaults, say so at the top of the report, and never apply changes; list them as proposals.

## 1. Pull the numbers (read-only)

Per brand (Zernio `profile_id` from the registry), run together where possible:

| Area | Calls |
|---|---|
| Social summary | `analytics_get_analytics_share_card {from_date, to_date, profile_id}` for this and the prior period |
| Trend by platform | `metrics_get_account_metrics {profile_id, granularity: "week", group_by: "platform"}` |
| Posts | `analytics_get_analytics {profile_id, from_date, to_date, sort_by: "engagement", limit: 40}` (top and bottom posts) |
| Timing | `analytics_get_best_time_to_post {profile_id}` (monthly only; UTC → America/New_York) |
| Pipeline | `posts_list {status: "scheduled", profile_id}` next 14 days; `posts_list_failed` for the period |
| Inbox | `comments_list_inbox_comments` and `messages_list_inbox_conversations` for unanswered items (count only) |
| Paid | `ad_campaigns_get_ads_timeline {account_id, compare: "previous"}` per ads account; `ad_campaigns_list_ads_by_performance` |
| Web | OpenSEO `get_google_analytics_traffic_acquisition` and `get_google_analytics_key_events` for the brand's GA4 property; `get_search_console_performance` monthly |
| Conversions | `conversions_get_events_overview {profile_id}` when tracking exists |

Save raw results to files and compute in code (python): changes, rates, target attainment. Never estimate figures in prose. Engagement rate is the API's own figure; don't recompute it a different way.

## 2. Judge

For each brand:

- **Scorecard**: each KPI in the brand file's targets: value, prior, change %, target, status (on track ≥ 90%, watch 70 to 90%, behind < 70%).
- **What worked**: the top 3 posts and what they share (format, pillar, hook type, time). Only claim a pattern when at least 3 posts show it; otherwise say "one post, worth testing again".
- **What didn't**: bottom posts, platforms with falling reach, ads with spend and no results.
- **Paid efficiency**: spend, results, CPR vs ceiling, pacing vs cap, best and worst creative.
- **Pipeline health**: days of scheduled content ahead, failed posts, unanswered comments/DMs.

Across brands: which brand gets the most return per post and per dollar; where Gregg's time is best spent next week.

For brands with little history (under 30 published posts or 30 days of ads), say so and judge against the platform playbook defaults, not against noise.

## 3. Turn findings into actions

Each action names the skill that does it and needs no further explanation:

| Finding | Action |
|---|---|
| Format or pillar outperforming | "Schedule 4 more <format> posts on <pillar> for <brand>" → `mcc-bulk-scheduler` |
| Queue under 7 days | "Fill <brand> through <date>" → `mcc-bulk-scheduler` |
| Better posting hours found | "Move <brand> <platform> queue to <slots>" → `mcc-add-business` step 7 |
| Wasted or under-paced spend | "<change> on <campaign>" → `mcc-paid-ads` (approval card) |
| Disconnected or expiring account | "Reconnect <platform> for <brand>" → `mcc-add-business` step 5 |
| Monthly plan clients | Re-rank next month's "why" lines on real numbers → `monthly-social-plan` |

Rank actions by expected impact; at most 7 for weekly, 12 for monthly.

## 4. Deliver

- **Weekly:** answer in chat (scorecard table per brand, 3 wins, 3 fixes, ranked actions). Offer the Doc version in one line.
- **Monthly, or when asked to share:** a **Docs** artifact titled "Marketing Review: <Month YYYY>" following `references/report-outline.md`, with a link to the dashboard. Create it from the Docs type (list types first) and fill it through Claude Docs.
- Offer, don't send: a Slack message or Gmail draft summary to a recipient Gregg names.
- Log one line in `claude/marketing-activity-log.md`.
- If SecondBrain (`/Users/greggmaynard/SecondBrain`) is connected through the device bridge, write a summary note with frontmatter `tags`, `date`, `agent: claude` and `[[Wikilinks]]` to each brand.

## Scheduling it

If Gregg wants this every week, create a scheduled task (Monday about 7:40 am America/New_York) whose prompt is: "Run the mcc-performance-review skill for all live brands, weekly, unattended: report only, no changes." Note it needs the Zernio and OpenSEO connectors signed in to run on its own.

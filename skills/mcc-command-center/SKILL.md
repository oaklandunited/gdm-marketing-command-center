---
name: mcc-command-center
description: Hub of Gregg's Marketing Command Center. Builds, refreshes or extends the one social media and paid ads dashboard across all his businesses, answers "how are my brands doing", and routes onboarding, bulk scheduling, ads and reviews to the other mcc- skills.
---

# Marketing Command Center (hub)

One place to see and run social and paid marketing for every business Gregg operates or manages: Web Palm Beaches, Grand Strand Digital, Capitol CoDesign, Tech Palm Beaches, The Silver Gap, and any client added later.

Read `references/conventions.md` before the first action of a run. It holds the systems of record, Zernio rules, approval gates, copy rules and the brand roster.

## Route the request

| Gregg says something like | Do |
|---|---|
| "build / open / refresh the marketing dashboard", "add a chart for X", "why is this number blank" | This skill, sections below |
| "how are my brands doing", "quick status" | This skill: **Quick status** |
| "add a business", "onboard client X", "connect Instagram for TPB" | `mcc-add-business` |
| "schedule these", "load this CSV", "write 30 posts for next month", "move all GSD posts to Tuesday" | `mcc-bulk-scheduler` |
| "how are my ads", "launch a campaign", "cut wasted spend", "raise the budget" | `mcc-paid-ads` |
| "weekly review", "monthly report", "what should I change" | `mcc-performance-review` |
| "build the January plan for X", "push approved posts" | `monthly-social-plan` |

If a routed skill is not installed, do its job by following that skill's name and this suite's conventions, and say once that installing it would make the run faster.

## Step 0: Orient (every run)

Run these together:

1. `Projects.project_read` on `claude/marketing-command-center.md` (the registry). If it is missing, create it from `references/registry-template.md`, filled with the seed roster from conventions and the Zernio facts from step 2.
2. Zernio `profiles_list`, `accounts_list` (page with filters if large) and `accounts_get_all_accounts_health`.
3. Reconcile: every registry brand should map to a Zernio profile ID and its accounts. List mismatches (brand with no profile, accounts sitting in the Default profile, expiring tokens within 7 days, accounts in `warning` or `error`). Do not fix silently: report them and route fixes to `mcc-add-business`.

## Quick status

For "how are my brands doing" without asking for the dashboard: answer in chat from live calls, last 7 days vs the 7 before.

- Per brand: exposure, followers gained, engagement rate, posts published (`analytics_get_analytics_share_card` with `profile_id`), scheduled posts in the next 7 days (`posts_list` status scheduled), failed posts (`posts_list_failed`), ad spend and results (`ad_campaigns_get_ads_timeline` with `compare: previous` for each ads account).
- One line per brand, then the three things that most need attention. Link the dashboard if it exists.

## Build the dashboard

Build once; afterwards refresh or extend the same artifact (slug in the registry).

1. Orient (step 0). A dashboard with no connected accounts shows empty panels: if fewer than one brand has social accounts connected, say so, offer `mcc-add-business` first, and build only if Gregg still wants the shell.
2. Read `references/dashboard-spec.md`. It lists every section, dataset, live query, calc and alert rule.
3. Call `list_types`, find the type titled **Data**, and `create_from_type` with title "Marketing Command Center". The type's own instructions come back in that result: follow them for store layout, marks, checks and hand-over. Where they and this skill differ on mechanics, the type wins; this skill decides content.
4. Before writing datasets, test each live query yourself once with real IDs (read-only calls) and look at the shape. Use `call_tool` as the dataset tool for Zernio tools that are not listed up front: `tool: "call_tool"`, `args: {name, arguments}`.
5. Write datasets, the brand filter and date-range filter, KPI targets as saved rows, and the page. Check it as the type describes and fix what fails.
6. Record the dashboard slug and build date in the registry doc. Add one line to `claude/marketing-activity-log.md`.
7. Hand over in two or three plain sentences: what it shows, that every live number runs on the reader's own Zernio and OpenSEO connections, and which brands still show empty because they are not connected.

## Refresh or extend

- "Refresh": live queries refresh on open. Re-run step 0, then update only what changed: new profiles, new ad accounts, new GA4 properties. A new Zernio profile appears in the brand filter automatically; add its targets row and any per-account ads dataset.
- "Add a view": read the spec's section list first so the addition fits the layout, then follow the Data type's rules for changes (tell Gregg which printed numbers moved).
- New platform connected for a brand: nothing to do for social panels (they query by profile). For a new ads network, add its account to the ads datasets.

## Alerts Claude raises in chat

Whenever any mcc skill runs and sees one of these, mention it in one line at the end:

- A connection expiring within 7 days or needing reconnect.
- A brand with fewer than 7 days of scheduled posts ahead (for brands with a cadence in their brand file).
- Failed posts in the last 7 days.
- An ads account spending over 110% of its pacing target, or a campaign with spend and zero results for 3+ days.
- Zernio connector still on API v1 (until March 7, 2027).

## Second brain

After a build or a major extension, if Gregg's SecondBrain folder (`/Users/greggmaynard/SecondBrain`) is connected through the device bridge, write a summary note there with frontmatter `tags`, `date`, `agent: claude` and `[[Wikilinks]]` to the brands touched. If it is not connected, skip silently.

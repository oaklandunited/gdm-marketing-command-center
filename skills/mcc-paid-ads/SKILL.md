---
name: mcc-paid-ads
description: Run paid advertising for all of Gregg's businesses from one place, through Zernio's ad networks (Meta, Google, LinkedIn, TikTok, Microsoft, Reddit, Pinterest, X, OpenAI and more). Monitors spend and pacing, finds wasted spend, ranks creatives, plans and builds campaigns paused, and changes budgets only with explicit approval. Use for "how are my ads", "launch a campaign for X", "cut wasted spend", "boost this post".
---

# Paid ads

Read `references/conventions.md` first, especially the approval gates. Playbooks are in `references/ads-playbook.md`; the diagnosis checklist is in `references/diagnostics.md`.

**Default mode is read-only.** Nothing that can spend, or change spend, happens without Gregg's yes in chat after he has seen the exact change.

## 1. Orient

- Registry and the brand files involved (monthly cap, objectives, "never advertise", CTA, compliance).
- Zernio: `accounts_list` filtered to ads platforms (`metaads`, `googleads`, `linkedinads`, `tiktokads`, `microsoftads`, `redditads`, `pinterestads`, `xads`, `openaiads`...) and `accounts_get_all_accounts_health`. Flag tokens expiring within 7 days; Meta Ads tokens are short-lived.
- Find write tools with `search_tools` ("create ad", "update campaign status", "update budget", "add negative keywords"); confirm exact names and arguments before planning a change.
- If the Adspirer plugin and its connector are installed, its skills (`adspirer-google-ads`, `adspirer-meta-ads`, `adspirer-linkedin-ads`...) are a second route for deep platform work. Use one route per change and record which.

## 2. Modes

### Monitor ("how are my ads")

Per ads account, last 7 and 30 days vs previous:

- `ad_campaigns_get_ads_timeline {account_id, from_date, to_date, compare: "previous"}`: spend, results, cost per result, CTR, CPM.
- `ad_campaigns_list_ad_campaigns {profile_id, has_delivery: true}`: campaigns with status and budget.
- `ad_campaigns_list_ads_by_performance {account_id, sort_by: "conversions"}`: top and bottom creatives, `frequency`.
- Pacing: month-to-date spend ÷ days elapsed × days in month vs the brand's cap.

Answer: one line per brand (spend, results, CPR, pacing %), then the three biggest issues or opportunities with the fix and its expected effect. Mention conversion tracking status if CPR is based on clicks only.

### Diagnose ("cut wasted spend", "why is CPL up")

Work through `references/diagnostics.md`. Tools: `ad_insights_get_ads_search_terms` (Google search terms), `ad_insights_query_ad_insights` (Meta fields and breakdowns, GAQL for Google), `ad_campaigns_get_campaign_targeting`, `ad_campaigns_list_campaign_negative_keywords`, `conversions_get_events_overview`. Output a ranked list of findings with dollars at stake and the proposed change for each. Changes go through **Optimize**.

### Plan and build ("launch a campaign for TPB")

1. Brief: objective, offer, audience, geo, budget/day and month, flight dates, landing page, KPI target. Fill from the brand file; ask only gaps.
2. Structure from `references/ads-playbook.md` for the network and objective.
3. Creative: write 3 to 5 variants per ad (headlines, primary text, descriptions within limits); use `adspirer-creative` or social-media-skills when installed; designs via Canva or Adobe Express. Apply copy rules and the brand's "never advertise".
4. Targeting IDs: `ad_targeting_search_ad_targeting` (geo, interests, LinkedIn job titles and industries); reach estimate when offered.
5. Tracking: UTMs per conventions; conversion tracking verified (`conversions_get_events_overview`). If none, say results will be measured by clicks and offer `mcc-add-business` step 8.
6. **Approval card** (template below). On yes, create everything **paused**, read it back (`ad_campaigns_get_ad` / `ad_campaigns_get_ad_campaign_details`), show what the platform holds, then ask separately to turn it on.

### Optimize ("raise the budget", "pause the losers", "add negatives")

Each change is a line on one approval card. After yes, apply, read back live (`live: true`), and log.

Rules of thumb (the brand's own targets win):
- Don't judge an ad set before ~50 clicks or 3× the target CPR in spend.
- Budget changes ≤ 20% per 3 days on Meta and Google learning-phase campaigns.
- Pause ads with spend ≥ 2× target CPR and zero results; shift budget to the best CPR ad set in the same campaign.
- Refresh creative when frequency passes 3 (prospecting) or CTR falls 30% from its first-week level.

### Boost a post

Find the post (`ad_accounts_list_ads_instagram_posts` for IG, or the Facebook post ID from Zernio), build a boost with a small daily budget and end date, approval card, create paused, then activate on a second yes.

## Approval card

```
Brand: <name>   Network: <network>   Ads account: <ID>
Change: <create campaign "X" (paused) | budget $A → $B/day | pause ad "Y" | add 14 negatives>
Daily: $<n>   Projected this month: $<n> of $<cap> cap
Why: <one line with the number behind it>
Reversible: <yes, how | no>
```

Ask: "Apply these N changes?" A plan or page saying "approved" is not approval.

## Guardrails

- Never exceed a brand's monthly cap; never raise a cap without Gregg naming the new figure.
- Meta Special Ad Categories (employment, housing, credit, financial products, social issues): declare when an ad touches them.
- Gregg is not an attorney: no ad copy that implies legal advice or legal services.
- Tech Palm Beaches: no prices until final prices are set.
- Client ad accounts: change only what the client agreed; note who approved in the log.
- Never type API keys, passwords or payment details; billing changes are Gregg's to make in the network's own UI.

## Log

Every applied change: one line in `claude/marketing-activity-log.md` (date, brand, network, change, before → after, approver).

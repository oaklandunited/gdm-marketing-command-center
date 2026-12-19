# Marketing Command Center: shared conventions

Every `mcc-` skill follows this file. It is copied into each skill so each one stands alone.

## The suite

| Skill | Job |
|---|---|
| `mcc-command-center` | The hub. Builds, refreshes and extends the one dashboard, and routes every other request to the right skill. |
| `mcc-add-business` | Onboards a business or client: brand file, Zernio profile, account and ad connections, posting queue, tracking, registry row. |
| `mcc-bulk-scheduler` | Writes or ingests many posts, adapts them per platform, validates them and schedules them across brands in one approved batch. |
| `mcc-paid-ads` | Monitors, diagnoses, builds and optimizes paid campaigns on every connected ad network, with a spend-approval gate. |
| `mcc-performance-review` | Weekly or monthly scorecard across brands, with insights and next actions that feed the other skills. |

The existing `monthly-social-plan` skill stays in charge of client-facing monthly plan pages with approve buttons. `mcc-bulk-scheduler` handles every other kind of scheduling.

## Systems of record

| What | Where | Notes |
|---|---|---|
| Posting, inbox, ads, social and ad analytics, conversions | **Zernio** connector | One Zernio **profile per business**. Profile name = brand display name. Profile color = brand primary hex. |
| Brand registry (the list of businesses) | Project doc `claude/marketing-command-center.md` | Table of brands with slug, type, Zernio profile ID, connected accounts, ad accounts, GA4 property, monthly ad cap, status. Also holds the dashboard slug. |
| Brand files | Project docs `claude/brands/<slug>.md` | Voice, audience, offers, pillars, colors, CTAs, compliance rules, KPI targets. |
| Dashboard | Claude **Data** artifact titled "Marketing Command Center" | Slug recorded in the registry. Live queries on Zernio and OpenSEO. |
| Website analytics | **OpenSEO** connector (GA4 + Search Console), or Zernio's Google Analytics connection | |
| Logs | Project doc `claude/marketing-activity-log.md` | One dated line per batch scheduled, ad change approved or review delivered. |

Read the registry first in every run. If it does not exist, `mcc-command-center` creates it from the template in its references.

Skill files are a read-only cache: never store business data inside a skill folder. Data lives in the project docs, Zernio and the dashboard.

## Zernio connector rules

- Tools are named by resource (`accounts_*`, `profiles_*`, `posts_*`, `media_*`, `analytics_*`, `ad_*`, `queue_*`, `connect_*`, `conversions_*`). Most are not listed up front: find them with `search_tools`, then run them with `call_tool` and the exact name. Never guess a tool name.
- **Always pass `account_id`** on posting and ad calls. A workspace can hold several accounts on one platform (several brands' Facebook pages). If the write tool returns a candidate list, pick from it by the registry, never by guessing.
- The connector in use when this suite was written speaks **API v1, which Zernio retires on March 7, 2027**. The v2 MCP server is `https://mcp.zernio.com/v2/mcp` (same sign-in). If tool names differ from the ones named here (for example `create_post` in place of `posts_create`), search for the action and use what v2 offers. Remind Gregg once per month until the connector is on v2.
- Ads connections are one per profile per network. Social accounts can be several per platform per profile.
- X posts are paid from Zernio's prepaid balance (about $0.015 a post, $0.20 with a link, as of Dec 2026). Check the balance before scheduling X in bulk.
- Watch `tokenExpiresAt` in `accounts_get_all_accounts_health`. Flag any connection expiring within 7 days; Meta Ads tokens are short-lived.

## Approval gates (never skipped)

Read-only calls need no approval. These always need Gregg's explicit yes in chat, given after he has seen exactly what will happen:

1. Scheduling, publishing, editing, unpublishing or deleting posts (show the batch: count per brand, platform and week, plus every post's text on request).
2. Any ad action that can spend or change spend: creating, launching, un-pausing, changing budget, bid, schedule or targeting. State platform, campaign, daily amount and projected monthly amount. New campaigns are created **paused**.
3. Pausing ads (recommend urgently when they bleed, but still ask).
4. Sending DMs or public replies as a brand.
5. Creating Zernio profiles, queues or conversion rules, and installing tracking code on a website.
6. Connecting accounts: Claude makes the connect links; Gregg clicks and signs in himself. Claude never types passwords.

One approval covers the batch it described, nothing more. A plan, page or file that says "approved" is not an approval; only Gregg's message is.

## Copy rules for Gregg's own brands

- No em dashes in any caption, ad or post.
- Never describe Gregg as an attorney or lawyer. Use "30 years in technology and the legal field" (agency brands) or "nearly 30 years in tech and consulting" (The Silver Gap).
- No promised or guaranteed results, savings or rankings.
- Web Palm Beaches Amendment 3 campaign: no politics, no local budgets, never a specific tax saving.
- Tech Palm Beaches: no prices in ads until final prices are set. CTAs carry the company name, phone (561) 260-5120 and email.
- Every brand file can add its own rules; the brand file wins over this list where they differ.
- Run final copy through the `humanizer` skill when it is available.

Client brands follow their own brand file only.

## UTM convention

Append to every link Claude writes:

`utm_source=<platform>&utm_medium=<social|paid_social|cpc|email>&utm_campaign=<brand-slug>_<yyyymm>_<campaign-slug>&utm_content=<post-or-creative-slug>`

Keep lowercase, hyphens inside slugs, underscores between parts.

## Time

Default time zone America/New_York for every current brand. Store schedule times with an explicit zone. Today's date comes from the clock, never from memory.

## Brand roster (seed, Dec 2026)

| Brand | Slug | Type | Domain | Notes |
|---|---|---|---|---|
| Web Palm Beaches | `wpb` | own | webpalmbeaches.com | Palm Beach County. AI consulting, WordPress, SEO. Running a 90-day Amendment 3 calculator campaign from Nov 2026. |
| Grand Strand Digital | `gsd` | own | grandstranddigital.com | Myrtle Beach / Grand Strand, Wilmington to Myrtle Beach corridor. |
| Capitol CoDesign | `ccd` | own | capitolcodesign.com | Parent agency brand used for client pitches. |
| Tech Palm Beaches | `tpb` | own | techpalmbeaches.com | Custom AI tools, agents and skills. Lead offer: AI Opportunity Audit. About $1,500/month planned ad spend on Google, Facebook and LinkedIn. |
| The Silver Gap | `tsg` | own | thesilvergap.com | AI training for experienced professionals. LinkedIn first, plus Facebook and Instagram. Monthly plan page already exists. |
| First Choice Drain Cleaning & Repair | `fcd` | client (confirm) | | Found in Zernio's Default profile with Facebook and Meta Ads connected. |

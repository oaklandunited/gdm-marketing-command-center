# GDM Marketing Command Center

One web app to run social media and paid advertising for every GDM business and client from one place: Web Palm Beaches, Grand Strand Digital, Capitol CoDesign, Tech Palm Beaches, The Silver Gap, and the clients they serve.

It is a [Floot](https://floot.com) app (TypeScript, React 19, Postgres) that reaches every social platform and ad network through **one integration: the Zernio API v2**. No per-platform developer apps, app reviews or tokens to manage.

> **Source of truth:** the live code lives in the Floot project `GDM Marketing Command Center` (`1ee7662a-5270-4703-9b50-2b64a84b9c94`). This repository is a verified mirror of it, plus documentation, the database schema and the Claude skills that run the same workflows from chat. See [Keeping this repo in step](#keeping-this-repo-in-step).

## What it does

| Area | Status | What you get |
|---|---|---|
| **Overview** | Phase 1, live in preview | Brand filter and 7/30/90-day period; KPI cards (exposure, followers gained, engagement rate, posts published, ad spend, ad results) against the prior period; alerts; ad spend chart; upcoming and failed posts; brand cards; connection health and token expiry. |
| **Zernio sync** | Phase 1 | Read-only pull of profiles, accounts, health, social metrics, scheduled and failed posts, ad accounts and daily ad metrics. Every 4 hours once published (paid Floot plan), plus a **Sync now** button. |
| **Compose** | Phase 2 | One post to many accounts of a brand: per-account captions, media links, first comment, a date and time or the brand's Zernio queue, live character counts, copy-rule checks and a preview. |
| **Spreadsheet import** | Phase 2 | CSV with one row per post (template included), up to 200 rows, row-by-row checks before anything is saved. |
| **Approvals** | Phase 2 | The only path that posts. Waiting / Drafts / Scheduled / Failed / Rejected queues, bulk select, a confirmation that lists every live account, reject with a reason, edit and resubmit, and an activity log of who did what. |
| **Calendar** | Phase 2 | Month view of everything scheduled in Zernio plus drafts and posts waiting for approval, per brand. |
| Ads actions, CRM handoff, AI captions, weekly review, client portal | Planned (phases 3 to 5) | See [docs/roadmap.md](docs/roadmap.md). |

## Ground rules built into the code

1. **Nothing posts or spends without a person approving it in the app.** `endpoints/drafts/decide_POST.ts` is the only code that creates posts in Zernio, and only for drafts a signed-in person approves after a confirmation dialog. It re-validates with Zernio first and refuses anything with an error.
2. **Read-only sync.** `helpers/zernioSync.tsx` never writes to Zernio.
3. **Copy rules for Gregg's own brands** (`helpers/copyRules.tsx`): no em dashes, never describe Gregg as an attorney or lawyer, no promised or guaranteed results. They show as warnings on the draft and in the approval queue.
4. **Internal app.** Everyone signs in with Floot; there are no app passwords. Every endpoint calls `requireViewer()`.
5. **One server-side secret:** `ZERNIO_API_KEY`, stored in Floot, never sent to the browser.

## How it fits together

```
Browser (Overview, Compose, Approvals, Calendar)
   │  typed fetch helpers + React Query
   ▼
Floot endpoints (serverless, requireViewer on every call)
   │                         │
   ▼                         ▼
Postgres (brands, accounts,   Zernio API v2 (api.zernio.com/v2)
 drafts, metrics, logs)  ◄──  11 social platforms, 12 ad networks,
   ▲                          GA4, conversions
   │
Scheduled job zernioSync (every 4 h, America/New_York)
```

Details: [docs/architecture.md](docs/architecture.md) · Database: [sql/schema.sql](sql/schema.sql)

## Brands and Zernio profiles

One Zernio **profile per business**. A brand links itself on the next sync when a Zernio profile has the brand's exact name (or slug); its connected accounts then appear everywhere. Seeded brands: `wpb`, `gsd`, `ccd`, `tpb`, `tsg` (own) and `fcd` (client).

## Repository layout

```
app/                  Mirror of the Floot project (pages, components, helpers, endpoints, base.css)
  pages/              Routes: _index (Overview), compose, approvals, calendar
  components/         AppShell, DraftEditor, SpreadsheetImport + Floot's seeded UI kit
  endpoints/          dashboard, sync, calendar, composer/options, drafts/{create,update,list,decide}
  helpers/            Zernio client, sync, validation, copy rules, time-zone and CSV helpers, hooks
  static/__dev/       Design principles, scheduled jobs, project prompt
sql/schema.sql        Postgres schema and seed brands
docs/                 Architecture, roadmap, operations
skills/               The five mcc-* Claude skills (chat-side twin of the app)
CLAUDE.md             Instructions for AI coding agents working in this repo
```

## Keeping this repo in step

Floot builds and hosts the app, so edits are made in the Floot project (by Claude through the Floot connector, or in the Floot editor). After a change, ask Claude to **"mirror the Command Center to GitHub"**: it reads every file from Floot, checks each one against Floot's SHA-256, and commits the result here. Edits made directly in this repo do not reach the live app until they are applied in Floot.

## Setup checklist

- [x] Floot project with Postgres
- [x] `ZERNIO_API_KEY` connected in Floot
- [ ] One Zernio workspace for everything (today the app's key and Claude's Zernio connector reach two different workspaces)
- [ ] A Zernio profile per brand, named exactly like the brand, with its accounts connected
- [ ] Publish (Internal) on a paid Floot plan to start the 4-hour sync
- [ ] Invite staff in Floot's publish screen

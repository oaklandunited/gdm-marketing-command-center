# Architecture

## Platform

- **Floot** hosts the app: React 19 pages, serverless endpoints (GET/POST only), Postgres through Kysely with a camelCase plugin (SQL is snake_case), scheduled jobs, and Floot sign-in (`@floot/viewer`).
- **Zernio API v2** (`https://api.zernio.com/v2`, Bearer key) is the only outside integration. v2 is strict: unknown fields answer `400 unknown_field`, list endpoints page with `cursor` / `pagination.nextCursor`, records use `id`.

## Zernio operations used

| Purpose | Operation | Where |
|---|---|---|
| Profiles | `GET /profiles` | `helpers/zernioSync.tsx` |
| Accounts | `GET /accounts` | sync |
| Connection health, token expiry | `GET /account-health` | sync |
| Social metrics (7/30/90 days and prior period) | `GET /metrics/share-card?profileId&fromDate&toDate` (a 422 `share_card_empty` is treated as zero) | sync |
| Scheduled and failed posts | `GET /posts?profileId&status&fromDate&toDate` (ISO datetimes) | sync |
| Ad accounts | `GET /ad-accounts?profileId` | sync |
| Daily ad metrics (90 days) | `GET /metrics/ad-accounts?adAccountId&fromDate&toDate&granularity=day` | sync |
| Pre-flight checks | `POST /posts/validations` | `helpers/validateDraft.tsx` |
| Schedule a post (approval only) | `POST /posts` with `Idempotency-Key: gdm-draft-<id>-<updatedAt>` | `endpoints/drafts/decide_POST.ts` |

The post body (`helpers/zernioPostBody.tsx`) sends `content`, `platforms[{platform, accountId, customContent?, platformOptions.firstComment?}]`, `mediaItems[{type, url}]`, `scheduledFor` or `queuedFromProfile`, `timezone: America/New_York` and `externalId: gdm-draft-<id>`. `profileId` is left out: v2 accepts it only for platform-less drafts. First comments are sent for Facebook and Instagram only.

## Data model

See `sql/schema.sql`.

| Table | Holds |
|---|---|
| `brands` | Each business or client: slug, type (own/client), status, Zernio profile ID, chip color, domain, monthly ad cap |
| `social_accounts` | Every Zernio connection with health, token expiry, followers |
| `ad_accounts`, `ad_daily` | Ad accounts per brand and their daily spend, impressions, clicks, conversions |
| `metric_snapshots` | One row per brand and period (7/30/90) with the prior period alongside |
| `posts` | Zernio's scheduled and failed posts (synced) |
| `post_drafts` | Posts written in the app: targets, media, schedule, validation issues, status, who created and decided |
| `activity_log` | Who submitted, edited, approved, rejected or cancelled what, and when |
| `sync_runs` | Each sync with its summary and warnings |

Draft statuses: `draft` → `pending_approval` → `scheduled` (or `rejected` / `failed` / `cancelled`). Only `pending_approval` can be approved, only with no error-level issues after a fresh validation.

## Endpoints

| Route | Method | Purpose |
|---|---|---|
| `/_api/dashboard?brand&days` | GET | Overview data, KPIs, alerts |
| `/_api/sync` | POST | Run the Zernio sync now (one at a time) |
| `/_api/composer/options` | GET | Brands and their posting accounts |
| `/_api/drafts/create` | POST | Save or submit 1 to 200 drafts (all rows checked first, inserted in one transaction) |
| `/_api/drafts/update` | POST | Edit, re-validate, resubmit |
| `/_api/drafts/list?status&brand` | GET | Queues and counts |
| `/_api/drafts/decide` | POST | Approve (schedules in Zernio), reject with reason, cancel |
| `/_api/calendar?month&brand` | GET | Month view items |

## Scheduled job

`static/__dev/scheduled-jobs.json`: `zernioSync` at minute 17 of every 4th hour, America/New_York. Floot runs schedules only for published apps on a paid plan.

## Time zones

All scheduling is America/New_York. `helpers/easternToIso.tsx` turns a wall-clock date and time into a UTC instant (DST-safe); `helpers/easternParts.tsx` does the reverse; `helpers/easternDate.tsx` gives Eastern calendar dates for metric windows.

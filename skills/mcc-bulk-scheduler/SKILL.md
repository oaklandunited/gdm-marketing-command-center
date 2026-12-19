---
name: mcc-bulk-scheduler
description: Schedule social posts in bulk across all of Gregg's businesses through Zernio. Ingests a CSV, sheet or doc, or writes the posts, then adapts each per platform, adds UTMs, validates, shows one review and schedules the approved batch. Also bulk reschedules, edits or clears posts. Use for "schedule these", "load this CSV", "write 30 posts for next month across WPB and GSD".
---

# Bulk scheduler

Read `references/conventions.md` first. Platform limits and rules are in `references/platform-specs.md`. The canonical row format is `assets/bulk-template.csv`.

Client monthly plan pages with approve buttons belong to `monthly-social-plan`; "push approved posts" goes there. Everything else that schedules goes here.

## 1. Orient

- Registry `claude/marketing-command-center.md` and each involved brand file `claude/brands/<slug>.md`.
- For each brand: Zernio `accounts_list {profile_id}`. Map platform names to **account IDs**; never schedule without one. If a brand lacks an account for a requested platform, drop those rows and say so, or route to `mcc-add-business`.
- Existing schedule: `posts_list {status: "scheduled", profile_id, date_from, date_to, limit: 100}` for the batch window (page through), to avoid collisions.

## 2. Get the rows

Pick the path that matches what Gregg gave:

| Input | Do |
|---|---|
| CSV / XLSX attached | Read it; map its columns onto the template's columns (show the mapping if it is not obvious). |
| Claude Sheet or Google Sheet | Read it through Claude Docs or Google Sheets. |
| Doc, notes, a list of topics | Turn each item into a row. |
| "Write N posts for X" | Generate them (below). |
| Blog post, video, webinar | Repurpose into a set of rows across platforms (use `cross-platform-repurposing` when installed). |

### Writing posts

- Spread across the brand's content pillars by their shares; no two posts in a row from the same pillar on one account.
- Follow the brand file's voice, CTAs and rules, plus the global copy rules. Use `hook-writer`, `caption-writer`, `linkedin-post-writer` or `carousel-writer` from social-media-skills when installed.
- Each post has one idea, one CTA, and a platform-native shape (see specs). Write per-platform variants in `custom_content_<platform>` instead of pasting one caption everywhere.
- Media: use files Gregg gave; otherwise propose a tile spec (headline, subhead, layout) in `notes`, and offer to make designs in Canva (`canva-bulk-create` / `autofill-design` with the brand kit) or Adobe Express. Posts that need media and have none are created as drafts, not scheduled.
- Run captions through `humanizer` when installed.

## 3. Prepare each row

1. **Times.** Explicit `schedule_time` in America/New_York, or `use_queue=true` to take the profile's next queue slots. Spacing rules: at least 3 hours between posts on one account; no more than the brand file's posts/week per platform; B2B brands skip weekends unless the brand file allows them; avoid US holidays unless the post is about the holiday.
2. **Links and UTMs.** Append UTMs per conventions. LinkedIn and Instagram: link goes in `first_comment` (LinkedIn) or "link in bio" (Instagram), not the caption.
3. **Media.** For files: `media_generate_upload_link`, upload, `media_check_upload_status`, then `validate_media` per platform. For Canva: export, then upload the same way.
4. **Validate.** `validate_post` for every row (platform limits, media rules). Fix what can be fixed (trim, move link, split thread); mark the rest.
5. **X cost.** If X rows exist, count them, estimate cost from conventions, and check the Zernio balance before scheduling.

## 4. One review, one approval

Show Gregg:

- Totals: posts per brand × platform × week, plus drafts and dropped rows with reasons.
- Up to 15 posts: a table in chat (brand, platform, local time, first line, media yes/no).
- More than 15: build a review **Sheet** artifact (list types, Sheets) with one row per post and every caption in full, and give the totals in chat.
- Collisions with already-scheduled posts, and any copy-rule fixes made.

Ask once: "Schedule these N posts across <brands>?" Only Gregg's yes in chat approves.

## 5. Schedule

- Same text to several platforms of one brand at one time: `posts_cross_post` with `platforms` and parallel `account_ids`.
- Otherwise `posts_create` per row with `account_id`, `scheduled_for` (or the queue option), media and `first_comment` where supported. Confirm argument names from the tool schema; on v2 search for the create action.
- Zernio also has `posts_bulk_upload_posts` (CSV). Use it only if the connector accepts the file through `call_tool`; run `dry_run: true` first and compare its count with the batch.
- Work in groups of 10. On a failure, read the error, fix once, retry once; then leave the row and report it.
- Collect every Zernio post ID.

## 6. Report and log

- In chat: scheduled count per brand and platform, drafts, failures with reasons, first and last post times.
- Append to `claude/marketing-activity-log.md`: date, brands, counts, window, review sheet link.
- If the dashboard exists, the calendar shows the new posts on next open.

## Bulk changes

| Request | Do (always show the list and get a yes first) |
|---|---|
| Reschedule ("move all GSD LinkedIn posts next week to Tuesday") | `posts_list` with filters, show old → new times, `posts_update` each. |
| Edit text across posts | Show before/after for each, `posts_edit_post` or `posts_update`. |
| Pause a brand | Move its scheduled posts to drafts (search `search_tools` "unschedule post to draft") or delete with approval. |
| Clear a window | `posts_bulk_delete_posts` with filters; state the exact count first. Published posts are only hidden, never removed from the platform, unless Gregg asks for `posts_unpublish_post`. |
| Retry failures | `posts_list_failed`, show reasons, `posts_retry` or `posts_retry_all_failed`. |

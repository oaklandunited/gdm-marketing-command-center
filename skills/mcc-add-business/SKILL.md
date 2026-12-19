---
name: mcc-add-business
description: Onboard a business or client into Gregg's Marketing Command Center. Builds its brand file, creates its Zernio profile, generates connect links for its social, ad and analytics accounts, sets its posting queue and tracking, and adds it to the registry and dashboard. Use for "add a business", "onboard client X", "connect LinkedIn for TPB".
---

# Add a business to the Command Center

Read `references/conventions.md` first: systems of record, approval gates, copy rules, roster.

Use this for a brand-new business, a new client, or connecting more accounts to a brand already in the registry (skip to the step that applies).

## 1. Gather what's already known (no questions yet)

Run together:

- `Projects.project_read` the registry `claude/marketing-command-center.md`, and `claude/brands/<slug>.md` if it exists. `project_search` the brand name.
- Memory files for the brand (the listing names them).
- Website: `WebFetch` the home, services and about pages. Where OpenSEO is connected, `get_website_styleguide` and `get_brand_profile` for colors, fonts and positioning.
- Canva `list-brand-kits` for an existing kit.
- Zernio `profiles_list` (name match) and `accounts_list` with `search` = brand name, to find accounts already connected somewhere (often in the Default profile).

## 2. Ask only for the gaps, once

One `AskUserQuestion` call, up to four questions, only for what step 1 did not answer. Typical gaps:

- Which platforms to run (preselect from `references/platform-playbook.md` by business type).
- Which ad networks and the monthly ad cap.
- Primary goal and KPI targets (leads/month, posts/week, CPL ceiling).
- Brand-specific copy rules or claims to avoid.

If Gregg is away, use the playbook defaults and mark them "assumed" in the brand file.

## 3. Write the brand file

Fill `references/brand-file-template.md` and save it with `Projects.project_write` at `claude/brands/<slug>.md`. Slugs are 2 to 4 lowercase letters (`wpb`, `tpb`, `fcd`). Mark every assumed value "(assumed, confirm)".

## 4. Zernio profile (approval)

Show: profile name, color hex, description. On Gregg's yes, `profiles_create`. If a profile for the brand already exists, reuse it.

If the brand's accounts already sit in another profile (for example Default), say so and ask whether to move them. Find the move tool with `search_tools` ("move account to profile"); if none exists, reconnect them on the new profile with `reconnect_account_id` semantics or leave them and record the mapping in the registry.

## 5. Connect links (Gregg clicks)

For each chosen platform, `search_tools` then `call_tool`:

- Social: `connect_get_connect_url` `{platform, profile_id}` for facebook, instagram, linkedin, twitter, tiktok, youtube, threads, pinterest, bluesky, googlebusiness. Pass `expected_username` when the handle is known so a wrong login is refused. Instagram: default Instagram Login; use `login_method: "facebook_login"` only when the IG account is run through a Facebook Page and ads will boost IG posts.
- Ads: search `search_tools` "connect ads account" for the ads connect flow (Meta Ads, Google Ads, LinkedIn Ads, TikTok Ads, Microsoft Ads, Reddit, Pinterest, X). OpenAI Ads connects with an API key Gregg pastes into Zernio himself; never ask for the key in chat.
- Analytics: `connect_get_google_analytics_connect_url` `{profile_id}`, or set the GA4 property in OpenSEO (`list_google_analytics_properties`, then `set_google_analytics_property` on the brand's OpenSEO project).
- Optional sales sources: Stripe, HubSpot, GoHighLevel connect URLs, when the brand sells online or runs a CRM there.

Present the links as a short checklist grouped Social / Ads / Analytics, with the prerequisite for each from the playbook (LinkedIn page admin, Instagram professional account, verified Google Business location, Meta Business Manager access). Tell Gregg to say "done" when finished.

## 6. Verify

`accounts_list {profile_id}` and `accounts_get_all_accounts_health {profile_id}`. Report each platform as connected, missing or unhealthy. For ads connections, note which ad accounts were selected. Flag tokens expiring within 7 days.

## 7. Posting queue (approval)

Propose a queue per the brand's cadence: slots per platform, America/New_York unless the brand file says otherwise, from the playbook's starting slots. Once the brand has 30+ published posts, use `analytics_get_best_time_to_post {profile_id}` instead (its hours are UTC: convert). On yes, `queue_update_queue_slot` (or `queue_create_queue_slot` for an extra queue). `queue_preview_queue` to show the next slots.

## 8. Conversion tracking (optional, approval)

Only when the brand will run paid ads or wants lead attribution:

1. `conversions_get_setup {profile_id}`, then `conversions_get_install_snippet` for the site tag and the server, if the site has a backend.
2. The site code lives in the GitHub repos named in the project instructions (Web-Palm-Beaches, Grand-Strand-Digital, capitol-codesign-site) or the brand's own repo. Show the exact change; on yes, make it on a branch and open a PR (never push to the default branch).
3. `conversions_send_test_event {profile_id}`; setup is verified when every destination reports sent.

## 9. Registry, dashboard, log

- Update the brand's registry row: Zernio profile ID, accounts, ads accounts, GA4 property, ad cap, status `live` (or `connecting` if links are outstanding). Use `project_write` with `edits`.
- If the dashboard exists: add the brand's targets row and its ads datasets per `mcc-command-center`'s spec. The brand filter picks up the new profile by itself.
- One line in `claude/marketing-activity-log.md`.

## 10. Hand off

End with the one natural next step: a first batch with `mcc-bulk-scheduler`, a monthly plan page with `monthly-social-plan` (client brands), or a launch with `mcc-paid-ads`.

# Working on the GDM Marketing Command Center

- The live app is the Floot project `1ee7662a-5270-4703-9b50-2b64a84b9c94`. Change code there (Floot connector: `read_file`, `apply_patch`, `execute_sql`), then mirror it here. Files under `app/` are a copy; editing them alone changes nothing live.
- When mirroring, read every file from Floot, verify each against the SHA-256 Floot reports, and commit only verified files. Skip `*.example.tsx` and generated files (`static/__dev/dependencies.json`, `history.md`, `database.json`).
- Never add a code path that posts, edits, deletes or spends on a platform outside `endpoints/drafts/decide_POST.ts`, and never without a person's approval in the app. Ad actions (phase 3) follow the same pattern: draft, approve, then act, with new campaigns created paused.
- Zernio API v2 only (`https://api.zernio.com/v2`). It rejects unknown fields: confirm parameter names against `https://zernio.com/openapi-v2.json` before adding a call.
- Secrets live in Floot (`ZERNIO_API_KEY`). Never commit keys or put them in the database.
- SQL is snake_case; TypeScript uses camelCase through Kysely's plugin. Fixed value sets are Postgres enums.
- Copy for Gregg's own brands: no em dashes, never call Gregg an attorney or lawyer, no promised results.
- Time zone for everything user-facing: America/New_York.

# Marketing Command Center: registry

Source of truth for which businesses the Command Center runs. Every `mcc-` skill reads this first. Edit by hand or ask Claude ("add a business", "mark FCD inactive").

- **Dashboard:** _(slug, title, build date)_
- **Zernio connector:** _(v1 or v2; v1 retires March 7, 2027)_
- **Last reconciled with Zernio:** _(date)_

## Brands

| Brand | Slug | Type | Status | Zernio profile ID | Social accounts (platform: account ID) | Ads accounts (network: account ID) | GA4 property | Monthly ad cap | Brand file |
|---|---|---|---|---|---|---|---|---|---|
| Web Palm Beaches | wpb | own | not connected | | | | | | claude/brands/wpb.md |
| Grand Strand Digital | gsd | own | not connected | | | | | | claude/brands/gsd.md |
| Capitol CoDesign | ccd | own | not connected | | | | | | claude/brands/ccd.md |
| Tech Palm Beaches | tpb | own | not connected | | | | | $1,500 (planned) | claude/brands/tpb.md |
| The Silver Gap | tsg | own | not connected | | | | | | claude/brands/tsg.md |

Status values: `not connected`, `connecting`, `live`, `paused`, `archived`.

## Unassigned in Zernio

Accounts found in Zernio that no brand row claims (often in the Default profile). Decide: assign to a brand, or leave.

| Platform | Account | Account ID | Current Zernio profile | Decision |
|---|---|---|---|---|

## Open issues

- _(expiring tokens, failed posts, mismatches)_

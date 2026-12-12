# Vastu web app: project plan (draft for owner approval)

Decision 2026-12-10: the app is free to use. Any paid-tier, pack or payment step below is an old draft and is superseded. Do not build it without a new owner decision.

Full step list: `project-steps.csv` (1,240 steps, each with where and how it is checked). Opens in Excel.

## Where everything runs

| Work | Where |
|---|---|
| Drawing, editing, sizes, views, centre, chakra, gates, area chart | User's browser |
| Photo shrinking, PDF report | User's browser |
| Saved copy for offline use | User's browser storage |
| Login code, device limit, payment check, sync | Cloudflare serverless (no server of our own) |
| Code and tests | Developer laptop and GitHub |

## Login: 1 mobile + 1 laptop

- Each account has two slots: one mobile and one laptop/desktop.
- Signing in on a second mobile signs the first mobile out (same for laptops). The user is told before it happens.
- The browser reports the device type. A determined user can fake this, but never gets more than two devices at once.

## Sync

- Each wall, room and item has its own ID. Only the change is sent, not the whole drawing.
- With both devices open, changes appear in about a second.
- Offline changes are kept on the device and sent when the internet returns.
- Same field changed on both: the later change wins, and both devices show the same result.

## Cloudflare parts

| Part | Use |
|---|---|
| Pages | Serves the app |
| Workers | Login, device slots, payment check |
| Durable Objects | Live sync between the two devices |
| D1 | Accounts and project list |
| R2 | Photos |
| Email | 6-digit code |

Free allowances are expected to cover the start. Current limits and any card requirement are to be checked before building. The domain is paid.

## Order of work

| Stage | Phases | Result you can try |
|---|---|---|
| A | 1 to 5 | Draw a home on your phone |
| B | 6 to 9 | Centre, chakra, gates, chart, views, photos |
| C | 10 and 11 | Login and two-device sync |
| D | 12 and 13 | Payment and report |
| E | 14 and 15 | Words and final device checks |

## Still needed from the owner (Vastu expert)

1. Defaults: courtyard, closed balcony, projecting balcony, stairs, shaft, lift, yard.
2. Rule sheet: item, direction, good or bad, remedy.
3. 5 to 10 real plans for testing.
4. Name, domain, prices and packs.

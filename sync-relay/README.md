# Sync relay (Worker `vastu-draw-sync`, Pages function `/r/...`)

Version 2.0.0 of the relay (17 Dec 2026). **Not deployed.** The app 1.1.0 ships with sync switched off, and the relay is not on its critical path. Deploying the relay needs the owner's go.

## What it does
- Stores only data the phone or laptop has already encrypted, under a room name derived from the pairing code.
- A room is erased 7 days after its last save or delete.
- The 20-room cap is derived from the stored index (no incremental counter). A new room needs a slot.

## Secrets and bindings (owner steps; never in the repo)
- `IP_SALT`: a Worker secret (`wrangler secret put IP_SALT`, or the dashboard). It salts the hash of each client's IP, so the relay never stores a raw address. Without it, no new room is admitted (503).
- Service binding `RELAY` on the Pages project `vastu-draw` pointing at the Worker `vastu-draw-sync`.
- Durable Object binding `ROOMS` (class `Room`) in `wrangler.toml`.

## Limits and answers
| Case | Answer |
|---|---|
| 21st room while 20 are counted | 403 `room limit` |
| One client starts more than 3 new rooms in 24 h, or 5 in 7 days | 429 `too many new rooms, try later` (nothing stored) |
| Registry does not answer within 5 s, or is overloaded | 503 `relay busy, try later` (nothing stored) |
| No `IP_SALT` | 503 (no new room) |
| Unexpected error | 500 with CORS and no-store; the Pages function answers 503 `relay unavailable, try later` |

## Owner step: edge rate limit (recommended, not in code)
In the Cloudflare dashboard, Security > WAF > Rate limiting rules, add a rule for the Pages project `vastu-draw`:
- Expression: `http.request.uri.path contains "/r/"`
- Counting: per IP, 30 requests per 10 minutes (suggested; confirm the numbers)
- Action: block for 10 minutes
This is the edge guard. The per-client limit above is the in-code guard.

## Reservation proof (not built)
A first PUT cannot prove it knows the pairing code without a secret the relay also holds, so the relay cannot tell a real room from a random 32-hex name. This is why the per-client limit and the edge rule are the controls. A proof would need an app change and is not in 2.0.0.

## Tests
`node --test` runs `relay-v2.test.js` (fault injection at every storage call, double faults, crashes, outages, the 130-item room, the 20-room cap, the per-client limits, the salt, the timeout and the stale-slot reclaim) and `relay-hardening.test.js` / `relay-wipe.test.js`.

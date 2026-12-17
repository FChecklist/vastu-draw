# Sync relay (Worker `vastu-draw-sync`, Pages function `/r/...`)

Version 2.1.0 (17 Dec 2026). **Not deployed.** The app 1.1.0 ships with sync switched off. The relay deploy needs the owner's go, and the app's ticket field (version 1.2.0) comes after the relay passes its audits.

## What it does
- Stores only data the phone or laptop has already encrypted, under a room name derived from the pairing code.
- A room is erased 7 days after its last save or delete, and its ticket is then free again.
- **No IP addresses are stored.** A new room needs a **ticket** issued by the owner (see below). There are 20 tickets, so there are at most 20 rooms, by construction.

## Tickets
- The owner generates the 20 tickets on the owner's own machine: `sync-relay/tools/make-tickets.mjs`. It prints them to the terminal and stores nothing.
- A ticket is shown once and given to one user. The first save of that user's room sends it in the `X-Ticket` header. The relay checks it, binds it to that room, and refuses any other room that tries to use it (409).
- The same ticket can re-create the same room (a retry after a failure). Updates to an existing room need no ticket.
- Without a valid ticket the answer is 401 `ask the owner for a sync ticket`.
- When the room is erased (7 days after its last save or delete) its binding is freed, and the owner may hand the ticket out again.

## Secrets and bindings (owner steps; never in the repo)
- `TICKET_KEY`: a Worker secret. The same value is typed into the owner's terminal for `make-tickets.mjs`. Without it, no room is admitted (503).
- Durable Object binding `ROOMS` (class `Room`) in `sync-relay/wrangler.toml`.
- Service binding `RELAY` on the Pages project `vastu-draw` pointing at the Worker `vastu-draw-sync` (see DEPLOY).

## Answers
| Case | Answer |
|---|---|
| New room without a valid ticket | 401 `ask the owner for a sync ticket` |
| Ticket already bound to another room | 409 `this ticket is already used by another room` |
| Room already has another ticket | 409 `this room already has a ticket` |
| Registry does not answer within 5 s, or is overloaded | 503 `relay busy, try later` (nothing stored) |
| No `TICKET_KEY` | 503 `relay not configured` |
| DELETE with an old revision (`?base=` not the current `rev`) | 409 with the current `rev` |
| Unexpected error | 500 with CORS, no-store and nosniff; the Pages function answers 503 `relay unavailable, try later` |

## DEPLOY (owner step, only when the owner says go)
1. Create the Worker secret. From `sync-relay/`:
   ```powershell
   npx wrangler secret put TICKET_KEY --name vastu-draw-sync
   ```
   Type a long random value. Keep a copy for the ticket tool.
2. Deploy the Worker (the Durable Object class `Room` is created by the migration in `wrangler.toml`):
   ```powershell
   npx wrangler deploy --config sync-relay/wrangler.toml
   ```
3. Generate the tickets on the owner's machine (prints 20 codes; nothing is saved):
   ```powershell
   $env:TICKET_KEY = "<the value from step 1>"
   node sync-relay/tools/make-tickets.mjs
   ```
4. Service binding: Cloudflare dashboard > Pages > project `vastu-draw` > Settings > Functions > Service bindings. Add `RELAY` pointing at the Worker `vastu-draw-sync`.
5. The Pages function `sync-relay/pages/functions/r/[[path]].js` must be deployed as `functions/r/[[path]].js` of the Pages project. **This step is not verified here:** Pages compiles functions from a `functions/` folder of the deployed project, and `build_upload.py` does not include it. Before the relay goes live, confirm with `npx wrangler pages deploy --help` and the Pages Functions documentation how to ship the function with the app deployment. Do not assume it is in `dist-upload/`.
6. Read back: `https://vastu-draw.pages.dev/r/<any-32-hex>` must answer 401 with the ticket message (not a bare 500), and the same answer must carry `no-store` and `nosniff`.

## Owner step: edge rate limit (recommended)
Cloudflare dashboard > Security > WAF > Rate limiting rules. A generic rule for the host `vastu-draw.pages.dev`, for example 300 requests per 10 minutes per IP, action block. The numbers are a suggestion: confirm them before use. Photo uploads send many PUTs, so the number must not be low.

## Tests
`node --test` runs `relay-v2.test.js` (fault injection at every storage call, double faults, crashes, outages, the 130-item room, the 20-ticket cap, ticket valid/invalid/forged/reused/rebind-after-erase, the DELETE compare-and-swap, the timeout, the stale-ticket reclaim) and `relay-hardening.test.js` / `relay-wipe.test.js`.

## Not built
- A reservation proof on the relay itself is not needed any more: the ticket is the proof.
- Salt rotation: there is no IP salt to rotate.

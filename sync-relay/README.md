# Sync relay (Worker `vastu-draw-sync`)

Version 2.1.0 (17 Dec 2026). **Not deployed.** The current app ships with sync switched off. The deploy needs the owner's go, and the app's ticket field comes in a later app release, after the relay passes its audits.

## What it does
- Stores only data the phone or laptop has already encrypted, under a room name derived from the pairing code.
- A room is erased 7 days after its last save or delete, and its ticket is then free again.
- The relay stores no IP address. A new room needs a **ticket** issued by the owner. There are 20 tickets, so there are at most 20 rooms, by construction.
- The app (origin `https://vastu-draw.pages.dev`) calls the Worker at its own address, `https://vastu-draw-sync.<account>.workers.dev`. Only that origin may read an answer (CORS). Other origins get no CORS headers.

## Tickets
- The owner generates the 20 tickets on the owner's own machine with `sync-relay/tools/make-tickets.mjs`. It prints them to the terminal and stores nothing.
- A ticket is shown once and given to one user. The first save of that user's room sends it in the `X-Ticket` header. The relay checks it, binds it to the room named in the URL, and refuses any other room that tries to use it (409).
- The same ticket can re-create the same room (a retry after a failure). Updates to an existing room need no ticket.
- Only a PUT can bind a ticket. A GET or a DELETE never does.
- When the room is erased (7 days after its last save or delete) its binding is freed, and the owner may hand the ticket out again. The owner can also free a ticket at once (see "Owner revoke").

## Keys and secrets (never in the repo)
- `TICKET_KEY`: a Worker secret, **at least 32 bytes** (UTF-8) and random: the relay checks the length, not the randomness (generate it with the command in step 3). A shorter key is refused: the ticket's HMAC input is public, so a short key could be guessed from one ticket. Without a valid `TICKET_KEY` no room is admitted (503 `relay not configured`); existing rooms keep working.
- `ADMIN_KEY`: optional, a Worker secret, at least 32 bytes. Needed only for the owner revoke.
- Durable Object binding `ROOMS` (class `Room`) in `sync-relay/wrangler.toml`. The Worker is `workers_dev = true` (its `workers.dev` address); there is no custom route.

## Answers
| Case | Answer |
|---|---|
| GET of a room that does not exist (`/r/<id>`, or `/r/<id>/drawing`) | 404 `not found` |
| New room, no valid ticket (checked before the body is read; a PUT that declares more than 6 MB is 413 first) | 401 `ask the owner for a sync ticket` |
| New room with a valid ticket, empty body | 400 `empty body` |
| Ticket already bound to another room (also when this room holds another ticket) | 409 `this ticket is already used by another room` |
| Registry does not answer within 5 s, or is overloaded | 503 `relay busy, try later` (nothing stored) |
| No valid `TICKET_KEY` (missing or shorter than 32 bytes), new room | 503 `relay not configured` |
| DELETE without `?base=` | 400 `base required` |
| DELETE, or a drawing PUT, with an old revision (`?base=` not the current `rev`) | 409 with the current `rev` |
| The erase timer cannot be set for the save's new deadline (the platform refuses it) | 503 `not saved, try again`; the previous copy and its erase day stand |
| A request that does not finish in 20 s (a stalled storage call) | 503 `relay busy, try later`. The stalled request writes nothing after that answer. Requests to that room wait until the stalled one has finished |
| More than 8 requests waiting for one room | 429 `busy` |
| A body that arrives too slowly (15 s) | 408 `upload too slow` |
| Method other than GET, PUT, DELETE (or OPTIONS) | 405 `not allowed` |
| `live` channel without a WebSocket upgrade | 426 `websocket only` |
| Owner revoke without the right `X-Admin-Key` | 401 `not allowed` (503 `admin not configured` if `ADMIN_KEY` is missing or short) |
| Unexpected error | 500 `internal` (with no-store, nosniff and the CORS rule) |

Every answer carries `Cache-Control: no-store`, `X-Content-Type-Options: nosniff` and `Vary: Origin`. Only the app origin gets `Access-Control-Allow-Origin`.

## Deploy (owner step, only when the owner says go)
Run these from the repository root, with Node 22.12 or later and Wrangler signed in to the owner's Cloudflare account.

1. Deploy the Worker first (this also sets the hourly sweep trigger), without the key (the Durable Object class `Room` is created by the migration in `wrangler.toml`):
   ```bash
   cd sync-relay
   npx wrangler deploy
   ```
   The address is printed: `https://vastu-draw-sync.<account>.workers.dev`.
2. Smoke test before the key is set. Use a random room id:
   ```bash
   W=https://vastu-draw-sync.<account>.workers.dev
   R=$(node -e "console.log(require('crypto').randomBytes(16).toString('hex'))")
   curl -i "$W/r/$R"                                                       # 404 not found, no-store, nosniff
   printf 'A' | curl -i -X PUT --data-binary @- "$W/r/$R/drawing?base=0"   # 503 relay not configured (no key yet)
   ```
3. Make the key: a random value of 32 bytes or more, kept by the owner (not in the repo, not in chat):
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```
   Set it on the Worker (the command asks for the value):
   ```bash
   npx wrangler secret put TICKET_KEY
   ```
4. Generate the tickets on the owner's machine (prints 20 codes; nothing is saved). Run it from the repository root:
   ```bash
   TICKET_KEY='<the value from step 3>' node sync-relay/tools/make-tickets.mjs
   ```
   A key shorter than 32 bytes exits with an error and prints no ticket.
5. Smoke test with a ticket `T` the owner holds (`R` as in step 2, a new room id `R2`):
   ```bash
   printf 'A' | curl -i -X PUT --data-binary @- "$W/r/$R/drawing?base=0"                      # 401 ask the owner for a sync ticket
   printf 'A' | curl -i -X PUT -H "X-Ticket: $T" --data-binary @- "$W/r/$R/drawing?base=0"    # 200 {"rev":1}
   printf 'A' | curl -i -X PUT -H "X-Ticket: $T" --data-binary @- "$W/r/$R2/drawing?base=0"   # 409 already used by another room
   curl -i "$W/r/$R"                                                                          # 200 {"rev":1,"photos":[]}
   curl -i -X DELETE "$W/r/$R/drawing"                                                        # 400 base required
   curl -i -X PUT --data-binary '' "$W/r/$R/drawing?base=1"                                   # 400 empty body
   ```
   (`R2` is another random id; the step-5 smoke test leaves `R` in place for 7 days.)
6. CORS checks, from the app origin and from another origin:
   ```bash
   curl -i -X OPTIONS -H "Origin: https://vastu-draw.pages.dev" -H "Access-Control-Request-Method: PUT" -H "Access-Control-Request-Headers: x-ticket" "$W/r/$R/drawing"   # 204, Access-Control-Allow-Origin: https://vastu-draw.pages.dev
   curl -i -X OPTIONS -H "Origin: https://example.com" -H "Access-Control-Request-Method: PUT" "$W/r/$R/drawing"                                        # 204, no Access-Control-Allow-Origin
   ```
7. The app (a later release, not in this change) calls the absolute address above. Sync stays switched off until the owner approves the switch in a separate change.

### Rollback and kill switch
- New rooms stop being admitted: `npx wrangler secret delete TICKET_KEY` (new rooms answer 503; existing rooms keep working).
- Undo the Worker deploy: `npx wrangler rollback` (Wrangler lists the earlier versions).
- `npx wrangler delete` removes the Worker and erases every stored room. Only with the owner's knowledge.

### Owner revoke (one slot)
Frees one ticket at once: the room is erased first, then its binding is freed. Needs the `ADMIN_KEY` secret (`npx wrangler secret put ADMIN_KEY`):
```bash
ADMIN='<the value of ADMIN_KEY>'   # the owner's value; never in the repo
curl -i -X POST -H "X-Admin-Key: $ADMIN" "$W/admin/ticket/<n>"    # 200 {"ok":true,"freed":true}; 401 without the right key
```

## Rate limit (owner step, recommended)
Cloudflare dashboard > Security > WAF > Rate limiting rules, for the Worker's host `vastu-draw-sync.<account>.workers.dev`. The numbers are a suggestion: confirm them before use. Photo uploads send many PUTs, so the limit must not be low.

## Security notes
- **Front-running (audit R12, m-1).** A ticket is bound only by a PUT, to the room id in the URL of that same request. The room id is derived from the pairing code (PBKDF2, see sync.js) and is the only credential of an existing room. An observer who sees only the ticket cannot bind it, because they do not have the room id. The binding is therefore not keyed by a hash of the room id: the registry must hold the room id itself, to reach the room, and a hash would add nothing, since a binder must still present the room id. The residual case is an observer who sees both the ticket and the room id in clear text, which TLS prevents. A later app release may add a proof of possession on the first save; not built.
- **Revisions (audit R12, m-7).** Every DELETE moves the drawing revision, including a photo delete. A drawing save made from the older revision is then refused with 409 and must reload first. This is intended for the current app protocol.
- **Platform logs (audit R12, m-10).** The relay code stores and logs no IP address. Cloudflare's own request logs are outside the code and keep what Cloudflare keeps.
- **Ticket checks.** The check character catches a typo only. The tag is compared in constant time.
- **The hourly sweep (audit RELAY-A14).** A cron trigger (`[triggers]` in `wrangler.toml`, every hour at minute 17) asks the registry to reconcile. That erases rooms past their 7 days even when their own timers were refused, and frees their tickets. A failed sweep is logged and retried on the next run.
- **Writes after an answer (audit RELAY-A14).** Every write of a request or timer run is fenced: once a request has been answered 503, nothing it does afterwards can write. Requests to a room run one after another, and a request waits for the one before it to finish, so a stalled storage call holds its room until it returns (the platform's own limits end it).
- **The 7-day erase (audit RELAY-A13).** The erase timer is set to a save's new deadline before the save is acknowledged; if the platform refuses it, the commit is rolled back and the save answered 503. A room past its deadline is erased on its next request, or by the registry's reconcile, even when its timer is gone. The registry sets its own timer again on each request while a ticket is bound. A platform that refuses timers for a long time and is never contacted is the one case where data can stay past 7 days; it is then erased at the next contact.

## Tests
`node --test` (from the repository root) runs the relay suites: `relay-v2.test.js`, `relay-hardening.test.js`, `relay-wipe.test.js`, `relay-r11.test.js` (the fault findings of audit R11), `relay-r12.test.js` (the findings of audit R12), `relay-a13.test.js` (audit RELAY-A13: refused timers, stalled calls), and `relay-fault-harness.test.js` (every storage and registry call of three scenarios, five fault modes, unsliced, each run twice: with `ctx.id.name` visible and undefined; each run has a 10 s watchdog that names the call it was waiting in). The fault harness and its simulator are in `sync-relay/tools/relay-sim.mjs`. The Worker never reads `ctx.id.name`: a room keeps its id in its own state, and the registry marks itself in its storage.

## Not built
- Salt rotation and per-IP limits: there is no IP data, so none applies.
- The app's ticket field and the proof of possession: a later app release.
- A route that shows the stuck note: none exists (the note is kept in the room's bookkeeping).

# Relay changelog

## 2.1.0 - 17 Dec 2026 (not deployed)
- Audit R11 fixes: ambiguous writes are read back; a late commit re-checks its ticket; timers always re-arm; every registry and room call has a 5 s timeout; the fault harness sweeps every call.
- Audit R12 fixes: a TICKET_KEY under 32 bytes is refused (503; the tool exits); the Pages function is removed and the Worker answers CORS for https://vastu-draw.pages.dev only (Vary: Origin, preflight); the ticket is checked before the body is read; an empty body is 400; an unknown room answers 404; the owner revoke (ADMIN_KEY) frees one ticket; the README deploy steps are exact.
- Admission by owner-issued tickets (audit R10). The relay stores no IP address; the per-IP limits of 2.0.0 are removed. A ticket admits one room; 20 tickets are the 20-room cap.
- DELETE is compare-and-swap on the revision (`?base=`) and bumps it.
- `X-Content-Type-Options: nosniff` on every answer.
- Answers carry no-store and nosniff, including errors.
- Version labels, the Pages wrangler note and comments aligned to 2.1.0.
- The stuck note is kept with the room's timer bookkeeping; no route shows it yet.

## 2.0.0 - 17 Dec 2026 (not deployed)
- Redesign (audit R6): the room count is derived from the index; erase in chunks of at most 100 keys; timers re-arm with backoff.
- Per-IP limits of 3 new rooms a day and 5 a week, keyed by a salted hash (audit R8). Replaced by tickets in 2.1.0.
- A registry that does not answer in 5 s is 503 "relay busy, try later".

## 1.1.0 - 17 Dec 2026 (not deployed)
- Room cap of 20; slot fixes from audit B2; storage-error and timer fixes from audit B5.

## 1.0.8 - 13 Dec 2026 (not deployed)
- Relay hardening (audits M and N): capped streamed bodies, queue cap, live channel refuses non-GET, 15 s body time box.

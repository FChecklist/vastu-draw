# Relay changelog

## 2.0.0 - 17 Dec 2026 (not deployed)
- Redesign: the 20-room count is derived from the index; no incremental counter. A save commits with one put of the index; erase runs in chunks of at most 100 keys and resumes after failures; every timer run re-arms with backoff (audit R6).
- Per-client admission limit: 3 new rooms per 24 h and 5 per 7 days, keyed by a salted hash of the client IP (`IP_SALT` secret). 429 `too many new rooms, try later` (audit R8).
- A registry that does not answer in 5 s, or is overloaded, is 503 `relay busy, try later` (was 429 "busy", which looked like a full relay).
- The Pages function answers errors with CORS and no-store (503), never a bare 500.
- Stuck note and retry bookkeeping live under `meta`; a stuck note is readable.

## 1.1.0 - 17 Dec 2026 (not deployed)
- Room cap of 20 (owner decision); slot fixes from audit B2; storage-error and timer fixes from audit B5.

## 1.0.8 - 13 Dec 2026 (not deployed)
- Relay hardening (audit M and N): capped streamed bodies, queue cap, live channel refuses non-GET, 15 s body time box.

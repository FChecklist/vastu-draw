# Vastu Draw

Room-by-room Vastu drawing app (AstroVastu brand). Not the same product as the LALKITAB group site astrovastu.lalkitabhorary.com (that is a separate product; see operations/DECISION_REGISTER.md DEC-P10-003). Runs in the browser; drawings and photos stay on the device unless the owner uses the optional phone-and-laptop sync (encrypted on the device before it is sent).

Live: https://vastu-draw.pages.dev (Cloudflare Pages project `vastu-draw`)
Sync relay: Cloudflare Worker `vastu-draw-sync` (see `sync-relay/`).

How sync keeps your drawing private (plain words, as coded in `sync.js`):

- Your pairing code is turned into two secret values on your device, using a deliberately slow calculation (PBKDF2, SHA-256, 250,000 rounds).
- One value is a room name. It is sent to the relay (the Cloudflare server that passes changes between your devices) so the devices can find each other.
- The other value is a lock key (AES-GCM). It stays on your device. Your drawing is locked with it before it is sent.
- So the relay stores only locked data. It never receives the pairing code or the lock key.
- The relay does see: the room name, the ids of your photos (sent in the request path), the size of each locked part, a random device tag on each request, and a live connection for up to 8 devices. It sends other devices a message that says only "changed".
- The relay erases a room 7 days after its last save or delete. Reading a room does not reset that clock.

## Run locally (Windows)
    python -m http.server 8080
Then open http://localhost:8080 in Edge or Chrome.

## Test
    node --test
    python check_version.py

Both run in CI on every push (`.github/workflows/test.yml`).

## Release
Follow `VERSIONING.md`: bump VERSION, version.json, the app header and CHANGELOG together; run `python check_version.py`; commit; tag `vX.Y.Z`; deploy only a committed tag; record the deployment and rollback IDs in `DEPLOYS.md`. No deploy without a version bump.

## Licence and third-party code
Third-party files and their licences are listed in `vendor/LICENSES.txt` (ONNX Runtime, pdf.js, PaddleOCR models). The product licence is not yet chosen: owner decision (see `docs/drafts/`).

## Privacy and terms
Published as `privacy.html` and `terms.html` from version 1.0.0. The drafts in `docs/drafts/` are kept as history.

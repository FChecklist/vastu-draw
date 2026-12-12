# Vastu Draw

Room-by-room Vastu drawing app (AstroVastu brand). Runs in the browser; drawings and photos stay on the device unless the owner uses the optional phone-and-laptop sync (encrypted on the device before it is sent).

Live: https://vastu-draw.pages.dev (Cloudflare Pages project `vastu-draw`)
Sync relay: Cloudflare Worker `vastu-draw-sync` (see `sync-relay/`).

Sync security (as coded in `sync.js`), in plain words: the app turns the pairing code into two secret values on your device, using a slow calculation (PBKDF2 with SHA-256 and 250,000 rounds). One value is a room name, which is sent to the relay so the two devices can find each other. The other value is a lock key (AES-GCM), which stays on your device. The drawing is locked with that key before it is sent. So the relay stores locked (encrypted) drawing data only. It never receives the pairing code or the lock key. The relay also sees the room name, item ids (made from the time each item was created plus a random part), the size of each locked part, and a random device tag on each request. The relay erases a room 7 days after its last write.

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

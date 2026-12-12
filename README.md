# Vastu Draw

Room-by-room Vastu drawing app (AstroVastu brand). Runs in the browser; drawings and photos stay on the device unless the owner uses the optional phone-and-laptop sync (encrypted on the device before it is sent).

Live: https://vastu-draw.pages.dev (Cloudflare Pages project `vastu-draw`)
Sync relay: Cloudflare Worker `vastu-draw-sync` (see `sync-relay/`).

Sync security (as coded in `sync.js`): the pairing code is run through PBKDF2 (SHA-256, 250,000 rounds) on the device. That gives a 16-byte room id, which is sent to the relay, and a 256-bit AES-GCM key, which stays on the device. The drawing is encrypted on the device before it is sent. The relay stores encrypted drawing data only. It also sees the room id, random item ids and the size of each encrypted part, and it never sees the pairing code or the key. The relay erases data after 7 idle days.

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

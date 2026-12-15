# Vastu Draw

Room-by-room Vastu drawing app (AstroVastu brand). Not to be confused with the astrovastu.lalkitabhorary.com site. Runs in the browser; drawings and photos stay on the device. The optional phone-and-laptop sync is not yet available in this version; when it is, it encrypts everything on the device before sending.

Live: https://vastu-draw.pages.dev (Cloudflare Pages project `vastu-draw`)
Sync relay: Cloudflare Worker `vastu-draw-sync` (see `sync-relay/`).

How sync will keep your drawing private, once it is available (plain words, as coded in `sync.js`):

- Your pairing code is turned into two secret values on your device, using a deliberately slow calculation (PBKDF2, SHA-256, 250,000 rounds).
- One value is a room name. It is sent to the relay (the Cloudflare server that passes changes between your devices) so the devices can find each other.
- The other value is a lock key (AES-GCM). It stays on your device. Your drawing is locked with it before it is sent.
- So the relay stores only locked data. It never receives the pairing code or the lock key.
- The relay does see: the room name, the ids of your photos (sent in the request path), the size of each locked part, a random device tag on each request, and a live connection for up to 8 devices. It sends other devices a message that says only "changed".
- The relay erases a room 7 days after its last save or delete. Reading a room does not reset that clock.

## Edit plan and About this plan (1.1.0)
- `edit.js`: the "Edit plan" switch on every step: drag walls, doors, windows and items; add and delete; protected while Before is protected. `app.js` calls it only through a few hooks (`editBar`, `editPanel`, `editTap`, `editGrab`, `editDrag`, `editDrop`, `editHandles`, `editCheck`, `showCentreNote`, `wallsLocked`; `editNudge` and `editDelete` are used by `laptop.js`).
- `about.js`: the "About this plan" form (client, house or flat number, property type, date, astrologer) for the report header. One function, `aboutForm()`. Stored in the drawing (`D.info`) on your own device (they are in the .draw file you download, and encrypted first if you ever use sync, as the privacy page says); the date is `D.info.date` (optional; today when empty).
- On a phone the Wall tool draws by tap, tap only (a finger drag pans). A mouse still drags to draw.
- Browser tests: `npm install`, then `npx playwright install chromium` and `npm run test:e2e` (CI does this). The golden-master test compares with values recorded from 1.0.8 in `e2e/fixtures/`.

## Run locally (Windows)
    python -m http.server 8080
Then open http://localhost:8080 in Edge or Chrome.

## Test
    node --test
    python check_version.py

Both run in CI on every push (`.github/workflows/test.yml`).

## Release
Before a deploy run `python check_deploy.py` (and build the upload folder from `python check_deploy.py --list`); after it run `python check_live.py`. They check that the text reader models and engines (`deploy-required.json`) ship.

Follow `VERSIONING.md`: bump VERSION, version.json, the app header and CHANGELOG together; run `python check_version.py`; commit; tag `vX.Y.Z`; deploy only a committed tag; record the deployment and rollback IDs in `DEPLOYS.md`. No deploy without a version bump.

## Licence and third-party code
Third-party files and their licences are listed in `vendor/LICENSES.txt` (ONNX Runtime, pdf.js, PaddleOCR models). The product licence is not yet chosen: owner decision (see `docs/drafts/`).

## Privacy and terms
Published as `privacy.html` and `terms.html` from version 1.0.0. The drafts in `docs/drafts/` are kept as history.

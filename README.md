# Vastu Draw

Room-by-room Vastu drawing app (AstroVastu brand). Runs in the browser; drawings and photos stay on the device unless the owner uses the optional phone-and-laptop sync (encrypted on the device before it is sent).

Live: https://vastu-draw.pages.dev (Cloudflare Pages project `vastu-draw`)
Sync relay: Cloudflare Worker `vastu-draw-sync` (see `sync-relay/`).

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
Drafts only, not yet published: `docs/drafts/PRIVACY-NOTICE.DRAFT.md`, `docs/drafts/TERMS-OF-USE.DRAFT.md`. They need the owner's approval before they appear in the app or on the live site.

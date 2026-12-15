# File path register: Vastu Draw (VDRW), version 1.0.6 on main (live 1.0.5)

**Standard:** governance/UNIVERSAL_SOFTWARE_BLUEPRINT.md sections 3 and 8.
**Where this file lives:** `docs/technical/FILE_PATH_REGISTER.md` in this repo.
**Date of last check:** 12 Dec 2026

**Rules**
- One row per file that holds product logic, a screen, a configuration name, a test, or a document. Vendor and model files are listed once below.
- Paths are relative to the repo root.
- Environment variable names only, never values.
- A file with no component ID is UNKNOWN until mapped.

## Register: product logic, screens, tests, documents

| Path | File type | Purpose (one line) | Component IDs | Screen IDs | Imported by or called from | Tests (IDs) | Status | Last changed |
|---|---|---|---|---|---|---|---|---|
| index.html | html | The app page: header, step bar, board, side panel, toast; loads all scripts | VDRW-C13, C01 | SCR-001 to SCR-011 | browser | e2e/app-smoke.spec.js | IMPLEMENTED - NOT VERIFIED | 1.0.6 (7e0f655) |
| app.js | js | Controller: ten steps, taps, save and boot, toasts, size and length checks | VDRW-C13, C09, C05, C14 | SCR-001 to SCR-010 | index.html | commercial-rules.test.js; e2e/draw-save.spec.js | IMPLEMENTED - NOT VERIFIED | 1.0.5 (17ca8e0) |
| engine.js | js | Drawing geometry: walls, joins, cuts, snapping | VDRW-C09 | SCR-002, SCR-003 | app.js, engine.test.js | engine.test.js; e2e/draw-save.spec.js | IMPLEMENTED - NOT VERIFIED | 0.x |
| reader.js | js | Reading rules for plan input (lengths, sizes, feet and inches) | VDRW-C09, C14 | SCR-001 | import.js, app.js | reader.test.js | IMPLEMENTED - NOT VERIFIED | 0.x |
| import.js | js | Import a PDF, image or DXF plan | VDRW-C14 | SCR-001 | index.html | none (V03 import test not written) | IMPLEMENTED - NOT VERIFIED | 0.x |
| ocr.js | js | Reads text from plan photos in the browser (ONNX models) | VDRW-C09, C14, C08 | SCR-009 | import.js, photos.js | none | IMPLEMENTED - NOT VERIFIED | 0.x |
| floors.js | js | Floors and the normalize step on load (drawing format 2) | VDRW-C05 | SCR-001 | app.js | merge.test.js (indirect) | IMPLEMENTED - NOT VERIFIED | 0.x |
| merge.js | js | Merge two copies of a drawing (sync and conflicts) | VDRW-C05, C15 | SCR-011 | sync.js, app.js | merge.test.js | IMPLEMENTED - NOT VERIFIED | 0.x |
| photos.js | js | Room photos, places, colour palette | VDRW-C08, C14 | SCR-004, SCR-009 | app.js | palette.test.js | VERIFIED COMPLETE (palette) | 0.x |
| pictures.js | js | Photo pictures on screen | VDRW-C14 | SCR-009 | app.js | none | IMPLEMENTED - NOT VERIFIED | 0.x |
| compass.js | js | Compass readings, averages, messages | VDRW-C10, C11 | SCR-006 | app.js | commercial.test.js | IMPLEMENTED - NOT VERIFIED | 0.x |
| compare.js | js | Compare screen (two plans side by side) | VDRW-C13 | SCR-008 | app.js | none | IMPLEMENTED - NOT VERIFIED | 0.x |
| edit.js | js | Edit plan: move, add and delete walls, doors, windows and items on every step; Before protection | VDRW-C13, C09 | SCR-002 to SCR-010 | app.js (hooks), laptop.js | edit.test.js, e2e/edit-plan.spec.js, e2e/touch-wall.spec.js | IMPLEMENTED - NOT VERIFIED (not run on a real phone) | 1.1.0 |
| about.js | js | About this plan form (client, property, date, astrologer) for the report header | VDRW-C13, C07 | SCR-001, SCR-010 | app.js (hooks), index.html | e2e/about-plan.spec.js | IMPLEMENTED - NOT VERIFIED | 1.1.0 |
| views.js | js | Views and headers for the phone and laptop layouts | VDRW-C13 | SCR-001 to SCR-010 | app.js | none | IMPLEMENTED - NOT VERIFIED | 0.x |
| phone.js | js | Phone layout behaviour | VDRW-C13 | SCR-001 to SCR-010 | app.js | none (device tests owner) | IMPLEMENTED - NOT VERIFIED | 0.x |
| laptop.js | js | Laptop layout behaviour | VDRW-C13 | SCR-001 to SCR-010 | app.js | none (device tests owner) | IMPLEMENTED - NOT VERIFIED | 0.x |
| sync.js | js | Sync client: pairing code, keys, encrypt, send and receive | VDRW-C15, C07 | SCR-011 | app.js | commercial.test.js (alphabet and length) | BLOCKED (sync off in 1.0.x) | 1.0.4 (311d800) |
| sync-relay/worker.js | js | Relay Worker: rooms, encrypted parts, change ping, 7-day erase | VDRW-C15, C06, C07 | none | Pages function, binding | none live | BLOCKED (relay not deployed) | 0.12.x |
| sync-relay/pages/functions/r/[[path]].js | js | Pages function forwarding /r/* to the relay | VDRW-C15 | none | Pages | none | BLOCKED (relay not deployed) | 0.12.x |
| sync-relay/wrangler.toml | toml | Relay Worker deploy settings (name, Durable Object binding) | VDRW-C15, C23 | none | wrangler | none | IMPLEMENTED - NOT VERIFIED | 0.12.x |
| sync-relay/pages/wrangler.toml | toml | Pages deploy settings for the function | VDRW-C15, C23 | none | wrangler | none | IMPLEMENTED - NOT VERIFIED | 0.12.x |
| sample.html | html | Sample page (not part of 1.0.x release notes) | VDRW-C13 | SCR-012 | link from header | none | IMPLEMENTED - NOT VERIFIED | 1.0.1 |
| privacy.html | html | Privacy notice | VDRW-C07 | SCR-013 | links | e2e/app-smoke.spec.js (indirect) | IMPLEMENTED - NOT VERIFIED | 1.0.6 |
| terms.html | html | Terms of use | VDRW-C04, C01 | SCR-014 | links | none | IMPLEMENTED - NOT VERIFIED | 1.0.6 |
| 404.html | html | Not-found page | VDRW-C13 | SCR-015 | Pages | none | IMPLEMENTED - NOT VERIFIED | 1.0.1 |
| app.css | css | App styles | VDRW-C13 | all | index.html | none | IMPLEMENTED - NOT VERIFIED | 0.x |
| phone.css | css | Phone styles | VDRW-C13 | all | index.html | none | IMPLEMENTED - NOT VERIFIED | 0.x |
| laptop.css | css | Laptop styles | VDRW-C13 | all | index.html | none | IMPLEMENTED - NOT VERIFIED | 0.x |
| commercial.test.js | js (test) | Compass 0 to 360 rule; sync code alphabet | VDRW-C20, C10, C15 | none | node --test | itself | IMPLEMENTED - NOT VERIFIED (CI run; tests.csv row pending) | 1.0.0 |
| commercial-rules.test.js | js (test) | Length and size limits; join length; copy wording | VDRW-C20, C04, C09 | none | node --test | itself | IMPLEMENTED - NOT VERIFIED (CI run; tests.csv row pending) | 1.0.x |
| engine.test.js | js (test) | Geometry tests | VDRW-C20, C09 | none | node --test | itself | IMPLEMENTED - NOT VERIFIED (CI run; tests.csv row pending) | 0.x |
| reader.test.js | js (test) | Reading rules tests | VDRW-C20, C09 | none | node --test | itself | IMPLEMENTED - NOT VERIFIED (CI run; tests.csv row pending) | 0.x |
| merge.test.js | js (test) | Merge tests | VDRW-C20, C05 | none | node --test | itself | IMPLEMENTED - NOT VERIFIED (CI run; tests.csv row pending) | 0.x |
| palette.test.js | js (test) | Palette names and hex values | VDRW-C20, C08 | none | node --test | itself | IMPLEMENTED - NOT VERIFIED (CI run; tests.csv row pending) | 1.0.x |
| e2e/app-smoke.spec.js | js (test) | Browser: load, version, notices link | VDRW-C20, C13 | SCR-001, SCR-015 | Playwright | itself | IMPLEMENTED - NOT VERIFIED (CI run; tests.csv row pending) | 1.0.6 |
| e2e/draw-save.spec.js | js (test) | Browser: draw a wall, save, reload | VDRW-C20, C09, C05 | SCR-002 | Playwright | itself | IMPLEMENTED - NOT VERIFIED (CI run; tests.csv row pending) | 1.0.6 |
| playwright.config.js | js (config) | Browser test settings and local server | VDRW-C20 | none | Playwright | none | IMPLEMENTED - NOT VERIFIED | 1.0.6 |
| package.json | json | Test-only dependency (Playwright) | VDRW-C20 | none | npm | none | IMPLEMENTED - NOT VERIFIED | 1.0.6 |
| check_version.py | py | Checks VERSION, version.json and header agree | VDRW-C23 | none | CI | test.yml | IMPLEMENTED - NOT VERIFIED (CI run; tests.csv row pending) | 1.0.0 |
| check_live.py | py | Compares live version.json with VERSION, then checks that every file in deploy-required.json is live with the recorded size and not an HTML page (read only, run by hand after a deploy) | VDRW-C23 | none | operator | none | IMPLEMENTED - NOT VERIFIED (checked against live 1.0.8: it fails on the three model files) | 1.1.0 |
| build_upload.py | py | Builds the upload folder dist-upload/ from the committed files and checks that folder (required files and sizes, written-out deny list, allowed top-level names, 25 MiB) | VDRW-C23 | none | operator, CI | deploy.test.js | IMPLEMENTED - NOT VERIFIED (CI cannot see what is really uploaded) | 1.1.0 |
| deploy-required.json | json | Files the app cannot work without, with their sizes | VDRW-C23 | none | build_upload.py, check_live.py, deploy.test.js | deploy.test.js | IMPLEMENTED - NOT VERIFIED | 1.1.0 |
| .github/workflows/test.yml | yaml | CI: node tests, syntax check, version check | VDRW-C20, C23 | none | GitHub | itself | IMPLEMENTED - NOT VERIFIED (CI run; tests.csv row pending) | 1.0.0 |
| .github/workflows/e2e.yml | yaml | CI: browser tests | VDRW-C20 | none | GitHub | itself | IMPLEMENTED - NOT VERIFIED (CI run; tests.csv row pending) | 1.0.6 |
| VERSION | text | Current version number | VDRW-C23 | none | check_version.py | check_version.py | IMPLEMENTED - NOT VERIFIED (CI run; tests.csv row pending) | 1.0.6 |
| version.json | json | Live version and format numbers (drawFormat 2, database 0) | VDRW-C23 | none | live site | check_version.py | IMPLEMENTED - NOT VERIFIED (CI run; tests.csv row pending) | 1.0.6 |
| CHANGELOG.md | md | Release notes | VDRW-C23 | none | none | none | IMPLEMENTED - NOT VERIFIED | 1.0.6 |
| DEPLOYS.md | md | Deploy and rollback ids | VDRW-C23 | none | none | none | IMPLEMENTED - NOT VERIFIED | 1.0.5 |
| VERSIONING.md | md | Version rules | VDRW-C23 | none | none | none | IMPLEMENTED - NOT VERIFIED | 1.0.x |
| README.md | md | What the product is, how to run and test, sync summary | VDRW-C01, C07 | none | none | none | IMPLEMENTED - NOT VERIFIED | 1.0.6 |
| READING-RULES.md | md | Plan-reading rules | VDRW-C04 | none | none | none | IMPLEMENTED - NOT VERIFIED | 0.x |
| TEST-REPORT-0.6.1.md | md | Old test report (history) | VDRW-C20 | none | none | none | IMPLEMENTED - NOT VERIFIED | 0.6.1 |
| LICENSE | text | All rights reserved | VDRW-C01 | none | none | none | VERIFIED COMPLETE (served 200) | 1.0.0 |
| robots.txt | text | Allow search indexing (owner decision) | VDRW-C13 | none | crawlers | none | IMPLEMENTED - NOT VERIFIED | 1.0.1 |
| sitemap.xml | xml | Lists the three public pages | VDRW-C13 | none | crawlers | none | IMPLEMENTED - NOT VERIFIED | 1.0.1 |
| _headers | text | Cache and security headers | VDRW-C13, C23 | none | Pages | none | IMPLEMENTED - NOT VERIFIED | 0.x |
| .assetsignore | text | Files the Pages upload must not publish | VDRW-C23 | none | Pages upload | none | IMPLEMENTED - NOT VERIFIED | 1.0.1 |
| .gitignore, .gitattributes | text | Git settings | VDRW-C23 | none | git | none | IMPLEMENTED - NOT VERIFIED | 0.x |
| docs/drafts/PRIVACY-NOTICE.DRAFT.md | md | Old privacy draft (not published) | VDRW-C07 | none | none | none | IMPLEMENTED - NOT VERIFIED | 0.x |
| docs/drafts/TERMS-OF-USE.DRAFT.md | md | Old terms draft (not published) | VDRW-C04 | none | none | none | IMPLEMENTED - NOT VERIFIED | 0.x |
| project/PROJECT_PLAN.md | md | Project plan (paid draft superseded) | VDRW-C01 | none | none | none | IMPLEMENTED - NOT VERIFIED | 0.x |
| project/make_steps.py | py | Builds project-steps.csv (planning) | VDRW-C01 | none | none | none | IMPLEMENTED - NOT VERIFIED | 0.x |
| project/project-steps.csv | csv | Planning steps (paid tier rows superseded) | VDRW-C01 | none | none | none | IMPLEMENTED - NOT VERIFIED | 0.x |
| models/det.onnx, models/rec.onnx, models/dict.json | model and data | OCR detection, recognition, dictionary (PaddleOCR, Apache-2.0) | VDRW-C08 | SCR-009 | ocr.js | none | IMPLEMENTED - NOT VERIFIED | 1.0.x |
| vendor/*.js, vendor/*.mjs, vendor/*.wasm | vendor | ONNX Runtime and pdf.js (MIT, Apache-2.0) | VDRW-C08 | SCR-009 | import.js, ocr.js | none | IMPLEMENTED - NOT VERIFIED | 1.0.x |
| vendor/LICENSES.txt, vendor/LICENSE-pdfjs.txt | text | Third-party licence list (linked from header in 1.0.6) | VDRW-C01 | SCR-001 | header link | e2e/app-smoke.spec.js | VERIFIED COMPLETE (served 200) | 1.0.6 |

## Configuration names (no values)

| Env variable name | Used by (path) | Purpose | Set where |
|---|---|---|---|
| none in the app | n/a | The app has no runtime settings | n/a |
| UNKNOWN | sync-relay/wrangler.toml | Relay Worker host settings (names only) | Cloudflare dashboard (not read by the builder) |

## Database migration files

| Migration file | Order | Tables or views touched | Rolls back with | Applied on |
|---|---|---|---|---|
| none | n/a | none (the app has no database). Relay storage migration `v1` in sync-relay/wrangler.toml creates the Room class. | n/a | Cloudflare relay (not deployed) |

## Notes

- sync-relay/pages/functions/r/[[path]].js and sync-relay/pages/wrangler.toml are the Pages side of the relay. Which Pages project uses them is UNKNOWN from the builder side.
- project/ files are planning documents, not product code.
- "0.x" means the file is in the repo since before 1.0.0; the exact last commit is not recorded per file (gap, see NEXT_ACTIONS).

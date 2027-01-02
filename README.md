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

## Sign-in (CHG-VDRW-20270102-002)
- `signin.js` is the screen; `functions/` is the server part (Cloudflare Pages Functions: `/api/auth/start`, `/verify`, `/me`, `/health`). Codes are single use, 15 minutes, 5 tries; sending is limited per address, per network (IPv6: per /64) and in total; requests from other websites are refused. The server keeps keyed hashes only.
- `mail-worker/` is the internal Worker `vastu-draw-mail`. It sends the code mail with Cloudflare's `send_email` binding (Pages Functions cannot use that binding themselves), so there is no e-mail key or token. It has no web address; Pages reaches it through the service binding `MAIL`. Every hour it deletes expired codes and try counters older than two days, whether or not anyone is signing in.
- The phone keeps a marker (`vdrw-signed-in`) and an HttpOnly cookie. Only a clear "not signed in" answer from the server shows the screen again; no internet never signs anyone out. A phone that has never signed in needs internet once. The gate is in the page: the app's files stay public and no user data is on the server.
- Settings: `wrangler.toml` (Pages: D1 `DB`, services `MAIL` and `RELAY`) and `mail-worker/wrangler.toml` (sender `MAIL_FROM`, e-mail binding, D1, hourly job). The only secret is `AUTH_SECRET` (random, 32+ characters) on the Production environment of the Pages project. Cloudflare needs: Email Sending set up for the sender's domain, and a plan that may send to any address (Workers Paid).
- Local try, no real e-mail and no database: `node tools/signin-dev.mjs` (the code is printed in the terminal). A plain `python -m http.server` has no server part, so the screen cannot be passed there.
- Tests: `node --test signin.test.js`; `e2e/signin.spec.js`.

### Release steps for a release with sign-in
Run from a clean checkout of the release tag (VERSIONING.md), with wrangler 4, in the repo root.
1. Note the live deployment for rollback: `npx wrangler pages deployment list --project-name vastu-draw --environment production` (first line).
2. `python build_upload.py --for-deploy` must say OK.
3. The mail Worker first: `npx wrangler deploy -c mail-worker/wrangler.toml`. The output must show no workers.dev address.
4. The app: `npx wrangler pages deploy dist-upload --project-name vastu-draw --branch main --commit-message "vX.Y.Z <commit>"`. `--branch main` is required: a tag checkout has no branch, and without it the upload is only a preview.
5. `python check_live.py` must print OK. It shows that the mail settings are in place, not that a code arrives.
6. Real sign-in test, required: on a phone that is not signed in, open https://vastu-draw.pages.dev, ask for a code for a test address the owner has approved, type the code, and see the app open.
7. Roll back if step 5 or 6 fails: in the Cloudflare dashboard (Pages, vastu-draw, Deployments) choose "Rollback" on the deployment noted in step 1. With wrangler only: check out the previous tag, `python build_upload.py --for-deploy`, then the command of step 4 with that version. The mail Worker can stay.

## Phones only (1.2.1)
- Owner rule V1 (UX standard of 23 Dec 2026): Vastu Draw is for phones, operated by finger. At 1000 px wide and more the app is hidden and a short note is shown (`#desktopNote` in `index.html`, the rule at the end of `app.css`); the width is the one the Sumeet Vastu app uses.
- `laptop.css` and `laptop.js` are kept in the repo but are not loaded. The screen is started at the end of `phone.js`. Adding the two lines back to `index.html` would bring the laptop screen back (`views.js` uses it only when `laptop.js` is loaded).
- Rule R5: every tap target is at least 44 x 44 px. Tests: `node --test mobile-only.test.js` and `e2e/mobile-only.spec.js` (measures the width and height of every control and object row on all ten steps, with Edit plan on, and in About this plan, Compare, the report and the Sync box, at 360 and 390 px).

## Astro layer (layer 2, 1.2.0)
- `astro.js`: the owner's Astro Vastu table as data (12 signs over 32 padas, 11.25 degrees each, compass degrees clockwise, N1 at 315). `Astro.lookup(deg)` gives the sign and pada; `Astro.ring(...)` draws the outer ring. Source: owner's own document, not published; the caption says so.
- Step 6 (North, the chakra) has a "12 signs (AstroVastu)" tick box, ticked unless the user unticks it (1.3.0), and a "16 zones" tick box. A sign can also be chosen from a list under it, for keyboard users. It is off by default and saved with the drawing as `D.astro` (absent = off), through `transactNow`. Old drawings open as before.
- The ring sits outside the 16-zone circle and is in compass directions, like the 16 labels. Layer 1 is unchanged.
- Tests: `node --test astro.test.js` (table, boundaries, 400 seeded angles, north rotation); `e2e/astro-layer.spec.js` at 360 x 740 and 1366 x 768.
- Parked (owner decision, not built): the 108-nakshatra-pada ring and the 345 to 15 "Cancer at North" convention.

## Without internet and updates (1.5.0)
- `sw.js` keeps the app files at the first visit; online, the network is always used first. `pwa.js` shows "New version - Reload" and never reloads by itself.
- For each release set `VERSION` in `sw.js` and the `app-version` meta in `index.html` (checked by `check_version.py`). A new app file goes into `SHELL` in `sw.js` and into `ALLOW_TOP_FILES` in `build_upload.py` (checked by `offline.test.js`).

## Tracing a floor step by step (CHG-VDRW-20261231-002)
- `flow.js`: corners, outer wall, open areas, stairs, lift, rooms. It runs on the drawing screen while the floor has `D.flow` (saved per floor) not equal to "done". It only adds walls, names, doors and windows, so calculations are the same; a shape that would change the outer wall's area is refused. Names are never carried from space to space: they are worked out from the record of what was traced (`D.flow.shapes`) and the outer wall (inside: stairs, lift and rooms only; outside: open areas only; where shapes overlap, stairs and lift win, then the smaller shape), so the order of drawing cannot change them (`flow.test.js` tries every order). If the walls are changed outside these screens (Edit plan, step 2 tools) before the floor is finished, the step by step tracing of that floor ends; the drawing stays, and Undo brings the tracing back. A gate is `type:"window", gate:true`.
- Browser tests: `e2e/flow.spec.js` (also saves phone pictures in `screenshots/`).

## Guided screen (1.4.0)
- `guide.js` (loaded last): the ten steps listed on one screen, one sentence on what to do now, Next off with a reason until the step is complete, and the made-up sample drawing (`D.sample`).
- `quality.js`: on-device check of a chosen photo (dark, blurred, strongly tilted). `icons.js`: inline SVG button icons.
- Tests: `node --test guided.test.js quality.test.js`; `e2e/guided.spec.js` at 360 and 480 px.

## Easy start and layers (1.3.0)
- First screen: Take a photo, Upload PDF, Upload image; small links for draw myself, open saved and DXF. Client details are on the Report step.
- A photo can be straightened by four corners (skippable; dots that were not moved cut nothing). Walls found are suggestions: no rooms, areas, zones or report until the user confirms them.
- A centre placed by hand stays through wall edits and is used in "Whole building" too.
- CI keeps phone-size screenshots of the main screens (artifact `phone-screens`, `e2e/screenshots.spec.js`).
- Chakra layers, bottom first: photo (only if "Show photo" is ticked), 16 zones, 12 AstroVastu slices, confirmed walls. The centre is automatic and can be dragged (step 5).

## Edit plan and About this plan (1.1.0)
- `edit.js`: the "Edit plan" switch on every step: drag walls, doors, windows and items; add and delete; protected while Before is protected. `app.js` calls it only through a few hooks (`editBar`, `editPanel`, `editTap`, `editGrab`, `editDrag`, `editDrop`, `editHandles`, `editCheck`, `showCentreNote`, `wallsLocked`; `editNudge` and `editDelete` are used by `laptop.js`, which is not loaded since 1.2.1).
- `about.js`: the "About this plan" form (client, house or flat number, property type, date, astrologer) for the report header. One function, `aboutForm()`. Stored in the drawing (`D.info`) on your own device (they are in the .draw file you download, and encrypted first if you ever use sync, as the privacy page says); the date is `D.info.date` (optional; today when empty).
- On a phone the Wall tool draws by tap, tap only (a finger drag pans). A mouse still drags to draw.
- Browser tests: `npm ci`, then `npx playwright install chromium` and `npm run test:e2e` (CI does this). The golden-master test compares with values recorded from 1.0.8 in `e2e/fixtures/`.

## Run locally (Windows)
    python -m http.server 8080
Then open http://localhost:8080 in Edge or Chrome.

## Test
    node --test
    python check_version.py

Both run in CI on every push (`.github/workflows/test.yml`).

## Release
Before a deploy run `python build_upload.py --for-deploy` and upload `dist-upload/` only; after the deploy run `python check_live.py` by hand. They check that the text reader models and engines (`deploy-required.json`) ship.

Follow `VERSIONING.md`: bump VERSION, version.json, the app header and CHANGELOG together; run `python check_version.py`; commit; tag `vX.Y.Z`; deploy only a committed tag; record the deployment and rollback IDs in `DEPLOYS.md`. No deploy without a version bump.

## Finding walls in a picture

`walls.js` finds wall suggestions and the outer outline in a photo, sketch or printed plan, on the phone itself. A clean page (mostly pure white, such as a CAD print or a scan) keeps the walls of the earlier rules. When the walls close far less than the outline found, the sides of that outline are added. It is written for this app; no outside code, model or data set was added. Ready-made models trained on CubiCasa5k were not used (the data set is for non-commercial use), and no AGPL code is used. The result is a suggestion: the user checks and corrects it. To measure it, see `tools/score.js`; drawings used for scoring are kept outside the repository.

## Licence and third-party code
Third-party files and their licences are listed in `vendor/LICENSES.txt` (ONNX Runtime, pdf.js, PaddleOCR models). The product licence is not yet chosen: owner decision (see `docs/drafts/`).

## Privacy and terms
Published as `privacy.html` and `terms.html` from version 1.0.0. The drafts in `docs/drafts/` are kept as history.

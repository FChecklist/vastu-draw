# Screen register: Vastu Draw (VDRW), version 1.1.0 (PR 52, not yet deployed; live is 1.0.8)

**Standard:** governance/UNIVERSAL_SOFTWARE_BLUEPRINT.md sections 3 and 4.
**Where this file lives:** `docs/technical/SCREEN_REGISTER.md` in this repo.
**Date of last check:** 15 Dec 2026 (rows SCR-001, SCR-010, SCR-016, SCR-017 and the version updated for 1.1.0; other rows as checked 12 Dec 2026)

**Rules**
- One row per screen or page a user can see. Phone and laptop layouts share a row.
- Screens link to components (C-IDs in COMPONENT_REGISTER.md), not copied from them.
- Roles: none (the app has no accounts, so "Who can see it" is everyone).
- UNKNOWN where no check has been done.

The ten drawing steps are in `STEPS` in app.js: Details, Trace walls, Rooms & openings, Place & edit, Centre, Chakra & North, Entrances, Area chart, Photos, Report.

## Register

| Screen ID | Screen name | URL or route | Who can see it | Purpose (one line) | Components used | Inputs (input IDs) | Outputs and actions | Business rule IDs | Test IDs | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| SCR-001 | Details (step 1) | /index.html (step 0) | everyone | Name the plan (client, house or flat number, property type, date, astrologer: the same form as About this plan); import a PDF, image or DXF to start from it; Draw it yourself opens the About form first | C13, C14, C09 | plan file, client name | opens or starts a plan | READING-RULES.md | e2e/app-smoke.spec.js | IMPLEMENTED - NOT VERIFIED (load tested; import not tested) |
| SCR-002 | Trace walls (step 2) | /index.html (go(1)) | everyone | Draw walls by two taps, corner to corner | C13, C09, C05 | two taps on board | wall added, saved | READING-RULES.md | e2e/draw-save.spec.js | IMPLEMENTED - NOT VERIFIED (CI browser test passes; tests.csv row pending) |
| SCR-003 | Rooms and openings (step 3) | /index.html (go(2)) | everyone | Name rooms; add doors and windows | C13, C09 | room name, opening type | room and opening added | READING-RULES.md | none | IMPLEMENTED - NOT VERIFIED |
| SCR-004 | Place and edit (step 4) | /index.html (go(3)) | everyone | Place items and colour them from the palette | C13, C08 | colour choice, item size (0 to 200 feet) | item placed or edited | commercial-rules.test.js (size) | palette.test.js; commercial-rules.test.js | IMPLEMENTED - NOT VERIFIED |
| SCR-005 | Centre (step 5) | /index.html (go(4)) | everyone | Set the centre of the plan | C13, C09 | none | centre set | none | none | IMPLEMENTED - NOT VERIFIED |
| SCR-006 | Chakra and North (step 6) | /index.html (go(5)) | everyone | Take three compass readings each side; find north | C13, C10, C11 | compass readings 0 to 360 | average, facing, messages | READING-RULES.md; compass rules | commercial.test.js | IMPLEMENTED - NOT VERIFIED |
| SCR-007 | Entrances (step 7) | /index.html (go(6)) | everyone | Mark entrances and their direction | C13, C09 | entrance position, direction | entrance marked | READING-RULES.md | none | IMPLEMENTED - NOT VERIFIED |
| SCR-008 | Area chart (step 8) and Compare | /index.html (go(7)); compare view | everyone | See areas per room; compare two plans | C13, C09 | none | area table; compare result | none | none | IMPLEMENTED - NOT VERIFIED |
| SCR-009 | Photos (step 9) | /index.html (go(8)) | everyone | Add photos to each room place; read text from plan photos | C13, C14, C09, C08 | photo file (image) | photo saved to place | none | none | IMPLEMENTED - NOT VERIFIED |
| SCR-010 | Report (step 10) | /index.html (go(9)) | everyone | Print or save the plan report (header shows client, astrologer, date; a warning if the names are empty); Open a drawing asks first and respects a protected Before | C13, C14 | none | report view, print | READING-RULES.md | none | IMPLEMENTED - NOT VERIFIED |
| SCR-011 | Sync panel | /index.html (sync button) | everyone | Pair two devices (not available in 1.0.x) | C13, C15 | pairing code (12 characters) | sync status (shows "not available yet") | DEC-P10-005 | commercial.test.js (alphabet, length) | BLOCKED (sync off) |
| SCR-012 | Sample page | /sample.html | everyone | Shows a sample (not part of 1.0.x release notes) | C13 | none | none | none | none | IMPLEMENTED - NOT VERIFIED |
| SCR-013 | Privacy notice | /privacy (privacy.html) | everyone | What is stored, where, for how long | C07, C13 | none | none | none | e2e/app-smoke.spec.js (indirect) | VERIFIED COMPLETE for the 1.0.3 text on live; 1.1.0 adds the About this plan paragraph (not yet live, owner approval pending) |
| SCR-014 | Terms of use | /terms (terms.html) | everyone | Terms | C04, C13 | none | none | none | none | IMPLEMENTED - NOT VERIFIED |
| SCR-015 | Not-found page | any unknown address (404.html) | everyone | Says the page does not exist | C13 | none | link back | none | none | IMPLEMENTED - NOT VERIFIED |
| SCR-016 | About this plan (button in the top bar on every step, and a sheet) | /index.html (#aboutBtn, #aboutBox) | everyone | Type client name, house or flat number, property type, date, astrologer for the report header; opens after Draw it yourself | C13, C14, C07 | client, house, type, date, astrologer | saved in the drawing on the device; shown in the report header | none | e2e/about-plan.spec.js | IMPLEMENTED - NOT VERIFIED (not run on a real phone) |
| SCR-017 | Edit plan bar and Centre moved note (on every step) | /index.html (#tools, #centreNote) | everyone | Switch editing on, drag, add or delete walls, doors, windows, items; Re-confirm or Undo when the centre moved | C13, C09 | drags, taps | changed drawing; note with distance | Before protection | e2e/edit-plan.spec.js; e2e/touch-wall.spec.js | IMPLEMENTED - NOT VERIFIED (not run on a real phone) |

## Checks on every screen

| Check | Result (PASS, FAIL, UNKNOWN) | Evidence |
|---|---|---|
| Page loads with no console error | PASS (index.html, CI) | e2e/app-smoke.spec.js, CI SUCCESS (PR 24) |
| Required fields show an error message when empty | UNKNOWN | No test. Sync join refuses a code that is not 12 characters (source check, commercial-rules.test.js) |
| Role-limited screen refuses a user without the role | NOT APPLICABLE | No roles |
| Works on mobile width and desktop width | UNKNOWN | Device tests are owner-only (CL-VDRW 059 to 065) |
| Every button or link goes to a real route | PARTIAL | Header links checked in CI for the notices link (PR 24). Other links not checked live |

## Notes

- SCR-001 to SCR-010: the step names come from `STEPS` in app.js; the step number in the URL column is the `go()` argument (0 = step 1).
- SCR-011: the sync notice is shown in app.js; the sync code exists but is not offered in 1.0.x.
- SCR-013: the live privacy page matches the repo file (checked 12 Dec 2026, see audit-reports/2026-12-12/vdrw-live-check.txt in ops-register).
- Device checks for SCR-001 to SCR-010 on phone (360 px) and laptop (1366 x 700) are owner-only (BLOCKERS).

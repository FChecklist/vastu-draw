# Requirement traceability matrix: Vastu Draw (VDRW), version 1.0.6 on main (live 1.0.5)

**Standard:** governance/UNIVERSAL_SOFTWARE_BLUEPRINT.md sections 2 and 3 (component C21).
**Where this file lives:** `docs/quality/REQUIREMENT_TRACEABILITY_MATRIX.md` in this repo.
**Date of last check:** 12 Dec 2026

**Source of requirements:** the 100 points in ops-register `checklists/CL-VDRW.csv` (linked, not copied). This matrix maps the points that have a component, file or test. Other points show `UNKNOWN` here and their status stays in CL-VDRW.csv.

**Rules**
- Chain order: Requirement ID > Component ID > Business Rule ID > Source path > Database object > API or integration > Test case > Verified result.
- A requirement with no test ID cannot show PASS.
- `UNKNOWN` for a missing link. No guessed links.
- Verified result PASS only with a CI run or a recorded check (tests.csv or audit-reports). Commit shown where known.

## Matrix (requirements that map to a component, file or test)

| Requirement ID | Requirement (plain English) | Component ID | Business Rule ID | Source path | Database object | API or integration | Test case ID | Verified result |
|---|---|---|---|---|---|---|---|---|
| CL-VDRW-002 | PROJECTS.json has a VDRW entry | VDRW-C23 | none | ops-register PROJECTS.json | NOT APPLICABLE | NOT APPLICABLE | registry check | PASS (commit d09a051, ops-register) |
| CL-VDRW-003 | Product dossier exists | VDRW-C01 | none | ops-register dossier/vdrw.md | NOT APPLICABLE | NOT APPLICABLE | registry check | PASS (ops-register dossier) |
| CL-VDRW-008 | Pages project is vastu-draw | VDRW-C23 | none | live URL vastu-draw.pages.dev | NOT APPLICABLE | Cloudflare Pages | live check 12 Dec 2026 | PASS (audit-reports/2026-12-12/vdrw-live-check.txt) |
| CL-VDRW-009 | version.json matches VERSION | VDRW-C23 | none | VERSION, version.json | NOT APPLICABLE | none | check_version.py (CI) | PASS (CI on main; live 1.0.5 checked) |
| CL-VDRW-014 | LICENSE file in repo | VDRW-C01 | none | LICENSE | NOT APPLICABLE | none | live GET /LICENSE | PASS (200, 12 Dec 2026) |
| CL-VDRW-016 | Privacy wording approved by owner | VDRW-C07 | DEC-P10-001 | privacy.html | NOT APPLICABLE | none | live check 1.0.3 | PASS (live privacy matches repo; audit PR 15) |
| CL-VDRW-017 | Privacy page live | VDRW-C07, C13 | none | privacy.html | NOT APPLICABLE | none | live GET /privacy | PASS (200) |
| CL-VDRW-019 | Terms wording approved | VDRW-C04 | none | terms.html | NOT APPLICABLE | none | live GET /terms | PASS (200) |
| CL-VDRW-021 | Free or paid decided | VDRW-C01 | owner decision 10 Dec 2026 (free) | VERSIONING.md, terms.html | NOT APPLICABLE | none | audit PR 14 | PASS (free wording on all published pages) |
| CL-VDRW-023 | No "guaranteed" or remedies in copy | VDRW-C04 | READING-RULES.md | all app files | NOT APPLICABLE | none | commercial-rules.test.js | PASS (CI, 4 tests, PR 19) |
| CL-VDRW-027 | No secrets in repo | VDRW-C23 | SECURITY_POLICY (ops-register) | repo tree | NOT APPLICABLE | none | secret pattern scan | PASS (12 Dec 2026 scan, no hits) |
| CL-VDRW-029 | README exists | VDRW-C01 | none | README.md | NOT APPLICABLE | none | file check | PASS |
| CL-VDRW-030 | CI runs node tests on push | VDRW-C20 | none | .github/workflows/test.yml | NOT APPLICABLE | GitHub Actions | CI run | PASS (CI SUCCESS on main) |
| CL-VDRW-033 | Live version check script | VDRW-C23 | none | check_live.py | NOT APPLICABLE | live site | run after deploy | PASS (run 12 Dec 2026, 1.0.5) |
| CL-VDRW-043 | Unit tests run and recorded | VDRW-C20 | none | *.test.js | NOT APPLICABLE | none | node --test (CI) | PASS (CI on main) |
| CL-VDRW-047 | Compass readings outside 0 to 360 not counted | VDRW-C10 | READING-RULES.md | compass.js, engine.js | NOT APPLICABLE | none | commercial.test.js | PASS (CI) |
| CL-VDRW-048 | Length 0.5 to 2000 ft; size above 0 to 200 ft | VDRW-C09, C04 | READING-RULES.md | app.js (length, size) | NOT APPLICABLE | none | commercial-rules.test.js | PASS (CI, PR 19); copy fixed 1.0.5 (PR 21) |
| CL-VDRW-049 | Sync join refuses a code that is not 12 characters | VDRW-C15 | DEC-P10-005 | sync.js (join) | NOT APPLICABLE | none | commercial-rules.test.js (source check) | PASS (CI, PR 19); not run in a browser |
| CL-VDRW-050 | Sync code alphabet excludes 0, O, 1, I | VDRW-C15 | none | sync.js (LETTERS) | NOT APPLICABLE | none | commercial.test.js | PASS (CI) |
| CL-VDRW-052 | Merge keeps both new objects | VDRW-C05 | none | merge.js | NOT APPLICABLE | none | merge.test.js | PASS (CI) |
| CL-VDRW-053 | No remedy wording in report or screens | VDRW-C04 | READING-RULES.md | all app files | NOT APPLICABLE | none | commercial-rules.test.js (scan) | PASS (CI, PR 19; subfolders not scanned) |
| CL-VDRW-046 | Palette names map to hex values | VDRW-C08 | none | photos.js (COLOURS) | NOT APPLICABLE | none | palette.test.js | PASS (CI; PR 8 merged) |
| CL-VDRW-037 | Search indexing decision | VDRW-C13 | owner decision 10 Dec 2026 | robots.txt, sitemap.xml | NOT APPLICABLE | none | live GET robots.txt, sitemap.xml | PASS (200, Allow /) |
| CL-VDRW-041 | Main protected by pull request | VDRW-C23 | accepted limitation (BLOCKERS item 7) | GitHub settings | NOT APPLICABLE | GitHub API | API 403 (private repo) | NOT RUN (accepted limitation) |
| CL-VDRW-055 | Two-session sync check live | VDRW-C15 | DEC-P10-005 | sync.js, sync-relay/worker.js | relay storage | Pages function, Worker | none | NOT RUN (relay not deployed) |
| CL-VDRW-073 | Warning when averages differ by more than 10 degrees | VDRW-C11 | READING-RULES.md | compass.js (compassResult) | NOT APPLICABLE | none | commercial.test.js (not for message text) | NOT RUN (message not tested) |
| CL-VDRW-083 | 7-day erase test with fake clock | VDRW-C07, C15 | privacy.html rule | sync-relay/worker.js (KEEP, alarm) | relay storage | relay | none | NOT RUN (relay not deployed; V07 owner test) |
| CL-VDRW-086 | Encryption key never sent to server | VDRW-C15 | DEC-P10-005 | sync.js (keys, seal) | NOT APPLICABLE | Pages function, Worker | source read (12 Dec 2026) | PARTIAL (code read PASS; live test NOT RUN) |
| CL-VDRW-087 | PBKDF2 setting matches the docs | VDRW-C15 | none | sync.js line 41; README.md | NOT APPLICABLE | none | source read and README text | PASS (PR 14 merged) |
| CL-VDRW-088 | Pairing code alphabet test | VDRW-C15 | none | sync.js (LETTERS) | NOT APPLICABLE | none | commercial.test.js | PASS (CI, PR 2) |
| CL-VDRW-091 | Next version chosen (rule) | VDRW-C23 | VERSIONING.md | VERSIONING.md | NOT APPLICABLE | none | CHANGELOG.md entries 1.0.0 to 1.0.6 | PASS (each release follows the rule; see CHANGELOG.md) |
| CL-VDRW-092 | Version files change in one commit | VDRW-C23 | VERSIONING.md | VERSION, version.json, index.html, CHANGELOG.md | NOT APPLICABLE | none | check_version.py (CI) | PASS (CI) |
| CL-VDRW-095 | Deploy with recorded deployment and rollback ids | VDRW-C23 | VERSIONING.md | DEPLOYS.md | NOT APPLICABLE | Cloudflare Pages | DEPLOYS.md rows | PASS (1.0.0 to 1.0.5 rows) |
| CL-VDRW-096 | Live version equals tag after deploy | VDRW-C23 | VERSIONING.md | live /version.json | NOT APPLICABLE | live site | live check | PASS (1.0.5, 12 Dec 2026) |
| CL-VDRW-097 | Registry rows added with commit | VDRW-C23 | none | ops-register releases.csv, tests.csv | NOT APPLICABLE | none | registry rows | PASS (1.0.0 to 1.0.5 rows) |
| CL-VDRW-026 | Attribution for third-party code visible | VDRW-C01, C08 | licence rules | vendor/LICENSES.txt; index.html header link | NOT APPLICABLE | none | e2e/app-smoke.spec.js (notices link) | PARTIAL (CI notices link test passes on PR 24; live check after 1.0.6 deploy pending) |
| CL-VDRW-054 | Ten-step drawing flow walked live | VDRW-C12 | READING-RULES.md | app.js (STEPS) | NOT APPLICABLE | none | e2e/draw-save.spec.js (steps 1 and 2 only) | NOT RUN (only the first two steps are tested in CI) |
| CL-VDRW-V03 | Start, draw, import a plan (flowchart V03) | VDRW-C13, C14 | READING-RULES.md | app.js, import.js | NOT APPLICABLE | none | e2e/draw-save.spec.js (draw); import not tested | PARTIAL (draw PASS in CI; import NOT RUN) |
| CL-VDRW-V05 | Plan saved in format 2 and reloads | VDRW-C05 | none | app.js (save, boot), floors.js | browser storage | none | e2e/draw-save.spec.js | PASS (CI on PR 25 commit 1d36155; the test file is on main since PR 27 (merged)) |

Rows not listed here (about 60 CL-VDRW points, mostly device tests, owner decisions and relay tests) show `UNKNOWN` in this matrix. Their status is in [CL-VDRW.csv](https://github.com/FChecklist/ops-register/blob/master/checklists/CL-VDRW.csv).

## Coverage summary (counted from the matrix above, 12 Dec 2026)

| Measure | Count | Date |
|---|---|---|
| Requirements in total (CL-VDRW points) | 100 | 12 Dec 2026 |
| Rows in this matrix (37 checklist points and 2 flowchart rows) | 39 | 12 Dec 2026 |
| Rows with a component | 39 | 12 Dec 2026 |
| Rows with a business rule | 21 | 12 Dec 2026 |
| Rows with a test or check | 37 | 12 Dec 2026 |
| Rows with a PASS result | 31 | 12 Dec 2026 |
| Rows with a PARTIAL result | 3 | 12 Dec 2026 |
| Rows with a NOT RUN or FAIL result | 5 | 12 Dec 2026 |

The other 63 checklist points are not in this matrix yet (device tests, owner decisions, relay tests). The checklist itself reports 69 of 100 points YES with evidence.

## Notes

- CL-VDRW-V03 and CL-VDRW-V05 are the flowchart rows (ops-register portfolio/FLOWCHART-GAPS-2026-12-12.csv), not checklist numbers. They are listed here so the flowchart rows trace too.
- CL-VDRW-054: the full ten-step walk is open (see NEXT_ACTIONS).
- CL-VDRW-073: the 10-degree message is in compass.js; its test is missing (see NEXT_ACTIONS).

# Testing history: vastu-draw (P10 Vastu Draw)

Last updated 17 Dec 2026.

## 1. Scope and sources

- **Product.** P10 Vastu Draw, live at vastu-draw.pages.dev, with the sync relay in `sync-relay/`. Repo `FChecklist/vastu-draw`, default branch `main`.
- **Window.** 18 Oct 2026 to 17 Dec 2026. GitHub run dates are UTC dates.
- **Master note.** The cross-product collation is at https://github.com/FChecklist/ops-register/blob/docs/testing-60-days-2026-12-17/portfolio/TESTING-COMMON-2026-12-17.md (section 11 covers this product; the branch is on `FChecklist/ops-register` pull request 286, not merged).
- **Registry rows.** "Row N" means line N of `tests.csv` in the ops-register repo. Registry rows are not repeated here in full; the text is in the master note section 11.
- **CI source.** Per-repo GitHub Actions counts taken on 17 Dec 2026 (`gh run list`). Counts are runs, not test cases.
- **Audit files.** Named in master note section 16 (folder `audit-reports-vd52`). They were not opened for this document; verdicts are as the master note gives them.
- **Commit checks.** The SHAs below were checked against this repo's clone (`origin/main` at 17 Dec 2026) where noted.
- **Repo's own test commands.** Section 7.

## 2. Dated test and check runs

Layer names follow the master note: unit, integration, e2e, browser/UI, API, security, performance, independent audit, live smoke check. "Other check" is a script run that is not a test suite.

| Date | Layer | What | Count or result | Commit | Source |
|---|---|---|---|---|---|
| 2026-12-08 | unit | Reader, engine, merge | 32 of 32 PASS | 2cce009bad6e | registry row 33 |
| 2026-12-08 | browser/UI (live) | Ten steps, laptop and phone | 1 PASS (live). Real phone use: unverified | 2cce009bad6e | registry row 34 |
| 2026-12-08 | browser/UI (live) | Sync between two browser sessions | 26 of 26 PASS | 2cce009bad6e | registry row 35 |
| 2026-12-08 | browser/UI (live) | Compare laptop and phone | 35 of 35 PASS | 2cce009bad6e | registry row 36 |
| 2026-12-10 | unit | Node tests, commercial rules | 34 of 34 PASS (32 + 2 new) | fde640bc8 | registry row 37 |
| 2026-12-12 | live smoke check | Live read-only, version 1.0.2 | 9 checks PASS | b5bfa95 | registry row 47 |
| 2026-12-12 | unit | Palette test (PR 8) | 3 PASS on CI; not run locally | 07c469a | registry row 48 |
| 2026-12-12 | independent audit | PR 14, docs only | 2 read-only audits PASS; CI success | 85f578c | registry row 49 |
| 2026-12-12 | independent audit | Version 1.0.3 | 2 audits PASS (first audit was a false FAIL from truncated output, re-read in full) | 9d158d8 | registry row 54 |
| 2026-12-12 | live smoke check | Version 1.0.3 live | 5 checks PASS | 9d158d8 | registry row 55 |
| 2026-12-12 | other check | `check_version.py` 1.0.3 | OK | 9d158d8 | registry row 56 |
| 2026-12-12 | independent audit | Version 1.0.4 | 2 audits PASS | 311d800 | registry row 59 |
| 2026-12-12 | live smoke check | Version 1.0.4 live | 4 checks PASS | 311d800 | registry row 60 |
| 2026-12-12 | other check | `check_version.py` 1.0.4 | OK | 311d800 | registry row 61 |
| 2026-12-12 | independent audit | Version 1.0.5 | 2 audits PASS | 17ca8e0 | registry row 64 |
| 2026-12-12 | live smoke check | Version 1.0.5 live | 4 checks PASS | 17ca8e0 | registry row 65 |
| 2026-12-12 | other check | `check_version.py` 1.0.5 | OK | 17ca8e0 | registry row 66 |
| 2026-12-12 | live smoke check | Version 1.0.7 probe, read-only GET | 11 of 11 PASS. Relay path 404 recorded, not counted | 4a92930 (deploy id ee4493f1) | registry row 90 |
| 2026-12-13 | e2e (CI) | Ten steps at 1366x700 (PR 48) | 1 PASS on CI | 970aff835cc1 | registry row 95 |
| 2026-12-13 | e2e (CI) | Arrows, R, Ctrl+Z on unlocked plan | 1 PASS on CI | 970aff835cc1 | registry row 96 |
| 2026-12-13 | e2e (CI) | Delete ignored with Sync box open | 1 PASS on CI | 970aff835cc1 | registry row 97 |
| 2026-12-13 | unit (CI) | Relay erases room 7 days after last save | 2 PASS on CI | 970aff835cc1 | registry row 98 |
| 2026-12-13 | live smoke check | Version 1.0.8 live verify | 11 of 11 PASS | 3acfc722aede | registry row 99 |
| 2026-12-17 | unit | Version 1.1.0 node tests (PR 52 head) | 101 of 101 PASS (local run). CI test jobs 49998756786 and 49998762455 success | 2c24b6ed9425 | registry row 112 |
| 2026-12-17 | e2e (CI) | Playwright chromium, version 1.1.0 | 222 PASS per PM report on CI jobs 49998756721 and 49998762381. Local listing shows 207 test cases: count conflict | 2c24b6ed9425 | registry row 113 |
| 2026-12-17 | live smoke check | Version 1.1.0 read-back and `check_live.py` | PASS as reported by PM session. Count not recorded (registry shows 0) | 3b915033e08e | registry row 114 |
| 2026-12-17 | unit (CI) | Test workflow, branch `v1.1.1`, step "Unit tests" | FAIL (owner-named). Cause unverified | a687abf768843a5e5c8077d1c885385b8add3ce1 | run 50055919598; registry row 143 |
| 2026-12-17 | e2e (CI) | e2e workflow, same SHA | PASS | a687abf | run 50055919687 (master note section 15) |
| 2026-12-17 | unit and e2e (CI) | test and e2e workflows on `main` at the same SHA | PASS both | a687abf | runs 50055852314 and 50055852332 (master note section 11) |
| 2026-12-17 | unit and e2e (CI) | test and e2e, branch `feat/astro-layer-1.2.0` | success both | aa611f517fd7 | runs 50103815758 and 50103815770; registry rows 126 and 127 |

Independent audit files for this product (master note section 16, folder `audit-reports-vd52`). Date is as the note gives it; `unverified` means the note did not find a 2026-12 date in the file.

| Audit file | Head SHA | Verdict | Date |
|---|---|---|---|
| auditA-2c45512.md | 2c45512 | FAIL | unverified |
| auditA2-0e384d6d.md | 0e384d6d | NO VERDICT LINE | unverified |
| auditA4-53c104e.md | 53c104e | NO VERDICT LINE | unverified |
| auditA5-1c71522.md | 1c71522 | FAIL | unverified |
| auditA6-87c3dc5.md | 87c3dc5 | FAIL | unverified |
| auditA7-2c24b6e.md | 2c24b6e | PASS | unverified |
| auditA8-d803efc.md | d803efc | PASS | unverified |
| auditB-2c45512.md | 2c45512 | PASS | 2026-12-14 |
| auditB2-0e384d6d.md | 0e384d6d | FAIL | unverified |
| auditB4-53c104e.md | 53c104e | FAIL | 2026-12-17 |
| auditB5-1c71522.md | 1c71522 | PASS | unverified |
| auditB6-87c3dc5.md | 87c3dc5 | PASS | unverified |
| auditB7-2c24b6e.md | 2c24b6e | PASS | unverified |
| auditB8-d803efc.md | d803efc | PASS | unverified |
| auditR6-ec13853.md | ec13853 | FAIL | unverified |
| auditR7-0eee106.md | 0eee106 | FAIL | unverified |
| auditR8-0eee106.md | 0eee106 | FAIL | unverified |
| auditR9-b96f948.md | b96f948 | FAIL | unverified |
| auditR10-b96f948.md | b96f948 | FAIL | unverified |
| auditR11-8f5b09b.md | 8f5b09b | NO VERDICT LINE | unverified |
| auditR12-8f5b09b.md | 8f5b09b | FAIL | unverified |
| auditRELAY-A13-2c784f5.md | 2c784f5 | FAIL (M-1; relay probe 41 of 42 pass) | unverified |
| auditRELAY-A14-cff110c.md | cff110c | FAIL | unverified |
| auditRELAY-A15-ec233a8.md | ec233a8 | PASS | unverified |
| auditRELAY-B13-2c784f5.md | 2c784f5 | FAIL | unverified |
| auditRELAY-B14-cff110c.md | cff110c | FAIL | unverified |
| auditRELAY-B15-ec233a8.md | ec233a8 | PASS | unverified |
| auditVD-A9-25ec5c5.md | 25ec5c5 | FAIL | 2026-12-17 |
| auditVD-A10-aa611f5.md | aa611f5 | NO VERDICT LINE | 2026-12-17 |
| auditVD-B9-25ec5c5.md | 25ec5c5 | FAIL | unverified |
| auditVD-B10-aa611f5.md | aa611f5 | NO VERDICT LINE | unverified |

Totals from the table above: 31 files, 9 PASS, 17 FAIL, 5 NO VERDICT LINE. The audit files themselves were not opened.

## 3. CI run counts per workflow in window

Source: `gh run list` snapshot of 17 Dec 2026 (repo data file). All 674 runs fetched are in the window.

| Workflow | In window | Success | Failure | Cancelled or skipped | Oldest to newest (UTC) |
|---|---|---|---|---|---|
| test | 400 | 395 | 5 | 0 | 2026-12-10 to 2026-12-17 |
| e2e | 274 | 228 | 46 | 0 | 2026-12-12 to 2026-12-17 |

## 4. Latest run per workflow

| Workflow | Date and time (UTC) | SHA | Branch | Result | Run |
|---|---|---|---|---|---|
| test | 2026-12-17 16:40 | aa611f517fd705865ad3d8d2f02d75f5c7a50c38 | feat/astro-layer-1.2.0 | success | https://github.com/FChecklist/vastu-draw/actions/runs/50103815758 |
| e2e | 2026-12-17 16:40 | aa611f517fd705865ad3d8d2f02d75f5c7a50c38 | feat/astro-layer-1.2.0 | success | https://github.com/FChecklist/vastu-draw/actions/runs/50103815770 |

The snapshot lists only the newest run on any branch. Latest run on `main` in the master note: `test` run 50055852314 and `e2e` run 50055852332, both at a687abf (17 Dec 2026, passed).

## 5. Known failures and flaky results

- **Owner-named, open.** `test` run 50055919598 (branch `v1.1.1`, SHA a687abf768843a5e5c8077d1c885385b8add3ce1, 17 Dec 2026 12:45 UTC) failed at step "Unit tests". The same SHA passed on `main` and the `e2e` workflow passed. Cause: unverified (the job log was not read).
- **Red runs not itemised.** `test`: 5 of 400 in window failed. `e2e`: 46 of 274 failed. The master note does not list these runs by SHA or date, so they are unverified.
- **Relay probe.** 41 of 42 probe checks pass; the one failure is M-1 in audit RELAY-A13 (master note section 11).
- **Count conflict.** Version 1.1.0 Playwright count: 222 (PM report) against 207 test cases in the local listing (registry row 113).
- **Known intermittent test (repo file).** `.github/workflows/e2e.yml` repeats two tests because they failed once in CI and could not be reproduced locally: `e2e/photo-place.spec.js` (5 repeats) and the start-up photo read in `e2e/edit-plan.spec.js` (10 repeats). The note does not record a run id for that earlier failure: unverified.
- **Flaky, registry.** None recorded for this product in the registry.

## 6. Registry items without a test count

- Row 114 (version 1.1.0 live read-back) has no test count; it is recorded as PASS on the PM session's report.
- The 1.2.0 Astro layer has no registry row; its test counts are unverified (master note section 11).

## 7. How to run each suite

Commands are listed from the repo's `package.json`, `README.md` and workflow files. They were not run for this document.

| Suite | Command | Where it is defined |
|---|---|---|
| Unit | `node --test` | `.github/workflows/test.yml`, README "Test" |
| JavaScript syntax | `for f in *.js sync-relay/*.js; do node --check "$f"; done` | `.github/workflows/test.yml` |
| CHANGELOG and deploy record check | inline Python script in `test.yml` step "Every released version has a CHANGELOG entry" | `.github/workflows/test.yml` |
| Build upload | `python build_upload.py` | `.github/workflows/test.yml` |
| Version check | `python check_version.py` | README "Test", `test.yml` |
| Browser e2e | `npm ci`, `npx playwright install chromium`, `npm run test:e2e` | README "Test", `.github/workflows/e2e.yml` |
| Repeat photo test | `npx playwright test e2e/photo-place.spec.js --repeat-each=5` | `.github/workflows/e2e.yml` |
| Repeat start-up photo read | `npx playwright test e2e/edit-plan.spec.js -g "failed read of the stored photos at start-up, opening" --repeat-each=10` | `.github/workflows/e2e.yml` |
| Manual local view (not a test) | `python -m http.server 8080`, then open http://localhost:8080 | README "Run locally (Windows)" |

`package.json` defines one script: `"test:e2e": "playwright test"`.

## 8. Gaps and owner test steps still open

- **Real devices (T2, open).** Vastu Draw on a 360 px phone and a 1366x768 laptop, compass at the main door (master note section 19). The phone use in rows 34 to 36 is unverified.
- **Two-device sync and 7-day deletion (T3, open).** Needs the relay deployed. Row 99 records `/r/` 404 "relay not deployed" at version 1.0.8.
- **Domain expert review (D7, open).** Vastu domain review (master note section 11).
- **Security.** No SAST, DAST or pen-test record for this product in the registry (master note section 20).
- **Performance and load.** No budget or p95 measurement for this product (master note section 20).
- **Version 1.2.0.** No registry row; test counts unverified.
- **Version 1.1.1.** The owner-named `test` failure above is unresolved. Its cause is unknown.

## 9. Source problems and unverified values

- Row 114 has count `0`, which is not a test count. Read as "PASS, count not recorded".
- Row 113: 222 (PM report) against 207 (local listing). Unresolved.
- Master note section 11 gives the title "feat(VDRW): 1.2.0 Astro layer (layer 2), off by default" for commit aa611f517fd7. In this repo that title is on 25ec5c5. aa611f5 is a merge commit ("Merge origin/main (relay v2, #55) into the 1.2.0 branch").
- Master note section 16 says most of the 31 audit files for this product have no verdict line. The table in section 16 shows 5 of 31 with no verdict line. This document uses the table.
- Version 1.1.0 commit 2c24b6e is not an ancestor of `origin/main`; its merge into main is 3b915033e08e ("VDRW 1.1.0 ... (#52)"), which is an ancestor of `origin/main`.
- Commit a687abf is an ancestor of `origin/main`, and the `VERSION` file on `main` reads `1.1.1`. The commit title says "not a release; needs two audits". `check_version.py` run on 17 Dec 2026 in this clone printed `OK 1.1.1`. Owner to confirm the intended version.
- `origin/main` head at clone time was 6a29fc64 (17 Dec 2026, 21:17 IST, PR 55). No CI run for that SHA appears in the snapshot: unverified.
- Rows 33 to 37 and 47 to 66 cite audit files under `audit-reports/`; those files were not opened.

## 10. Master note

https://github.com/FChecklist/ops-register/blob/docs/testing-60-days-2026-12-17/portfolio/TESTING-COMMON-2026-12-17.md

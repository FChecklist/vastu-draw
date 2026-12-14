# Component wiring map: Vastu Draw (VDRW), version 1.0.6 on main (live 1.0.5)

**Standard:** governance/UNIVERSAL_SOFTWARE_BLUEPRINT.md section 3 (component IDs in [COMPONENT_REGISTER.md](COMPONENT_REGISTER.md)).
**Where this file lives:** `docs/technical/COMPONENT_WIRING_MAP.md` in this repo.
**Date of last check:** 12 Dec 2026

**What this map answers:** for one user action, which parts run, in which order, and where the chain breaks.

## Flow 1: draw a wall and save locally (live, tested in CI)

```
Frontend (step 2 "Trace walls", SCR-002)           index.html, app.js
  > Input (two taps on #board)                     app.js tap()
  > Business rules (wall rules)                    engine.js (E.addWall)
  > Processing (wall geometry, joins, cuts)        engine.js (C09)
  > State (plan object P())                        app.js commit()
  > Save (browser storage, key vastudraw.app)      app.js save()
  > Output (wall shown on board)                   app.js draw()
```

| Flow ID | User action | Step | Component ID | File path | Function or endpoint | Rule ID | DB object | Read or write | Test ID | Result |
|---|---|---|---|---|---|---|---|---|---|---|
| FLOW-01 | Draw a wall | Frontend | VDRW-C13 | index.html, app.js | tap(), go(1) | none | none | n/a | e2e/draw-save.spec.js | OK (CI) |
| FLOW-01 | Draw a wall | Input | VDRW-C14 | app.js | board click | none | none | n/a | e2e/draw-save.spec.js | OK (CI) |
| FLOW-01 | Draw a wall | Processing logic | VDRW-C09 | engine.js | E.addWall, E.snap | READING-RULES.md | none | n/a | engine.test.js; e2e/draw-save.spec.js | OK (CI) |
| FLOW-01 | Draw a wall | Save | VDRW-C05 | app.js | save(), commit() | none | browser storage key vastudraw.app | write | e2e/draw-save.spec.js | OK (CI) |
| FLOW-01 | Draw a wall | Output | VDRW-C13 | app.js | draw() | none | none | n/a | e2e/draw-save.spec.js | OK (CI) |

## Flow 1b: edit the plan with Edit plan on, and fill About this plan (1.1.0, tested in CI)

| Flow ID | User action | Step | Component ID | File path | Function or endpoint | Rule ID | DB object | Read or write | Test ID | Result |
|---|---|---|---|---|---|---|---|---|---|---|
| FLOW-01b | Drag a wall, door, window or item | Frontend | VDRW-C13 | index.html, app.js, edit.js | pointer handlers, editGrab(), editDrag(), editDrop() | Before protection (locked()) | none | n/a | e2e/edit-plan.spec.js; e2e/touch-wall.spec.js | OK (CI) |
| FLOW-01b | Drag a wall, door, window or item | Processing logic | VDRW-C09 | engine.js | E.moveWall, E.slideOpening, E.mergeNode, E.centreMoved | none | none | n/a | edit.test.js | OK (CI) |
| FLOW-01b | Drag a wall, door, window or item | Save | VDRW-C05 | app.js | commit(), planChanged(), save() | none | browser storage key vastudraw.app | write | e2e/edit-plan.spec.js | OK (CI) |
| FLOW-01b | Centre moved note | Output | VDRW-C13 | edit.js, index.html | showCentreNote(), #centreNote | none | none | n/a | e2e/edit-plan.spec.js | OK (CI) |
| FLOW-01c | About this plan | Frontend | VDRW-C13 | index.html, about.js | openAbout(), aboutForm(), #aboutBtn, #aboutBox | none | browser storage key vastudraw.app (D.info) | write | e2e/about-plan.spec.js | OK (CI) |
| FLOW-01c | About this plan | Output | VDRW-C13 | app.js, about.js | report(), aboutDateText() | none | none | n/a | e2e/about-plan.spec.js; e2e/golden-master.spec.js | OK (CI) |

## Flow 2: reload and restore (live, tested in CI)

```
Page load (index.html)
  > app.js boot: read vastudraw.app from browser storage
  > if format is 2: normalize (floors.js) and open
  > else: start a new plan
  > go(0) shows step 1 "Details"
```

| Flow ID | User action | Step | Component ID | File path | Function or endpoint | Rule ID | DB object | Read or write | Test ID | Result |
|---|---|---|---|---|---|---|---|---|---|---|
| FLOW-02 | Reload the page | Read | VDRW-C05 | app.js (boot), floors.js (normalize) | JSON.parse(localStorage) | none | browser storage | read | e2e/draw-save.spec.js (reload step) | OK (CI) |

## Flow 3: sync a plan to another device (coded, NOT available in 1.0.x)

```
Frontend (sync panel, SCR-011)                     app.js, sync.js
  > Input (pairing code, 12 characters)            sync.js join()
  > Keys (on device): PBKDF2 SHA-256 250000        sync.js keys()
       room name (16 bytes)  -> sent to relay
       AES-GCM key (32 bytes) -> stays on device
  > Encrypt (AES-GCM, on device)                   sync.js seal()
  > API (HTTP PUT/GET /r/<room>, WebSocket)        sync.js call(), connect()
  > Pages Function /r/*                            sync-relay/pages/functions/r/[[path]].js
  > Relay Worker (Durable Object per room)         sync-relay/worker.js (Room)
  > Storage (encrypted parts, 1 MB each)           sync-relay/worker.js
  > Change ping to other devices (content-free)   worker.js tell()
  > Merge on the other device                      merge.js, app.js
```

| Flow ID | User action | Step | Component ID | File path | Function or endpoint | Rule ID | DB object | Read or write | Test ID | Result |
|---|---|---|---|---|---|---|---|---|---|---|
| FLOW-03 | Sync to another device | Input | VDRW-C15 | sync.js | join(), connect() | DEC-P10-005 | none | n/a | commercial.test.js (alphabet, length) | BLOCKED (sync off in 1.0.x) |
| FLOW-03 | Sync to another device | Encrypt | VDRW-C15 | sync.js | seal() | none | none | n/a | none (live test pending) | UNKNOWN (not run live) |
| FLOW-03 | Sync to another device | API | VDRW-C15 | sync-relay/pages/functions/r/[[path]].js; sync.js | PUT /drawing, GET /r/<room> | DEC-P10-005 | relay storage | write | none | BLOCKED |
| FLOW-03 | Sync to another device | Relay storage | VDRW-C06 | sync-relay/worker.js | Room, index, parts | DEC-P10-005 | relay storage (not an app database) | write | none | BLOCKED |
| FLOW-03 | Sync to another device | Erase | VDRW-C07 | sync-relay/worker.js | setAlarm, alarm() (7 days after last save or delete) | privacy.html | relay storage | delete | none (V07 owner test) | UNKNOWN (code only) |

## Flow 4: check the compass (live, tested in node)

```
Frontend (SCR-006 "Chakra & North")
  > Input (3 readings per side, 0 to 360)     app.js, compass.js
  > Rule (readings outside 0 to 360 not counted) compass.js compassResult()
  > Processing (average, gap)                 compass.js, engine.js
  > Output (message: good, read again, or stop) compass.js
```

| Flow ID | User action | Step | Component ID | File path | Function or endpoint | Rule ID | DB object | Read or write | Test ID | Result |
|---|---|---|---|---|---|---|---|---|---|---|
| FLOW-04 | Enter compass readings | Rule | VDRW-C10 | compass.js | compassResult() | READING-RULES.md | none | n/a | commercial.test.js | OK (node tests, CI) |
| FLOW-04 | Enter compass readings | Output | VDRW-C11 | compass.js | gap messages (5 and 10 degrees) | none | none | n/a | none (scenario not documented) | UNKNOWN |

## Gaps in this map (to NEXT_ACTIONS)

- FLOW-03 is not tested live (sync off; relay not deployed).
- Whether the Pages project binds the relay Worker is UNKNOWN (no read access from the builder).
- FLOW-01 covers one wall. Import (PDF, image, DXF) has no flow yet (flowchart V03 import test is the next step).
- FLOW-04 output messages have no test in the registry.

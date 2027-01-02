# Version notes

## 1.8.4 - 2027-01-02

Patch: canonical address, social card and structured data tags on the app page (pull request 92, gap G18). Change CHG-VDRW-20270102-006. No drawing step, screen, calculation rule, sync, sign-in or legal wording changed (only the version stamp on the privacy and terms pages). Merge after 1.8.3. Not deployed.

## 1.8.3 - 2027-01-02

Patch: minor audit findings (pull request 88). Change CHG-VDRW-20270102-005. Not deployed.

No drawing step, screen, calculation rule or wording changed.

- VDR-02 (sync is still off): the sync code now sends the ticket, treats a new room as empty, and deletes photos against the latest revision, as relay 2.1.0 expects.
- VDR-11: a Content-Security-Policy is set in `_headers`; camera and location are switched off for the page.
- VDR-12: a very large or negative "true north correction" is brought back to one turn.
- VDR-13: a typed room name is shown as text in the Before/After change table.
- P2-VDR-01: reading a DXF file stops after a fixed amount of work.

## 1.8.2 - 2027-01-02

Patch: report and unused controls. Change CHG-VDRW-20270102-004. No drawing step, calculation rule, sync, sign-in or legal wording changed (only the version stamp on the privacy and terms pages). 1.8.1 is left free for pull request 92.

- VD-08 (part): the report leaves out the Entrances, Rooms and Items headings when there is nothing under them, and prints a ceiling height only when one was chosen (or differs from the starting 10 ft).
- VD-17: the Sync button is hidden while sync is not available; the sample page no longer says there is no sample.

## 1.8.0 - 2027-01-02

Minor: sign-in by a one-time e-mail code. Change CHG-VDRW-20270102-003. No change to any drawing step, drawing screen, calculation or sync. Not to be released before the server settings in README.md ("Sign-in") are in place (the owner approved the privacy wording on 2 Jan 2027).

- Every user signs in once on a phone with an e-mail address and a 6-digit code. The phone then stays signed in and the app opens without internet as before.
- Drawings and photos stay on the phone and are not uploaded.
- The code mail is sent by a small internal Worker (`mail-worker/`) with Cloudflare's e-mail binding; no e-mail key or token. Old sign-in values are deleted every hour.
- IPv6 users are limited per /64 network; requests from other websites are refused.

## 1.7.0 - 2027-01-02

Minor: saved clients, resize by finger, Back and reload. Change CHG-VDRW-20270102-002. No calculation rule, sync, sign-in or legal wording changed (only the version stamp on the privacy and terms pages).

- VD-02: "My clients" (under the first step and the Report step) keeps jobs on this phone: save, open, copy, delete (asks first). "Start again" says so and keeps the job there first.
- VD-03: a selected item is resized by a square corner and turned by the round dot; its size is written under it; Undo works.
- VD-04: the phone Back button goes one step or closes the open sheet; a reload keeps the step and opens the file being read again (answers inside the reader are not kept). While a floor is traced, Back goes one tracing screen and a reload keeps it.

## 1.6.1 - 2027-01-02

Patch: adds llms.txt for AI and search readers (PR 90). Change CHG-VDRW-20270102-001. No drawing step, screen, calculation rule or legal wording changed (only the version stamp on the privacy and terms pages).

## 1.6.0 - 2026-12-31

Minor: one floor traced step by step. Change CHG-VDRW-20261231-002 (PR 86). No calculation rule, sync, sign-in or legal wording changed (only the version stamp on the privacy and terms pages).

- Tracing one floor step by step (approved by the owner on 31 Dec 2026). Step 1 asks which floor. After a picture or PDF, or "Draw it myself": mark the corners of the outer wall, trace that wall with a finger (doors, windows, gates; main door; a tick to confirm), open areas without a ceiling, stairs, lift, then rooms one at a time; then the items, centre, North and results steps as before. Every step shows a "Do now" and a "Don't do" line. "Park" is saved as "Open area" (not counted in the centre, as before). A gate is a window marked as a gate, so it is not an entrance. After the rooms the step numbers count on from 10. What is inside the traced outer wall is house; what is outside it is named as open and is never counted as house, whatever order the shapes are drawn in; stairs, lift and room names stay; room names read from the plan are offered as each room is traced; a wrong door, window or gate can be deleted. Changing the walls with Edit plan before a floor is finished ends the step by step tracing of that floor (Undo brings it back). A main door that opens onto a space left out of the count (a verandah, a garden) is now accepted by the compass at step 6; a door that was accepted before gives the same North. No calculation rule changed. CAD (DXF) files and older drawings open as before.

## 1.5.2 - 2026-12-31

Patch: how North is known. Change CHG-VDRW-20261231-001 (PR 83). No change to sync, sign-in or legal wording (only the version stamp on the privacy and terms pages).

- VD-01: step 6 first asks "How do you know North?" (compass, arrow on the plan, or set by hand); nothing is chosen for you. "Confirm North" stays off until it is answered (for the compass: main door marked and readings on both sides). The report says where North came from, or that it is not confirmed. A drawing confirmed earlier stays confirmed.

## 1.5.1 - 2026-12-30

Patch: new look at the top left. Change CHG-VDRW-20261230-001. Deployed to production (deploy record: pull request 82). No change to drawing, calculations, reading, sync, sign-in or legal wording (only the version stamp on the privacy and terms pages).

- The top left shows the new step mark, "Vastu Draw" and, on wider screens, "Step by Step. Do Your Own Astro Vastu."
- The browser tab and app icons show the red steps.

## 1.5.0 - 2026-12-28

Minor: works without internet, and saved work is better protected. Change CHG-VDRW-20261228-001. Deployed to production; it was the live version on 30 Dec 2026. No change to drawing, calculations, reading of walls or text, sync or sign-in.

- After the first visit the app opens without internet. The large reading engines (about 27 MB) are fetched quietly after that first visit, unless the phone is set to save data.
- The app can be added to the home screen (name and icons).
- Online, the newest files are always used. When a newer version is ready, "New version - Reload" is shown; the page is never reloaded by itself.
- After work is first saved, the app asks the browser not to clear it (a request only; the browser may refuse).

## 1.4.0 - 2026-12-26

Minor: guided phone screen. Change CHG-VDRW-20261226-001. Not deployed. No change to calculations, reading of walls or text, sync or sign-in.

- All ten steps are listed at the top; the current one is highlighted, finished ones are ticked and can be tapped. One sentence says what to do now.
- Next stays off, with the reason, until the step is complete.
- Step 1 has three big options (photo, PDF, image) with new wording, a chosen file is shown with "Use this" and "Choose another", and a wrong or very large (over 40 MB) file is refused in plain words.
- A photo that looks very dark, blurred or strongly tilted gets "Photo not clear, retake", with "Retake" and "Use it anyway". The check runs on the phone only.
- "Try with a sample drawing": a made-up practice plan, labelled SAMPLE, with one button back to your own drawing.
- The drawing, the button row and the panel are separate rows: nothing lies over anything, also with the bigger panel. Confirm buttons are first in the panel. The SAMPLE mark goes once walls or a floor are added; leaving the sample names what is removed and keeps typed details.
- "Start again" (asks first), new colours, drawn icons, system font, larger buttons. The mark in the headers was removed (owner request).

## Unreleased

- Reference data only: muhurta classes of the 27 nakshatras in `docs/muhurta-nakshatra-classes.json`, rewritten from a post by @astrobrajesh (link in the file; unverified), with `muhurta.test.js`. The app does not read or show it; nothing that ships changed, so no version number change. Change CHG-VDRW-20261226-MUH.

- Tests only: `sync.test.js` checks that a mistyped sync code leaves photos alone and that only encrypted bytes are prepared for the relay (CL-VDRW-044, CL-VDRW-051). No app change.

## 1.3.3 - 2026-12-25

Patch: safe-area spacing for phones that draw the page behind their own bars. Change CHG-VDRW-20261225-002. Not deployed.

- The page had no safe-area handling. It now sets `viewport-fit=cover` and keeps the page, the bottom bar, messages and the full-screen boxes clear of the areas a phone reports as covered, on all four sides.
- A covered bottom bar was not observed on a real phone for this app. Tested only in Chromium with stand-in inset values.

## 1.3.2 - 2026-12-25

Patch: better wall and outline finding in pictures of plans (PR 67). Change CHG-VDRW-20261225-001.

- Walls in pictures: a new finder (walls.js) for sketches, graph-paper photos and overlaid plans. It levels a tilted picture, drops coloured marks, faint grid and boards or stair stripes, and keeps the main connected group of lines. Clean pages keep the earlier walls, less any sheet frame; an outline the walls do not close is added as walls. CAD (DXF) files are read as before.

- Relay Worker `vastu-draw-sync` (sync-relay/, not deployed; sync stays off in this app): tickets, the 7-day erase, the hourly sweep, the CORS rule for the app origin. This relay work is recorded here only; it is not an app release entry.

## 1.3.1 - 2026-12-24

Patch: phone audit of 1.3.0. Change CHG-VDRW-20261224-002. Released to production 2026-12-25 (deploy 820a8f49-2efb-48fa-9dcc-009870adad62, rollback 9e824628-0a3c-4bd8-a33a-0c4f675a46af, 1.2.0); it also carries 1.2.1 and 1.3.0. No calculation change.

- Walls: finding is unchanged from 1.3.0; when none are found the app says so and asks the user to trace them. Better finding is a separate task.
- More drawing room: a two-row top bar and a lower panel. The on-screen chakra leaves out the small gate codes; room names and door and object labels stay, upright.
- Wall, Move and Delete are on the screen without sliding.
- Size boxes open the number keyboard (type feet, like 15.5), and are filled in the same way.
- Two places left in one space show both names. A room name is moved, not hidden, when it meets "Centre".

## 1.3.0 - 2026-12-24

Minor: an easier start and clearer layers. Change CHG-VDRW-20261224-001. Put on a preview site only (https://preview-v1-3-0.vastu-draw.pages.dev); not in production. Calculations are not changed and drawings saved by older versions open.

- First screen: three large buttons (Take a photo, Upload PDF, Upload image); Draw it myself, Open saved drawing and DXF file are small links. Client details are asked at the Report step.
- Photos can be straightened by moving four dots; this can be skipped.
- Walls found by the software are shown as dashed orange suggestions until the user confirms them.
- Chakra step: the 16-zone watermark, the 12 unequal AstroVastu slices and the confirmed walls, each chakra with a tick box, both on by default. The photo shows there only when "Show photo" is ticked.
- The centre is automatic and can be dragged. A hand-placed centre stays through wall edits and counts in "Whole building".
- Until the suggested walls are confirmed there are no rooms, areas, zones or report.
- Door and window sizes and the ceiling height are chosen from lists.
- Sync relay notes (audit AUD-VDR-01): the README names the current app and a later release for the ticket field.

## 1.2.1 - 2026-12-23

Patch: phones only, and finger-size tap targets (owner UX standard of 23 Dec 2026, rules V1 and R5; owner decision A of 23 Dec 2026 on review item OD-13). Change CHG-VDRW-20261223-001. Not deployed. No change to the drawing, the drawing format, the storage or the relay; the phone steps are the same. Widths from 761 to 999 px (a tablet held upright, a narrow laptop window) used to get the laptop screen and now get the phone screen; a tablet on its side (1000 px and more) shows the note. The keyboard keys of the laptop screen (arrows, R, Delete, Ctrl+Z, Ctrl+Y) are gone with it; Undo and Redo stay as buttons.

- V1 (phones only): at 1000 px wide and more (the width the Sumeet Vastu app uses) the app is hidden and a short note says Vastu Draw is made for phones, with the 139 mark and the Privacy and Terms links. Below 1000 px the phone screen is used: widths from 761 to 999 px (a tablet held upright, a narrow laptop window) used to get the laptop screen and now get the phone screen. The rule is for the app page only (`<body class="app">` in `index.html`): the privacy, terms, 404 and sample pages also load `app.css` and show as before at every width. Printing a report is not changed (the rule is for the screen only).
- V1: `index.html` no longer loads `laptop.css` and `laptop.js`. Both files stay in the repo. The two lines that started the screen (at the end of `laptop.js`) are now at the end of `phone.js`, at the same point in the page; `views.js` uses the phone screen when there is no laptop screen. When a wide window is made narrow, the drawing is fitted afresh.
- V2 (R5, tap targets at least 44 px): the base size of buttons, dropdowns and fields went from 38 px to 44 px; Sync and About this plan from 30 px to 44 px; the panel handle from 30 px to 44 px; the step selector from 42 px to 44 px; the North slider from 38 px to 44 px; the Privacy and Terms links in the top bar from about 17 px to 44 px; a tick box label from about 20 px to 44 px. At 360 px the top bar wraps as before and is about 30 px taller.
- V4 (pinch zoom, `user-scalable=no`): not changed. Rule R5 asks for finger-size targets, no hover-only actions and 360 px width; it says nothing about page zoom. The drawing has its own two-finger zoom. Left for an owner decision.
- Tests: `mobile-only.test.js` (no browser) and `e2e/mobile-only.spec.js` (the note at 1000 and 1366 px, the app at 360 and 999 px, a wide window made narrow, and every tap target measured on all ten steps and in About this plan at 360 and 390 px). Browser tests that ran at the laptop size 1366 x 700, or at the Playwright default 1280 x 720, now run at the phone size 390 x 844 (`playwright.config.js` sets it as the default); the Astro layer run at 1366 x 768 now runs at 999 x 700, the widest phone screen; ten-steps looks for the step selector instead of the laptop step list. The seven tests of laptop-only keys (`compare-keys`, `locked-keys`, three in `edit-plan`) are skipped with the reason written next to them (laptop.js is not loaded), not deleted; the tap part of one of them is kept as a new phone test ("a corner can be selected by a tap in Edit plan").
- Audit round (PR 61 audit, findings M1 and M2 and the minor notes):
  - M1: two rules in `laptop.css` were not for the laptop only, and were lost on the phone screen: the step 4 search box (6 px above and below; it was already full width inside the panel) and the pointer on an object row. Both are now in `app.css`.
  - M2: tap targets are now 44 px wide as well as high. The undo, redo, zoom and Fit buttons were 30 to 35 px wide and are 44 px; to fit them at 360 px the five now touch each other, with no gap between them (each keeps its own border), the bottom bar has 2 px gaps and less side padding, and it wraps rather than running off a screen whose font is much wider (checked one line at 360 px in CI's Linux fonts too). The Terms link in the top bar is 44 px wide. An object row of the step 4 list is 44 px high (was about 41 px). The measuring test now checks width and height, counts the object rows, and also opens Edit plan (with a wall, a door and an object selected), Compare, the report sheet and the Sync box; a new test checks the bottom bar stays on one line at 360 px.
  - Edit plan: a selected corner now says "Drag it to move it." (it said to use the arrow keys on a laptop, which no longer exist).
  - The three skipped tests in `edit-plan.spec.js` carry the skip reason in their titles, so it shows in the test report.
- Second audit round (MJ1): the phones-only hide rule first applied to every page that loads `app.css`, so at 1000 px and more the privacy, terms, 404 and sample pages showed nothing. It now applies to the app page only; a browser test opens those four pages at 1366, 1000 and 360 px and checks their header, 139 mark and text. `laptop.css` and `laptop.js` are still in the repo, so `build_upload.py` still lists them (they are uploaded but not loaded).
- Removed with the laptop screen: the keyboard keys (arrows and Shift+arrows to move, R to turn, Delete and Backspace to remove, Ctrl+Z and Ctrl+Y to undo and redo). Undo and Redo stay as on-screen buttons.
- Privacy and terms pages: the version stamp only (no wording change); they look as before at every width. The "phone and laptop" sync wording in `sync.js` and `privacy.html` is not changed (privacy text is legal text; sync is off): left for an owner decision.

## 1.2.0 - 2026-12-17

Minor: the Astro layer (layer 2), a ring outside the 16-zone chakra. Off by default. Layer 1 (the 16 zones, the centre and North) keeps its numbers and colours. The drawing format is still 2; an old drawing opens as before (the switch is absent, so it is off).

- Astro layer: owner's Astro Vastu table (source not published). The table is 12 signs over 32 padas (8 per side, 11.25 degrees each, compass degrees clockwise, N1 at 315). It is in `astro.js` (one data module) and is shown only when switched on.
- Step 6 (North, the chakra) has an "Astro layer ring" on/off button (aria-pressed shows the state). The ring sits outside the 16-zone circle, in compass directions (north at the top, like the 16 labels): the plan turns under it, and the ring does not turn with North. A sign's name is shown along its arc at 12 px or more when it fits, else its symbol; tap a sign to see its zone, padas and degrees on one line. Tapping changes nothing in the drawing and is not saved.
- Report and printing: the ring has no text (it is scaled with the sheet); a sign legend under it lists the 12 signs at 13 px with zone, padas and degrees.
- The switch is a saved setting: it goes through the one save rule (transactNow). If the save is refused, the switch goes back and the message says nothing was changed.
- The layer is in the report and in printing when it is on, with the owner's caption.
- Not included (parked for an owner decision): the 108-nakshatra-pada ring, and the 345 to 15 "Cancer at North" convention.
- Tests: astro.test.js (table, boundaries, 400 random angles, rotation), e2e/astro-layer.spec.js (360, 390 and 1366 px), structure.test.js (the switch writes only inside the transaction rule).
- Privacy and terms pages: the version stamp only (no wording change).

## 1.1.1 - 2026-12-17

Minor follow-ups from audits A7 and B7 of 1.1.0 (no change to the drawing format, the storage or the relay). Sync stays off; the relay is not touched.

- About this plan: Save no longer says "Details saved" when nothing was written. When the saved drawing cannot be read and nothing was typed, it says so and keeps its copy.
- About this plan: a date box cleared on purpose stays empty (the report then shows today). A property type that is not in the list (or none chosen) is shown as it is, so Save no longer says the details were not kept.
- Sync (off in this version): "Connected" is shown only after a round that ends in step. The join steps were removed from this build (they are in the 1.1.0 history) and come back with sync.
- Privacy page: the sync relay is said plainly to be not yet running in this version. Terms page dated 17 December 2026 (version 1.1.1).
- Tests: e2e/round-1-1-1.spec.js and minors-1.1.1.test.js cover each item above; the earlier tests are unchanged. check_version.py uses fixed English month names.

## 1.1.0 - 2026-12-14

Phase 1 of the single-screen design. The ten steps stay.

  - Known limitation (1.1.0): after Open a file, Undo brings back the photos kept for the drawing as it was when it was opened; photos added after that open are not always brought back by Undo.
  - Relay: at most 20 rooms in total (owner decision). A full relay answers 403 and stores nothing; a registry that cannot answer answers 429. A room's slot is given back when the room is erased, and a first save that fails gives its slot back. The erase waits until the slot is given back. A per-IP rate limit on /r/* is approved; the Cloudflare rule itself is an owner step.
- Edit plan: a switch named "Edit plan" is first in the tool bar on every one of the ten steps (steps 6 and 8 show the flat plan while it is on).
  - Drag a wall, a door or window, or an item to move it (finger on a phone, mouse on a laptop). A drag starts after 8 pixels; less is a tap.
  - A dragged wall moves both its corners (a level wall moves only up or down, an upright wall only left or right, so it stays straight; a slanted wall moves freely). Drag a round end to move one corner; a corner dropped on another corner joins them.
  - A door or window slides along its wall, stays between 2 % and 98 %, settles on the middle, and moves to another wall only when it is within 2 x the tap reach of it and clearly nearer than the wall it is on.
  - Round handles show on the selected wall, door or window, and square handles on the selected item. Undo in the footer is always visible; the extra Undo in the edit bar shows only while Edit plan is on. One drag is one undo step.
  - Add a wall (tap, tap), a door, a window or any item, and delete the selected thing, on any step. On a laptop the arrow keys and Delete work on a selected wall, door or window as well.
  - A warning is shown if a moved wall or corner now crosses another wall (moving does not cut walls; undo or move it).
- A wall dragged in Edit plan never joins its own two ends (a very short wall used to be able to vanish when dropped). Opening a plan no longer shows the "Centre moved" note.
- Done, or the Finish wall button (in the Edit plan panel, and in the step 2 panel when Edit plan is off), ends a wall chain, so tapping afterwards starts a new wall instead of continuing it.
- Wall tool on a phone: a finger drag never draws a wall any more (it moves the view). Draw by tap, tap. A mouse still draws by dragging, after 8 pixels.
- Walls, corners, doors and windows are protected, like items, while Before is protected (a Suggested copy exists). The message is "Before is protected. Choose Suggested."
- Renaming a room clears "centre confirmed" only when the centre of gravity really moves (more than about 0.6 inch). Any change to walls or corners still clears it, as before. The note "Centre moved by 3'4\", re-confirm?" (with Re-confirm and Undo) appears only when a confirmed centre was cleared and the centre really moved (more than about 0.6 inch); the distance is shown when it can be worked out. A wall edit that clears the confirmation without moving the centre shows no note.
- Edit plan is a switch that is off by default, and it switches off again when you go to another step (Back, Next or a step button). Always-on editing (no switch) is planned for 2.0.0.
- Drag redraw is limited to once per screen frame, and the bars and panel are not rebuilt while a finger or mouse is dragging. Escape cancels a drag. The main-door switch, door/window size entries, and mouse drag-to-draw walls are protected with Before too.
- About this plan: Save does not store today's date; the date is stored only when you type one (otherwise the report shows the day it is opened).
- About this plan: client name, house or flat number, property type, date (you can change it; today when empty) and astrologer name.
  - Opens after "Draw it yourself", from an "About this plan" button in the top bar on every step, from the Report step (which warns when the client or astrologer name is empty), and the Details step has the same fields plus the date.
  - The report header shows them (the astrologer line and the date are new there). Old saved drawings have no date and show today's date, as before.
  - The details stay on this device inside the drawing; they are in a .draw file you download. Drawing format is still 2; saved drawings open as before.
- Privacy notice (privacy.html) has an "About this plan" paragraph naming these fields and is dated 14 December 2026 (version 1.1.0).
- New files: edit.js, about.js. engine.js only gained moveWall, slideOpening, centreMoved and the export of cross.
- Edit plan items are drawn while Edit plan is on (on steps 1 and 2 they were not drawn but could be moved). A corner or wall dropped next to another corner joins it only within 3 ft of plan and never when the join would remove another wall (it says so; zoomed far out the touch reach is hundreds of plan units, so this matters most there). The corner nearest to the press is grabbed, and never one more than 3 ft away. Deleting a wall with doors says so. The "Centre moved" note stays until Re-confirm, Undo or the cross. Page-hide saves the plan as it was before an unfinished drag.
- Edit plan's tool bar replaces the step's own tools while it is on, except Upload and Hide photo, which stay on the Trace walls step.
- Parity fixtures (e2e/fixtures/parity-1.0.8.json, checked in edit.test.js): L-shape, doors on several walls, two floors and 20 rooms, with rooms, centre, zone shares and door gates recorded from the unchanged 1.0.8 engine. Report text parity is covered only for the one golden plan.
- Also in this release: corner dots are drawn on steps 2 and 3 without Edit plan; a pen drag draws a wall like a mouse (only a finger needs tap, tap); corners can be selected by a tap and nudged with the arrow keys (protected under Before; Delete leaves them); Upload and Hide photo stay in the bar on the Trace walls step while editing; a plan read from a picture and opening a .draw file respect a protected Before. The touch reach (16 px, never more than 3 ft of plan) and the 8 px drag threshold have not been tried on a real phone. Not built: tap-to-cycle between things under one finger, and a visible "Saved" indicator (the page does save when it is hidden or closed).
- Upload on the Details and Trace walls steps is now a real button (keyboard Enter or Space opens exactly one file chooser), the same as in the Edit bar. The picture-import note "Your present drawing will be replaced" also counts a traced picture.
- Opening a .draw file asks before replacing anything that would be lost (this floor, other floors, the traced picture, the About details or stored photos), refuses while Before is protected, and is all-or-nothing: the whole file (drawing shape and every photo: raster pictures only, each with its place) is checked first, the photos are swapped in one database step, and if anything is wrong the current drawing, photos and undo list are left as they were and the real reason is shown (a bad file, no room on the device, or the browser storage failing). Undo brings the previous drawing back together with its photos (Redo brings the opened one back with its photos); the photos are restored first and the drawing changes only after that worked, otherwise nothing changes and the reason is shown. The question mentions photos only when there are some. The "Centre moved" note is shown only when the centre really moved. The About sheet has aria-modal, keeps keyboard focus inside, returns focus when closed, and its close button reads "Close (what you typed is kept)"; its labels are tied to their boxes; the centre note is an aria-live status; keyboard focus has a visible ring; the Edit switch label no longer repeats its state (aria-pressed carries it).
- Opening a .draw file also refuses files that would break a screen later: a wrong kind of About details or compass readings, a wall that starts and ends at the same corner, a door or window on a wall that does not exist or placed outside its wall, an absurd scale, or a floor without a name. Older files that lack some fields get the usual start values. The stored photos are always read fresh before anything is replaced (a failed read at start-up can no longer hide them or delete them); if that read fails, nothing is changed.
- Every change to the stored photos (adding, replacing, deleting, removing a floor, opening a drawing, starting a new one, Undo and Redo across an open, and the sync join) goes through one function that works in ONE database step: it is committed completely or not at all, and the list on screen changes only after that step finished. Opening a drawing and Undo swap the photos first and change the drawing only afterwards, so a failure leaves the drawing, the photos and the saved copy exactly as they were (there is nothing to put back). Starting a new drawing clears the photos first and keeps the old drawing if that fails. If photos ever could be out of step with the drawing, you are told, photo changes are switched off, a warning stays at the top after a reload, and opening a drawing file (or starting a new drawing) puts things right. After a failed read of the stored photos they are not changed (they are read again first), a drawing file is not downloaded while the photos cannot be read, and the download is refused (with a message pointing to "Open my drawing file") while photos may be out of step, and sync does not treat the list as the truth. A file is only judged once the page has fully loaded; a missing script is reported as such, not as a bad file.
- Undo after opening a drawing always puts the previous drawing's photos back, even when neither drawing had photos. While photos are being changed (opening, Undo, New, removing a floor) edits, adding or deleting photos, floor switching, opening and New are paused or refused with a short message instead of being lost. If the drawing cannot be saved after the photos were changed, you are told your photos may be out of step. Starting a new drawing on a synced device stops sync once the drawing is replaced, so the other device is not emptied. A file that cannot be opened says it may be damaged or made by a newer version.
- Importing a picture plan keeps the stored photos. They are attached to places by number (for example wall W3), and an import restarts the numbers, so after an import check that each photo is on the right wall.
- The text reader files (`models/det.onnx`, `models/rec.onnx`, `models/dict.json`) were missing on the live 1.0.8 site (the pages answered "not found"), so "Check what was read" said the text reader could not start. They are in the repository; most likely (not proven) the 1.0.x upload folder was built by hand without them. From this release `python build_upload.py` builds the upload folder from the committed files and checks that folder (the models, the ONNX and PDF engines, exact sizes and SHA-256 hashes, a written-out list of paths that must not be there such as `e2e/`, `package.json` and the test files, every app file listed by name is present, every script, style and page the served pages point to is present, only the app's own top-level files and folders are there, and inside `models/` and `vendor/` only the files listed by name; README.md and CHANGELOG.md are not published, and the build is refused while git reports an edit or a new file that would be served). The tests and tool files (`e2e/`, `package.json`, `package-lock.json`, `playwright.config.js`) are now in `.assetsignore` too, the automatic tests build and check one too, and the runbook says to upload that folder only. The automatic tests cannot see what is really uploaded, so `python check_live.py`, run by hand after a deploy, is the check of the live files (size and hash, and that 23 named internal files such as package.json, README.md, a test file and a doc do not answer 200; folders are not probed). The app itself did not change for this.
- A drawing that cannot be used is refused with the real reason in plain words (a wall with the same corner at both ends, a door or window on a missing wall, outside its wall or with a size that is not more than 0 and at most 100 feet, a scale out of range, a floor without a name, About details that are not text, and so on), and a file that is not readable says it may be damaged. One lock covers everything that can change the drawing or the stored photos (adding a photo, including shrinking the picture, removing a floor, opening a file, New, Undo and Redo). It is taken before the first wait; while it is held, floor and stage switching, Undo and Redo, drags and edits wait with a short "One moment" message, and the text boxes of the side panel and the About sheet are switched off. Each operation has its own token, so an old one cannot release a newer one. There is no timer that gives up: after 20 seconds a notice with a "Reload" button appears (whatever was not saved yet may be lost if you reload) and the lock stays; the "photos may be out of step" warning is set only by a real error. The warning needs a drawing file opened (or New) to be put right. A picture is added to the floor and stage it was asked for, and nothing is added if they changed. A drag that is released while photos change is dropped and says so. A failed attempt to clear the warning marker on the device is reported. Test tools are pinned with a lock file (`npm ci`). A drag belongs to the drawing it began on: if the drawing is replaced meanwhile (Undo, Open, New, a floor or stage switch) the drag is dropped without reverting or saving anything, Escape does the same, and Undo, New and Open are refused while a move is in progress. Sync waits while photos are being changed. Two windows on the same drawing: when ANOTHER window saves the drawing, this window does not take the change over and does not write over it. It becomes read-only: every change, Undo, New, Open, adding or deleting photos, floors, stages, a plan from a picture and About Save are refused with one message ("This drawing was changed in another window. Reload to continue."), it saves nothing (also not when the page is hidden or closed), a move in progress is undone, and a banner with a Reload button shows. Downloading this window's copy stays possible. Each page load marks what it saves with its own random mark kept in memory, so a duplicated browser tab is told apart; right after a RELOAD of a tab, a late save by the page before the reload does not count as another window (for 3 seconds). While a change from another window is pending (the window is busy), nothing is saved, also not when the page is hidden or an operation ends. If the change arrives while photos are being changed, the window becomes read-only as soon as that is done. A second finger, a third finger, a page hide, a stage switch, adding a floor or loading a plan from a picture can no longer revert or overwrite a drawing that was replaced under a drag; loading a plan from a picture is refused during a move. The About sheet's boxes are off while photos change, and Save does not say "Details saved" then. The picture-import warning now lists what is replaced (walls, doors and windows, items, colours and comments, and the Suggested and After versions of the open floor). When the page starts, a saved drawing that is damaged is not opened (a new drawing is shown and the saved copy is left alone). Photos changed in another window are noticed (every photo change also bumps a small marker so other windows read the photos again), every photo step reads the stored photos again first, and a download always writes the photos as they are stored. A damaged saved drawing, or one made by a newer version, is kept as it is: nothing is written over it until you really change something, and then a copy is kept first (under the key `vastudraw.app.damaged-backup`). Another window saving while a photo step waits (for example while the "Open this drawing?" question is on screen) stops the photo change: the stored photos are not replaced, and this window goes read-only (and if the drawing could not be saved after the photos changed because another window saved first, the photos are put back). A page restored from the back/forward cache, and a page being hidden, look at whether another window saved before they write. A second unreadable saved drawing keeps the first kept copy (kept copies are numbered by time). A yellow bar offers to download or delete the kept copy; "New drawing" deletes it too. "Delete saved backup" never deletes a drawing another window saved: it is refused while this window is read-only or waiting, and the saved drawing is removed only when it is still exactly the unreadable text this page found; New drawing deletes the kept copies only after the new drawing was saved (its question says so). `save()` itself first checks whether another window wrote since, and writes the drawing before its "who wrote it" mark. Putting the photos back after a refused drawing save only happens when the stored photos are still the ones this window committed. A saved drawing the Open check refuses (including a screen that cannot be built from it) is also treated as damaged at start-up. Photo-only changes do not change the "who wrote it" mark (by design: other windows learn of them through a separate marker).
- Known limits: arrow keys do not move a level wall along its length; there is no offline reload support (the app needs the network to load).
- Not in this release (Phase 2, 2.0.0): chakra on the canvas, slide and rotate, manual centre, tabs and modes. Deferred to Phase 2 (they change how the screen is built): a lightweight drag preview that updates only the moved element, caching rooms and centre between redraws, and keeping the traced picture out of undo snapshots. Also not built in 1.1.0: tap-to-cycle between things under one finger, and a visible "Saved" indicator (the page does save when it is hidden or closed). Pen input is treated like a mouse (drag draws a wall); owner call. The crossing warning also appears after an arrow-key nudge of a wall (Delete cannot create a crossing).
- Data this page keeps on your device (1.1.0): the drawing in `localStorage` under `vastudraw.app`; `vastudraw.app.by` (which page wrote it); `vastudraw.photosRev` (a marker that tells other windows the photos changed); `vastudraw.app.damaged-backup*` (a kept copy of a saved drawing that could not be opened: it can hold the client name, house number and notes, and is deleted by "Delete saved backup" or "New drawing"); `vastudraw.photowarn` (the out-of-step warning); in `sessionStorage`: `vastudraw.page` (the page that was open before a reload); in IndexedDB: the photos (`vastudraw`) and a tiny marker database (`vastudraw-meta`).

## 1.0.8 - 2026-12-13

- Phone layout (from the OnePlus run of 13 Dec 2026, checklist rows 054 and 059):
  - The Privacy and Terms links are visible in the phone top bar. They were hidden on phones, and no other link to the privacy page exists in the app. The top bar may wrap to a second line.
  - The step selector shows short labels such as "8/10 Area chart" at 14 px, so the step name is not cut off.
  - Step 8 (Area chart), while it waits for the centre and North, now says the area chart comes after them. It used to show the Directions text of step 7. This wording applies on all screens (phone, tablet and laptop), not only on the phone.
- Test: e2e/phone-layout.spec.js at 360 by 800 pixels.
- Relay hardening (sync is still off; the relay is not enabled in this release):
  - Requests to one room wait their turn, so two saves of the same drawing cannot both win (a 409 tells the second device to refresh).
  - A body over 6 MB is refused with 413, from the declared length before reading, and by a byte counter while reading (chunked bodies).
  - Refused saves and unknown methods no longer start the 7-day timer. This matches the privacy text: a room is erased 7 days after its last save or delete.
  - A room holds at most 8 waiting requests (429 beyond that). A room is capped at 50 MB, and the device tag at 64 characters.
  - A missing RELAY binding or ROOMS binding answers 503 "relay not bound", not an uncaught 500.
  - Relay answers say do not store. Total number of rooms is still unbounded in code; a Cloudflare rate-limit rule on /r/* is an owner step.

## 1.0.7 - 2026-12-12

- Test-only: the photo-place test file header now says 1.0.7. No app change; the PR 43 photo-upload test fix is already on main.
- Header link "Open-source notices" (vendor/LICENSES.txt) is now in the live app. It was merged in 1.0.6 notes but the live 1.0.6 page does not show it (checklist CL-VDRW-026).
- Test-only changes since 1.0.6 did not change app behaviour.

## 1.0.6 - 2026-12-12

- Header link "Open-source notices" to vendor/LICENSES.txt (licences for ONNX Runtime, pdf.js and the PaddleOCR models). Checklist point CL-VDRW-026.

## 1.0.5 - 2026-12-12

- Object size message now matches the rule: sizes must be more than 0 and up to 200 feet (it said 0.25 to 200). Checklist point CL-VDRW-048.

## 1.0.4 - 2026-12-12

- Sync panel text: the erase rule now reads "7 days after its last save or delete", the same rule the privacy notice and the relay code use. Wording only.

## 1.0.3 - 2026-12-12

- Privacy notice (sync section): says exactly what the sync relay stores and sees. It stores encrypted drawing data only. It also sees a room name, photo ids, the size of each encrypted part and a device tag. It never sees the pairing code or the key. It deletes a room 7 days after its last save or delete. Owner decision DEC-P10-001 (12 Dec 2026).
- Terms: last-updated line only.

## 1.0.2 - 2026-12-11

- Privacy notice: the mobile number is removed from the grievance contact. The email contact stays (owner decision, 11 Dec 2026).

## 1.0.1 - 2026-12-11

- Fix: privacy and terms links on every page.
- Sample page replaced by a short notice that a sample is not part of this release (the earlier sample page had a lock and a mobile prompt; both are removed).
- Wording: the Before stage says "protected" (was "locked"); behaviour is unchanged.
- Fix: the 139 mark is in the top header row of every page.
- Added: robots.txt, sitemap.xml and a not-found page.
- Privacy page: grievance contact published (owner choice).
- Sync between phone and laptop: shown as not available yet (the sync relay is not reachable from this site). A saved sync code is not used.

## 1.0.0 - 2026-12-10

- First public release. Free to use.
- Privacy notice and terms of use published (privacy.html, terms.html): free, India law, New Delhi courts, grievance officer contact.
- Repo: CI runs the tests and version check on every change; all rights reserved (LICENSE); release headers (_headers) and live version check (check_live.py).

## 0.13.1 - 2026-12-08

- Fix: a mistyped sync code no longer removes the photos on the device
- Fix: a very large length or size is refused, and a drawing damaged that way opens again
- Fix: an altered drawing file cannot run code in the app
- Fix: the locked Before and the Compare screen ignore the Delete and arrow keys
- Fix: the whole-building view shows every floor at the same stage
- Fix: compass readings outside 0 to 360 are not counted

## 0.13.0 - 2026-12-08

- Before, Suggested, After: move objects and change colours in a copy; Before is locked against slips
- Compare: plans side by side (laptop) or one tap between them (phone), old positions marked, and a list of what changed with room and zone
- Chosen colours show on walls, doors, windows and objects; the report includes the comparison

## 0.12.1 - 2026-12-08

- Fix: the 0.12.0 release did not include the sync files

## 0.12.0 - 2026-12-08

- Sync: the same drawing and photos on phone and laptop, joined with a 12-letter code. Changes appear on the other device by themselves
- Encrypted on the device before sending; the relay keeps only scrambled data and erases it after 7 days without use

## 0.11.1 - 2026-12-08

- Fix: the 0.11.0 release did not upload the phone and laptop style files

## 0.11.0 - 2026-12-08

- Separate phone screen: step list at the top, one-tap room zoom, bigger buttons, panel can be made taller or hidden
- Separate laptop screen: steps and rooms on the left, searchable object list, keyboard (arrows, R, Delete, Ctrl+Z)
- Labels no longer cover each other; zooming in shows more
- A tap on stacked objects picks the smallest one
- Two windows on the same computer follow each other

## 0.10.1 - 2026-12-08

- Fix: the 0.10.0 release did not include the compass calculation, so step 6 did not open

## 0.10.0 - 2026-12-08

- Compass reading at the main entrance: 3 readings facing in (average A), 3 facing out (average B)
- The system works out the direction into the house from A and B, warns if they are not opposite, and sets North on the drawing from the main door
- Optional true-north correction; the readings and result are in the report

## 0.9.0 - 2026-12-08

- Step 9 is room by room: every wall, door, window and object has its own photo (take or upload), colour (list or palette) and comment
- One photo per place; a new one replaces it. The two faces of a wall are kept separately
- Report: a table per room with colour, comment and photo

## 0.8.0 - 2026-12-08

- Several floors in one drawing: add, copy or delete a floor in step 1; switch floors from the side panel
- "What to check" in steps 6, 7 and 8: this floor, chosen rooms (own centre and chakra), or the whole building
- Building: choose the same corner on every floor (step 5); centre from all floors added, or the ground floor only
- Report: optional page for each room, chosen rooms together, and the whole building

## 0.7.1 - 2026-12-08

- The selection border sits outside an item, so its picture stays visible on a phone

## 0.7.0 - 2026-12-08

- Items are drawn as pictures (4-burner cooking gas, washing machine and so on), also on the item buttons; Water tap added
- Zones and gates show only after the centre is confirmed (step 5) and North is confirmed (step 6); moving walls or changing North asks for it again
- Rooms are numbered R1, R2...; step 3 has a name list for every room, and you can type your own name
- Step 5: the ticks read "Include Balcony", "Include Verandah" and so on
- Step 8: average, upper and lower lines; each zone marked higher, balanced or lower; largest and smallest named

## 0.6.1 - 2026-12-08

- Fixed: slanted walls in a CAD file drawn with single lines were left out, so the room stayed open

## 0.6.0 - 2026-12-08

- CAD files: blocks, arcs, circles and block labels are read; special characters show correctly; layout sheets are skipped
- More room names are recognised; sizes in whole feet or millimetres are read
- New room types: Entrance, Passage, Verandah (not counted for the centre unless ticked), Utility, Office, Work area
- Fixed: a courtyard drawn inside the house was not taken out of the centre and area chart when not counted
- Fixed: after typing in one box, tapping the next box lost the cursor

## 0.5.4 - 2026-12-08

- Fixed: the Property and Floor lists closed by themselves
- Fixed: the upload, open drawing and add photo buttons did nothing after choosing a file
- Step 1: "Draw it yourself" button beside the upload button

## 0.5.3 - 2026-12-08

- "Floor slopes down towards" is removed from step 1 and the report

## 0.5.2 - 2026-12-08

- Step 1: one button, "Upload PDF, image or drawing", opens the file picker directly (also .draw files)
- The "Concern" question is removed from step 1 and the report
- Fixed: in 0.5.1 the tool buttons under the step names were squashed out of sight

## 0.5.1 - 2026-12-08

- While a file is opened and read: turning wheel, running clock, progress bar and the present step
- The text is read in a background worker, so the screen stays responsive

## 0.5.0 - 2026-12-08

Read a plan from a file, step by step: open, turn, pick the floor, read, check, size, finish.

- PDF, picture and CAD saved as DXF (DWG must be saved as DXF first)
- Text read on the device with PaddleOCR PP-OCRv5 (Apache 2.0): room names and sizes, shown for checking
- Tracing settles onto the plan's lines; printed sizes are checked against drawn rooms
- Walls can be proposed (rough: check each one)
- Feet and inches, Terrace and Drawing room, pillar, beam and duct

## 0.4.0 - 2026-12-07

All 10 steps now work on the user's own drawing.

- Doors and windows on walls; items with size, rotation, colour, facing, description
- Centre of gravity, chakra with North, 32 gates, 16 zones, area shares
- Photos on walls, corners and items; printable report; download and open
- No rules, findings or verdicts. The astrologer analyses and advises
- The older sample is kept at sample.html for the door and outside views

Not yet: door and outside views on your own plan, several floors, PDF and CAD files, login, taking money.

## 0.3.0 - 2026-12-07

Drawing engine, first stage, on a new screen "My own plan".

- Draw, move, join and delete walls; straight lines and corners snap
- Rooms found from closed walls; name them; areas
- Trace over a photo; set one real length
- Centre of gravity, with balcony, courtyard, stairs, shaft, lift counted or not
- Undo, redo, zoom, save on device, download and open

Not yet: doors and windows, chakra and report on your own plan, PDF and CAD files, floors.

## 0.2.0 - 2026-12-07

- Drawing saved on the device; download and open .draw files
- Client name, concern and floor slope
- Facing direction for stove, bed, study table, locker, temple and WC
- Tanks, borewell, main gate and outside surroundings
- Expert's own rule table and findings from it
- North to one decimal; average of three compass readings
- Report that can be printed or saved as PDF
- Area chart gives no verdict until the expert chooses a rule
- No dead ends when the centre is not confirmed; phone screens less crowded

Not in this release: remedies.

## 0.1.1 - 2026-12-07

Phone fixes after testing v0.1.0 on a OnePlus.

- Back and Next always in sight; shorter top bars on phones
- Plan no longer has large empty space above and below
- Two-finger zoom, and - + Fit buttons
- Size handles have a much larger touch area
- Measurement label clears when the finger is lifted

## 0.1.0 - 2026-12-07

First recorded version: clickable mock-up and project plan.

- 10 steps: upload, trace, rooms, place and edit, centre, chakra and north, entrances, area chart, photos, report
- Drag handles, undo and size lock
- Area colours; main door, any door and outside views
- Chakra with 16 zone lines over the plan
- Rulers, cursor marks and wall gaps
- Project plan and 1,240-step list

Known limits: nothing is saved; not tested on a real phone; chart method and item rules not yet confirmed.

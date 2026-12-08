# 100-drawing test, 8 December 2026

## Result

| Tests | Run on | Passed |
|---|---|---|
| 1 to 75 | 0.6.0 (1 to 14 on its release candidate) | 75 of 75 |
| 76 to 100, first run | 0.6.0 | 24 of 25 (test 84 failed) |
| 76 to 100, after the fix | 0.6.1 | 25 of 25 |

Each test goes through all 10 steps with mouse or touch input in headless Edge, at laptop, tablet and phone screen sizes.
Areas, centre, directions and gates are checked against separate arithmetic, not against the app's own code.

## Files used

| Kind | Count |
|---|---|
| Real files from the internet (CAD, images, PDF) | 24 |
| Made by hand in the app | 26 |
| Test drawings made by program (CAD, PDF, scan, PNG, JPG) | 50 |

Plan shapes: one room, two rooms, grids, row, L, U, courtyard, balcony, slanted wall, warehouse, two blocks.
This is a planned mix, not every possible combination.

## Faults found and fixed

| Fault | Fixed in |
|---|---|
| CAD blocks, arcs, circles and block labels were not read | 0.6.0 |
| Many room names and sizes in feet or millimetres were not recognised | 0.6.0 |
| A courtyard inside the house was not taken out of the centre and area | 0.6.0 |
| Typing in one box and tapping the next lost the cursor | 0.6.0 |
| Slanted walls in single-line CAD files were left out | 0.6.1 |

## What these results do not show

- On real internet files the test checks upload, reading and all 10 steps. The walls it then traces are a test shape drawn over the picture, not that building's own walls.
- Room names: 100% on program-made drawings, which are clean. On real files it varies, from none to 15 names.
- Printed sizes on real scanned or photographed plans are mostly not read. Set the size by tapping one known wall.
- Automatic walls on real plans often close few or no rooms. Expect to trace walls by hand.
- Slanted walls are taken only from single-line CAD files. On images, PDFs and double-line CAD, trace them.
- Phone size was imitated on a laptop. 0.6.x has not been run on a real phone.

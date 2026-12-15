# SPIKE: propose the outline from the image (VDRW)

Branch `spike/outline-from-image-2026-12-15`, cut from `origin/main` (1.0.8). **Experiment only: not wired into the app, no version change, no deploy, not for merge to main.** PR 52 is untouched.

## What is here
| File | What |
|---|---|
| `outline-detect.js` | The detector. Pixels in, wall segments and door/window gaps out, in picture pixels. Reuses `Reader.findLines` from `reader.js`. No network, no new dependency. |
| `score.js` | Scoring (recall, precision, missed, extra, openings). |
| `ground-truth.json` | Hand-written outline of each sample: numbers only, no images. |
| `results.json` | Scores of the last run (numbers). |
| `outline-detect.test.js` | CI test on a picture drawn in code (4 tests). |
| `score-all.html`, `run.html`, `grid.html` | Dev harness. Serve the repo and the sample folder from one local server; they read samples from `/_spike-outline/`. Not part of the app. |

The sample plans are **not** in the repo (builders' marketing plans).

## How the detector works (plain steps)
1. Find the wall tone: printed walls are one flat colourless tone (dark, mid or light grey), so the tones filling most pixels become candidate wall colours (up to 3). A yellow/orange class is also tried for double-line walls.
2. For each candidate: mask the pixels, find long straight bands with the existing `findLines`, keep bands that are wall-thick (about 0.7% to 4% of the picture's long side) and at least 3% of it long. This drops text, thin compass lines, thin fixtures and colour fill.
3. Join collinear pieces; a gap of door/window size between two pieces is reported as an opening. Stretch wall ends onto the crossing wall so corners close. Drop small loose groups (cupboards).
4. Keep the colour candidate whose walls make the longest connected drawing. Output horizontal and vertical segments only.

All sizes are fractions of the picture, so they follow resolution.

## Scoring method
Tolerance (px) per plan: 2% of the long side (s1 25, s2 9, s3/s4 12, s5 14). Wall recall = share of hand-written wall length that has a detected segment of the same direction within the tolerance. Precision = share of detected length within the tolerance of a hand-written wall. "Extra" = detected segments with under half their length matched; "missed" = hand-written walls under half covered. Opening found = a detected gap on the same line overlapping at least half the hand-written gap. Time = median of 7 runs in the browser pane (Chromium, this laptop), detector only (image already decoded).

**Honest limits of the numbers:** the ground truth is hand-read from the pictures to about +/-5 px, so it is rough. I first wrote it from grids over the pictures, then moved lines that were plainly off a wall after seeing them drawn over the picture (the detector's lines were visible at that time, so recall is a little flattering). Short stubs (under about 5% of the plan) are partly missing from the ground truth. Five samples is a tiny set; nothing here is a statistical claim. Sample 4 is scored per case on a "Pick floor" box (case 1: x80 y0 w445 h262; case 2: x25 y300 w500 h283).

## Results
| Plan | Wall colour found | Recall | Precision | Hand walls / found | Missed | Wrong extra | Openings found (hand-written) | Extra openings | Time |
|---|---|---|---|---|---|---|---|---|---|
| s1 1254 px, dark walls, furniture + compass | grey tone 94 | 0.77 | 0.87 | 17 / 16 | 5 | 4 | 0 of 5 | 2 | 347 ms |
| s2 447 px, yellow double line | yellow | 0.52 | 0.91 | 17 / 10 | 8 | 1 | 0 of 2 | 2 | 19 ms |
| s3 581 px, grey line drawing | grey tone 126 | 0.94 | 0.93 | 19 / 23 | 1 | 2 | 4 of 6 | 2 | 47 ms |
| s4 case 1 | grey tone 170 | 0.79 | 0.92 | 14 / 15 | 2 | 1 | 0 of 6 | 2 | 18 ms |
| s4 case 2 | grey tone 170 | 0.72 | 0.84 | 14 / 14 | 2 | 1 | 0 of 3 | 4 | 21 ms |
| s5 465x659, coloured, mm sizes | grey tone 62 | 0.74 | 0.95 | 12 / 12 | 4 | 1 | 1 of 3 | 3 | 45 ms |

Door/window gaps in total: 5 of 25 found. Wall class choice was right on all six runs in the final version. Earlier versions during the spike picked a light floor tone on sample 4 case 2 and a tile grey on sample 1; those were fixed by limiting tones to below 195 and by using "this grey or darker" as the mask.
Overlay pictures (red found walls, green found gaps, blue dashed hand-written outline) are saved outside git in `C:\ct\_spike-outline\results\overlay-*.png`.

## What fails, by style
- **Very low resolution, thin yellow double line (s2):** recall 0.52. Interior walls are 5-8 px bands that blur into the cream floor; only the long outer walls survive. Higher resolution of the same plan would very likely do better, but that is not tested.
- **Light-grey walls with grey fills (s4):** works only after limiting tones; two plans on one page need the existing "Pick floor" box (the detector accepts a box).
- **Coloured plans with a dark counter/fixture (s5):** the black granite counter and dark furniture can pass as wall; recall 0.74 because walls broken by windows and door arcs leave pieces under the minimum length.
- **Overlay lines (s1):** the compass was ignored (thin lines are filtered), but only because thick compass letters are short. A dark upright furniture piece (TV unit) was taken as a wall. Walls cut by windows or doors into short pieces are the main source of misses.
- **Doors/windows:** only gaps found as breaks in a wall band. Door swing arcs are not used. 5 of 25: not usable as it stands. Windows drawn as a thin line inside the wall are not gaps.
- **Not handled:** walls that are not horizontal or vertical (the app turns pages in quarter turns only; a tilted scan would need a deskew), curved walls, walls drawn as plain thin lines (the detector needs thick bands or double lines).

## Dependencies, network, privacy
No new dependency (nothing installed in the repo, no npm package). Uses the existing `reader.js`. The detector has no network call (a test checks the source for `fetch(`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `import(`). Plans stay on the device. I did not run the page with the network disabled; "works offline" rests on the static check and on the fact that the dev harness only talks to a localhost server.

## PDF path
`import.js` `pdfPage()` already renders a PDF page with pdf.js (vendored) to a canvas (long side 2400 px). The detector takes `getImageData` of that same canvas, so a PDF page feeds it exactly like a picture; high resolution helps (s2 shows the low end). **Vector PDFs** (made by CAD or a drawing tool) can give exact walls without pixels: pdf.js `page.getOperatorList()` lists the path operations (moveTo, lineTo, rectangle, stroke, fill, line width, colour). Walls would be filled rectangles or thick strokes, double-line walls would be pairs of parallel line ops; the text positions are already read this way (`getTextContent`). This was **not built or tested here** (none of the five samples is a vector PDF), so treat it as a likely good route, not a result. DXF is already read exactly by `Reader.readDxf`. Builders' marketing PDFs are often flattened pictures, so the raster path must exist anyway.

## Printed dimensions and the text reader (known live issue)
Live 1.0.8: `https://vastu-draw.pages.dev/models/det.onnx`, `rec.onnx` and `dict.json` return 404 (checked 15 Dec 2026). The three files are tracked in the repo (4.8 MB, 7.8 MB, 2.7 KB), so the deploy folder simply does not contain them; the DEPLOYS notes say uploads are "clean upload folders" with internal paths excluded, which fits an exclude rule catching `models/` (cause not confirmed). Effect: `textReader()` fails, `S.textFailed` is set, no printed sizes. Is it worth fixing later? A printed size gives the scale automatically (`Reader.findScale` already fits printed sizes to drawn lines, and `parseSize` handles feet-inches and millimetres such as 2750X2820). In these samples 4 of 5 print sizes or dimension lines (s2, s3, s4, s5). The owner does not need room names, but the scale step is the one thing the user must still do by hand, so yes, it is worth including `models/` in the next upload. Not tested by me: whether the reader reads these small, low-resolution labels correctly.

## What a real feature would still need (plain steps)
1. Decide where it plugs in: in `import.js` `wallsFor()` (used by "Start with the N walls found") call the detector on `S.plan`'s pixels instead of `Reader.findWalls`; its output has the same shape (`x1,y1,x2,y2`).
2. Move the code to the root next to `reader.js`, load it in `index.html`, add the version/changelog/checklist records.
3. Let the user tick or clear each proposed wall and see openings, in the same orange overlay; keep "trace yourself" as the default for failures.
4. Door and window openings: either drop them from the first version, or add door-arc detection; today 5 of 25.
5. Optional deskew for slightly tilted scans; confirm the "Turn" step covers the rest.
6. Vector-PDF reader through `getOperatorList` (route 1 for CAD PDFs), tested on real vector samples.
7. Fix the `models/` deploy so printed sizes give the scale.
8. Test on a larger, more varied set of real builder plans (this spike has five), including phone photos, which were not tried at all; set the pass bar before building.
9. Run on a phone: the 1254 px sample took about 350 ms in a desktop browser; not measured on a phone.

## Recommendation
**Build with these limits** (as a "proposed walls" helper that the user always checks and edits, not as an automatic trace): on clean thick-wall plans the outline is a useful first draft (recall 0.72-0.94, precision 0.84-0.95), it stays on the device and adds no dependency. Do not promise doors/windows, low-resolution thin-line plans, or photos. Put the vector-PDF/DXF route first for CAD-made files, since it can be exact. Decide only after a bigger sample set.

# Rules for reading a plan (0.5.0)

Principle: the software **proposes**, the astrologer **confirms**. Nothing read from a page
enters the drawing without being shown first. Everything runs in the browser.

## Steps and decisions
| Step | If | Then |
|---|---|---|
| 1 Open | DWG | ask the user to Save As DXF |
| | DXF | read the CAD lines, arcs, circles, blocks and texts directly |
| | PDF with several pages | ask which page |
| | PDF with real text (10 or more pieces) | use that text, no OCR |
| | scan, photo, sketch | read the picture with OCR |
| 2 Turn | writing is sideways | user turns it (real PDF text is then dropped and OCR is used) |
| 3 Pick floor | several plans on one page | user boxes one; each box is one drawing |
| 4 Read | coloured ink | ignored (stamps, signatures) |
| | whole page, not CAD | a frame around the paper is ignored |
| | text reader cannot start | continue; user names the rooms |
| 5 Check text | name or size is wrong | user edits or unticks it |
| 6 Size | user taps two ends of a known length | that sets the size (preferred) |
| | CAD file with units | size from the file |
| | otherwise | estimate from printed sizes, marked as possibly 10% out |
| | walls wanted | proposed walls can be ticked; off by default |
| 7 Finish | a drawing already exists | warn; Undo brings it back |

## Text
- Size: `15'-2" X 22'-5"` (also `x`, `*`, missing or misread inch marks) or metres.
- Room name: a known list with common spellings (reader.js, NAMES).
- Floor name and printed area are shown; other text (people's names, addresses) is not copied.

## After reading
- Taps while tracing settle onto the lines of the plan.
- Printed size is shown beside the drawn size; a difference over 8% is flagged.

## Not yet done
Straightening a tilted photo; finding doors, windows, pillars, stairs; reading the North
arrow; handwriting. Proposed walls are rough, because furniture lines look like walls.

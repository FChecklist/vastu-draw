/* Step 6: compass readings taken at the main entrance. North on the drawing follows from them and the main door.
   Uses the globals of app.js. */
const SIDES = [["in", "readings", "A", "Stand in the main door, face INTO the house"], ["out", "readingsOut", "B", "Stand in the main door, face OUT of the house"]];
const deg = v => (v === null ? "-" : Math.round(v * 10) / 10 % 360 + "°");

/* which way "into the house" points on the drawing (0 = up, clockwise), from the main door */
function doorInward() {
  const door = doors().find(o => o.main);
  if (!door) return { why: "Mark the main door in step 3." };
  const w = P().walls.find(x => x.id === door.wall), a = E.node(P(), w.a), b = E.node(P(), w.b), q = E.openingPoint(P(), door);
  const L = E.dist(a, b) || 1, n = { x: -(b.y - a.y) / L, y: (b.x - a.x) / L }, r = rooms();
  const inHouse = (s, counts) => r.some(f => counts(f) && E.inside({ x: q.x + n.x * s * 4, y: q.y + n.y * s * 4 }, f.pts));
  let one = inHouse(1, () => true), other = inHouse(-1, () => true);
  /* VDRW CHG-VDRW-20261231-002: a space left out of the count (a verandah, a garden) is outside, not house. Looked at only
     when both sides are closed spaces, so a door that was accepted before gives the same answer as before. */
  if (one && other) { one = inHouse(1, f => !skip(f)); other = inHouse(-1, f => !skip(f)); }
  if (one === other) return { why: "The main door is not on an outside wall. Mark the outside door as main (step 3)." };
  const s = one ? 1 : -1;
  return { angle: (Math.atan2(n.x * s, -n.y * s) * 180 / Math.PI + 360) % 360, door: label(door) };
}
function compassState() {
  const c = E.compass(D.info.readings, D.info.readingsOut || []), typed = +D.info.declination, fix = Number.isFinite(typed) ? typed : 0, d = doorInward();
  /* VDR-12: the correction box has no limits, so any number typed there is brought back to one turn (0 up to 360).
     Without this a large negative number gave a facing below 0, which has no direction name. */
  const round = v => ((v % 360) + 360) % 360;
  const facing = c.facing === null ? null : round(c.facing + fix);
  return { ...c, fix, door: d, facing, top: facing === null || d.angle === undefined ? null : round(facing - d.angle) };
}
function compassResult() {
  const c = compassState();
  const check = c.gap === null ? "" : c.gap <= 5 ? `✅ Good: A and B are opposite (off by ${deg(c.gap)}).`
    : c.gap <= 10 ? `⚠ Off by ${deg(c.gap)}. Better to read again.`
      : `⛔ Off by ${deg(c.gap)}. Move away from iron, wires and phones, and read again.`;
  const wrong = [...D.info.readings, ...(D.info.readingsOut || [])].some(v => v !== "" && !(+v >= 0 && +v <= 360));
  return `${wrong ? "<p>⛔ A reading must be from 0 to 360. Wrong ones are not counted.</p>" : ""}<p>Average A (facing in): <b>${deg(c.a)}</b><br>Average B (facing out): <b>${deg(c.b)}</b></p>
    ${c.facing === null ? "<p>Enter readings on both sides.</p>" : `<p>Into the house is <b>${deg(c.facing)} (${E.zone(c.facing)})</b></p><p>${check}</p>`}
    ${c.spread > 5 ? "<p>⚠ The 3 readings on one side differ by more than 5°.</p>" : ""}
    ${c.door.why ? `<p>⚠ ${c.door.why}</p>` : c.top !== null && D.northFrom === "compass" ? `<p>North is set from door ${c.door.door}.</p>` : ""}`;
}
function compassPanel() {
  return `<div class="compass">${SIDES.map(([side, key, letter, title]) => `<h4>${letter}. ${title}</h4><div class="two">${[0, 1, 2].map(n =>
    `<div><input data-read="${side}${n}" type="number" inputmode="decimal" step="0.1" min="0" max="360" value="${esc((D.info[key] || [])[n])}" placeholder="Reading ${n + 1}" aria-label="${letter} reading ${n + 1}"></div>`).join("")}</div>`).join("")}
    <div class="result" id="compassResult">${compassResult()}</div>
    <label>True north correction in degrees (leave empty for magnetic north)</label><input data-declination type="number" step="0.1" value="${esc(D.info.declination)}"></div>`;
}
/* VD-01: North is never confirmed from the start value alone. The person first says how they know it.
   Nothing is chosen for them, because this is a fact only they can confirm. */
const NORTH_FROM = { compass: "compass readings at the main door", plan: "the North arrow on the plan", hand: "a direction set by hand" };
function northQuestion() {
  const choice = (key, text) => `<label class="check"><input type="radio" name="northfrom" data-northfrom="${key}"${D.northFrom === key ? " checked" : ""}> ${text}</label>`;
  return `<p><b>How do you know North?</b></p>${choice("compass", "Compass readings at the main door (below)")}${choice("plan", "My plan has a North arrow (set it by hand below)")}${choice("hand", "I already know it (set it by hand below)")}`;
}
/* why "Confirm North" cannot be pressed yet, "" when it can. A drawing confirmed earlier stays confirmed. */
function northGap() {
  if (D.mapped) return "";
  if (!NORTH_FROM[D.northFrom]) return "First choose how you know North.";
  if (D.northFrom !== "compass") return "";
  const c = compassState();
  if (c.door.why) return c.door.why;
  return c.top === null ? "Type a compass reading on both sides, A and B." : "";
}
function showCompass() {
  const box = document.querySelector("#compassResult"); if (box) box.innerHTML = compassResult();
  const gap = northGap(), button = document.querySelector("#side button[data-mapped]"), why = document.querySelector("#northGap");
  if (button) button.disabled = !!gap;
  if (why) why.textContent = gap;
}
function takeReading(which, value) {
  const key = which.startsWith("in") ? "readings" : "readingsOut", list = [...(D.info[key] || ["", "", ""])];
  list[+which.slice(-1)] = value; /* round 27: one transactNow: a reading that cannot be saved is not kept */
  transactNow("This reading", () => { D.info[key] = list; if (D.northFrom === "compass" && compassState().facing === null) D.mapped = false; /* readings rubbed out: the compass no longer says where North is */ }); showCompass();
}
/* when a field is left: turn the drawing to match */
function useCompass() {
  /* VD-01: compass readings move North only when the compass is the chosen source, so the report cannot name one source for another's value. A drawing confirmed before the question existed works as before. */
  if (D.northFrom !== "compass" && !(D.mapped && !D.northFrom)) return;
  const c = compassState();
  if (c.top !== null && Math.abs(c.top - D.north) > .05) setNorth(c.top);
}
/* VD-01: the readings may have been typed before the main door was marked, so they are applied again when step 6 opens and on "Confirm North" */
function applyCompass() {
  if (D.northFrom !== "compass" || readOnly || photoBusy) return;
  if (!D.mapped || D.northFloor === D.fid) useCompass();
}
/* VD-01: a North confirmed from the compass is no longer confirmed once the main door it was worked out from has moved or gone.
   Only on the floor where it was confirmed: other floors have their own doors. */
function dropStaleNorth() {
  if (!D.mapped || D.northFrom !== "compass" || D.northFloor !== D.fid) return;
  const top = compassState().top;
  if (top === null || Math.abs((top - D.north + 540) % 360 - 180) > .1) D.mapped = false;
}
function compassText() {
  const c = compassState(), list = k => esc((D.info[k] || []).filter(v => v !== "").join(", ")) || "not recorded";
  return `Compass at the main entrance. Facing in: ${list("readings")} (average ${deg(c.a)}). Facing out: ${list("readingsOut")} (average ${deg(c.b)}).${c.facing === null ? "" : ` Into the house: ${deg(c.facing)}; A and B off by ${deg(c.gap)}.`}${c.fix ? ` True north correction ${c.fix}°.` : ""}`;
}

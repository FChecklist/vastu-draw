/* Vastu Draw: "Edit plan" on every step.
   Project VDRW. Version 1.1.0. Change CHG-VDRW-20261214-001. Date 14 Dec 2026.
   Purpose: let the user move, add and delete walls, doors, windows and items at any step, with a finger on a phone or the
   mouse on a laptop (owner-approved design DEC-PORT-021, Phase 1).
   How it fits: app.js keeps the drawing, the undo list and the pointer code. It asks this file (only when it is loaded) what to do
   while the Edit plan switch is on. This file adds things; it does not replace the old step tools. Loaded after compare.js,
   because it uses locked() (the "Before is protected" rule). */

const EDIT_HINT = "Edit plan is on: drag a wall, door, window or item to move it. Tap to select it, then use Delete. Tap Done or Finish wall when finished.";
const EDIT_TOOLS = [["move", ICON("hand") + "Move"], ["wall", ICON("pencil") + "Wall"], ["door", ICON("door") + "Door"], ["window", ICON("window") + "Window"]];
const BEFORE_MSG = "Before is protected. Choose Suggested.";

/* Walls, doors and windows are part of "Before", so they are protected together with the items.
   Returns true (and says why) when the change must not happen. */
function wallsLocked() {
  if (typeof locked === "function" && locked()) { toast(BEFORE_MSG); return true; }
  return false;
}

/* ---- the buttons ---- */
/* the switch is first on every step; while it is on, the edit tools replace the step's own tools */
function editBar(stepTools) {
  const sw = `<button data-edit class="${editing ? "sel" : ""}" aria-pressed="${editing}">✎ Edit plan</button>`;
  /* VDRW 1.3.1: on Trace walls, Wall, Move and Delete come first so they are on the screen; the switch follows them */
  if (!editing) return stepNo === 1 ? stepTools.replace('<button class="primary" data-pickfile>', sw + '<button class="primary" data-pickfile>') : sw + stepTools;
  const [move, wall, door, win] = EDIT_TOOLS.map(([k, l]) => `<button data-etool="${k}" class="${etool === k ? "sel" : ""}">${l}</button>`);
  const add = `<select data-eadd aria-label="Add an item"><option value="">＋ Add item…</option>${Object.entries(ITEMS).map(([g, list]) => `<optgroup label="${esc(g)}">${Object.keys(list).map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join("")}</optgroup>`).join("")}</select>`;
  const keep = stepNo === 1 ? `<button data-pickfile>Upload</button><input data-upload type="file" hidden>${D.photo ? `<button data-hidephoto>${showPhoto ? "Hide" : "Show"} photo</button>` : ""}` : "";
  return sw + move + wall + `<button data-edel>${ICON("bin")}Delete</button>` + door + win + add + `<button data-eundo>↶ Undo</button>` + keep;
}
/* what is selected, and what can be done with it (shown at the top of the side panel) */
function editPanel() {
  if (!editing) return "";
  const w = sel?.t === "wall" && P().walls.find(x => x.id === sel.id), op = sel?.t === "op" && D.openings.find(o => o.id === sel.id), it = sel?.t === "item" && D.items.find(x => x.id === sel.id);
  let what = "Nothing selected. Tap a wall, door, window or item.", extra = "";
  const nd = sel?.t === "node" && P().nodes.find(n => n.id === sel.id);
  /* VDRW 1.2.1 (CHG-VDRW-20261223-001): phones only, so there are no arrow keys to mention (they were in laptop.js, no longer loaded) */
  if (nd) what = `Selected: corner C${P().nodes.indexOf(nd) + 1}. Drag it to move it.`;
  if (w) what = `Selected: wall ${wallNo(w.id)}. Drag it to move it. Drag a round end to move one corner.`;
  if (op) { what = `Selected: ${label(op)} (${op.type}). Drag it along the wall.`; if (op.type === "door") extra = `<button data-main class="${op.main ? "sel" : ""}">Main door</button>`; }
  if (it) { what = `Selected: O${+it.no} ${esc(it.name)}. Drag it to move it, a square corner to resize it, or the round dot to turn it.`; extra = `<button data-turn>⟳ Rotate</button><button data-copy>⧉ Copy</button>`; }
  if (start) extra += `<button data-finish class="primary">Finish wall</button>`;
  return `<div class="editbox"><b>Edit plan</b><p>${what}</p><div class="row">${extra}<button data-edel ${sel && sel.t !== "node" ? "" : "disabled"}>${ICON("bin")}Delete</button><button data-done class="primary">✓ Done</button></div></div>`;
}

/* ---- VD-03: resize and turn by finger ---- */
const SPIN = 34; /* how far above the item the turn dot sits, in screen units */
const local = (it, p) => { const a = -it.rot * Math.PI / 180, dx = p.x - it.x, dy = p.y - it.y; return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) }; };
/* which handle of the selected item is under the finger: "spin", "size" or none. The middle of the item always stays for moving. */
function itemHandle(p) {
  const it = sel?.t === "item" && D.items.find(x => x.id === sel.id); if (!it) return null;
  const k = 1 / scale(), w = it.l * D.perFt / 2, h = it.w * D.perFt / 2, q = local(it, p), reach = 22 * k;
  if (Math.hypot(q.x, q.y + h + SPIN * k) <= reach) return { it, kind: "spin" };
  if (Math.abs(q.x) < w / 2 && Math.abs(q.y) < h / 2) return null;
  return Math.hypot(Math.abs(q.x) - w, Math.abs(q.y) - h) <= reach ? { it, kind: "size" } : null;
}

/* ---- handles: round dots on the selected thing, so it is clear what a drag will move ---- */
function editHandles(k) {
  let s = "";
  const dotAt = (q, r) => `<circle cx="${q.x}" cy="${q.y}" r="${r * k}" fill="#c8650a" stroke="#fff" stroke-width="${2 * k}"/>`;
  if (sel?.t === "node") { const n = P().nodes.find(x => x.id === sel.id); if (n) s += dotAt(n, 10); }
  if (sel?.t === "wall") { const w = P().walls.find(x => x.id === sel.id); if (w) s += dotAt(E.node(P(), w.a), 10) + dotAt(E.node(P(), w.b), 10); }
  if (sel?.t === "op") { const q = (o => o && E.openingPoint(P(), o))(D.openings.find(o => o.id === sel.id)); if (q) s += dotAt(q, 11); }
  if (sel?.t === "item") {
    const it = D.items.find(x => x.id === sel.id);
    if (it) { const w = it.l * D.perFt / 2, h = it.w * D.perFt / 2, z = 7 * k;
      /* VD-03: square corners resize, the round dot above the item turns it, and the size is written under it */
      s += `<g transform="translate(${it.x} ${it.y}) rotate(${+it.rot})"><line x1="0" y1="${-h}" x2="0" y2="${-h - SPIN * k}" stroke="#c8650a" stroke-width="${2 * k}"/><circle data-spin cx="0" cy="${-h - SPIN * k}" r="${11 * k}" fill="#fff" stroke="#c8650a" stroke-width="${3 * k}"/>${[[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => `<rect x="${x - z}" y="${y - z}" width="${2 * z}" height="${2 * z}" fill="#c8650a" stroke="#fff" stroke-width="${k}"/>`).join("")}</g>`;
      s += `<text data-itemsize x="${it.x}" y="${it.y + Math.hypot(w, h) + 18 * k}" font-size="${14 * k}" text-anchor="middle" fill="#14213d" stroke="#fff" stroke-width="${3 * k}" paint-order="stroke">${esc(ft(it.l * D.perFt) + " × " + ft(it.w * D.perFt))}</text>`; }
  }
  return s;
}

/* ---- a tap while Edit plan is on ---- */
function editTap(p) {
  if (placing) { /* an item chosen from "Add item", or from step 4 */
    if (locked()) { placing = null; toast(BEFORE_MSG); return; }
    const name = placing, [l, w, colour] = SPEC[name]; placing = null;
    change(() => { const it = { id: newId(), no: D.nextNo.o++, name, x: p.x, y: p.y, l, w, h: 3, rot: 0, face: null, colour, note: "" }; D.items.push(it); sel = { t: "item", id: it.id }; });
    return;
  }
  if (etool === "wall") { /* tap, tap: first tap sets the start, second tap the end (same as step 2) */
    if (wallsLocked()) return;
    p = guided(p);
    if (!start) { start = E.snap(P(), p, tol()); return; }
    if (roBlock() || photoBusy) return;   /* round 29: nothing is drawn while changes are refused or the photos are busy */
    const before = snapshot(), closing = E.snap(P(), p, tol()).node && P().walls.length > 1, end = addWall(start, p);
    const saved = commit(before);          /* a refused wall is taken back by commit; the start point is then not kept */
    start = !saved || !end || closing ? null : { x: end.x, y: end.y };
    return;
  }
  if (etool === "door" || etool === "window") {
    if (wallsLocked()) return;
    const w = wallAt(p); if (!w) { sel = null; toast("Tap on a wall"); return; }
    change(() => { const door = etool === "door", o = { id: newId(), type: etool, no: D.nextNo[door ? "d" : "w"]++, wall: w.wall.id, t: Math.min(.98, Math.max(.02, w.t)), width: door ? 3 : 4, height: door ? 7 : 4, main: door && !D.openings.some(x => x.main) }; D.openings.push(o); sel = { t: "op", id: o.id }; });
    return;
  }
  /* select: the top thing wins (door/window, then item, then wall) */
  const op = openingAt(p), it = !op && itemAt(p), nd = !op && !it && nearestNode(p, reachPlan(1.5)), w = !op && !it && !nd && wallAt(p);
  sel = op ? { t: "op", id: op.id } : it ? { t: "item", id: it.id } : nd ? { t: "node", id: nd.id } : w ? { t: "wall", id: w.wall.id } : null;
}

/* ---- the start of a drag: what is under the finger? Order: end of the selected wall, door/window, item, corner, wall ---- */
function editGrab(p) {
  if (placing || etool !== "move") return null; /* adding something: a drag must not move other things */
  const before = snapshot(), reach = reachPlan(1.5);
  const mine = n => ({ node: n.id, before });
  if (sel?.t === "wall") {
    const w = P().walls.find(x => x.id === sel.id);
    for (const id of w ? [w.a, w.b] : []) { const n = E.node(P(), id); if (E.dist(n, p) <= reach) return wallsLockedQuiet() ? { edit: "locked", before } : mine(n); }
  }
  const hand = itemHandle(p);
  if (hand) return locked() ? { edit: "locked", before } : { edit: hand.kind, id: hand.it.id, max: Math.max(60, hand.it.l, hand.it.w), before }; /* a side already longer than 60 ft is not cut short */
  const op = openingAt(p);
  if (op) { if (wallsLockedQuiet()) return { edit: "locked", before }; sel = { t: "op", id: op.id }; return { edit: "op", op: op.id, before }; }
  const it = itemAt(p);
  if (it) { if (locked()) return { edit: "locked", before }; return { item: it.id, dx: it.x - p.x, dy: it.y - p.y, before }; }
  const n = nearestNode(p, reach);
  if (n) return wallsLockedQuiet() ? { edit: "locked", before } : mine(n);
  const w = wallAt(p);
  if (w) {
    if (wallsLockedQuiet()) return { edit: "locked", before };
    const a = E.node(P(), w.wall.a), b = E.node(P(), w.wall.b);
    sel = { t: "wall", id: w.wall.id };
    return { edit: "wall", wall: w.wall.id, na: a.id, nb: b.id, from: p, start: { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } }, before };
  }
  return null;
}
/* same test as wallsLocked(), but without the message (the message is said once, when the finger really moves) */
const wallsLockedQuiet = () => typeof locked === "function" && locked();

/* while dragging: only the numbers change; app.js redraws */
function editDrag(drag, p) {
  if (drag.edit === "locked") { if (!drag.said) { drag.said = true; toast(BEFORE_MSG); } return; }
  if (drag.edit === "size" || drag.edit === "spin") { /* VD-03: the centre stays where it is */
    const it = D.items.find(x => x.id === drag.id); if (!it) return;
    if (drag.edit === "size") { const q = local(it, p), side = v => Math.min(drag.max, Math.max(.5, Math.round(Math.abs(v) * 2 / D.perFt * 4) / 4)); it.l = side(q.x); it.w = side(q.y); }
    else it.rot = ((Math.round((Math.atan2(p.y - it.y, p.x - it.x) * 180 / Math.PI + 90) / 5) * 5) % 360 + 360) % 360;
    sel = { t: "item", id: it.id };
  }
  else if (drag.edit === "wall") { E.moveWall(P(), drag.wall, drag.start, p.x - drag.from.x, p.y - drag.from.y); sel = { t: "wall", id: drag.wall }; }
  else if (drag.edit === "op") { const o = D.openings.find(x => x.id === drag.op); if (o) E.slideOpening(P(), o, p, tol()); sel = { t: "op", id: drag.op }; }
}
/* when the finger lifts: a moved wall joins any corner it was dropped on (doors and windows stay on their walls) */
function editDrop(drag) {
  /* a wall's own two ends never join each other (a short wall would vanish); each end may join a different corner */
  if (drag.edit === "wall") walls(() => {
    safeMerge(drag.na, [drag.nb]); /* safeMerge refuses a join that would remove another wall */
    const w = P().walls.find(x => x.id === drag.wall);
    if (w) safeMerge(drag.nb, [w.a === drag.nb ? w.b : w.a]);
  });
}
/* how many pairs of walls cross each other (a moved wall does not cut the walls it crosses, so say so) */
function crossings(plan) {
  let n = 0; const w = plan.walls;
  for (let i = 0; i < w.length; i++) for (let j = i + 1; j < w.length; j++) {
    if ([w[i].a, w[i].b].some(x => x === w[j].a || x === w[j].b)) continue;
    if (E.cross(E.node(plan, w[i].a), E.node(plan, w[i].b), E.node(plan, w[j].a), E.node(plan, w[j].b))) n++;
  }
  return n;
}
function editCheck(drag) {
  if (!lastChangeOk) return; /* round 28: no crossing warning after a change that was not saved */
  if (!(drag.node || drag.edit === "wall")) return;
  if (crossings(P()) > crossings(JSON.parse(drag.before).plan)) toast("Two walls now cross. Rooms may be wrong. Undo, or move one wall.");
}

/* ---- delete and nudge ---- */
function editDelete() {
  if (photoBusy) { toast(BUSY_MSG); return; }
  if (!sel || sel.t === "node") return; /* a corner is moved, not deleted */
  if (sel.t === "item") { if (locked()) { toast(BEFORE_MSG); return; } const id = sel.id; change(() => { D.items = D.items.filter(x => x.id !== id); sel = null; }); return; }
  if (wallsLocked()) return;
  if (sel.t === "wall") {
    const id = sel.id, gone = D.openings.filter(o => o.wall === id).length;
    const saved = change(() => { E.deleteWall(P(), id); D.openings = D.openings.filter(o => o.wall !== id); sel = null; });
    if (saved && gone) toast(`Wall deleted with ${gone} door or window${gone > 1 ? "s" : ""}. Undo brings them back.`);
  }
  else if (sel.t === "op") { const id = sel.id; change(() => { D.openings = D.openings.filter(o => o.id !== id); sel = null; }); }
}
/* arrow keys on a selected wall (0.25 ft, Shift 1 ft) or door/window (1 %, Shift 5 %): see laptop.js (not loaded since 1.2.1, phones only) */
function editNudge(dir, big) {
  if (photoBusy) { toast(BUSY_MSG); return; }
  if (wallsLocked()) return;
  if (sel?.t === "node") {
    const n = P().nodes.find(x => x.id === sel.id); if (!n) return;
    const by = D.perFt * (big ? 1 : .25), b4 = snapshot();
    change(() => E.moveNode(P(), n.id, { x: n.x + dir[0] * by, y: n.y + dir[1] * by }));
    editCheck({ node: n.id, before: b4 });
  } else if (sel?.t === "wall") {
    const w = P().walls.find(x => x.id === sel.id); if (!w) return;
    const a = E.node(P(), w.a), b = E.node(P(), w.b), by = D.perFt * (big ? 1 : .25);
    const b4 = snapshot();
    change(() => E.moveWall(P(), w.id, { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } }, dir[0] * by, dir[1] * by));
    editCheck({ edit: "wall", before: b4 }); /* same crossing warning as a drag */
  } else if (sel?.t === "op") {
    const o = D.openings.find(x => x.id === sel.id); if (!o) return;
    change(() => { o.t = Math.min(.98, Math.max(.02, o.t + (dir[0] + dir[1]) * (big ? .05 : .01))); });
  }
}

/* ---- "Centre moved, re-confirm?" (shown after an edit really moved a confirmed centre) ---- */
const centreNote = document.querySelector("#centreNote");
if (centreNote) centreNote.innerHTML = `<span id="cnText">Centre moved, re-confirm?</span> <button data-cn="confirm" class="primary">Re-confirm</button> <button data-cn="undo">Undo</button> <button data-cn="hide" aria-label="Hide">✕</button>`;
function showCentreNote() {
  if (!centreNote) return;
  const show = !!centreNotice && !D.confirmed && !!centre(rooms()); /* stays until Re-confirm, Undo or the cross */
  if (show) { const t = document.querySelector("#cnText"), w = "Centre moved" + (centreNotice.d != null ? " by " + ft(centreNotice.d) : "") + ", re-confirm?"; if (t.textContent !== w) t.textContent = w; }
  if (centreNote.hidden === show) centreNote.hidden = !show;
}

/* ---- clicks on the edit buttons ---- */
document.addEventListener("click", e => {
  const t = e.target.closest("button"); if (!t) return;
  const d = t.dataset;
  if ("edit" in d) {
    editing = !editing; etool = "move"; start = hover = placing = null;
    draw(); if (stepNo === 5 || stepNo === 7) fit(); /* the chakra and chart steps switch to the flat plan: fit it */
  } else if (d.etool) { etool = d.etool; start = hover = placing = null; draw(); }
  else if ("busyreload" in d || "foreignreload" in d) location.reload();
  else if ("backupdownload" in d) downloadBackups();
  else if ("backupdelete" in d) { if (roBlock()) return; if (confirm("Delete the kept copies of unreadable saved drawings on this device" + (damagedBlob !== null ? ", and the saved drawing this page found unreadable (it is still the one stored)" : "") + "? A drawing that another window saved is never deleted. This cannot be undone.")) { if (deleteBackups()) toast("The kept copy was deleted."); /* deleteBackups says so itself when a copy is still there */ } } /* the "still saving" notice: the way out if a photo step hangs */
  else if ("pickfile" in d) t.nextElementSibling?.click(); /* a real button, so the keyboard can open the file chooser */
  else if ("finish" in d) { start = hover = null; draw(); }
  else if ("edel" in d) editDelete();
  else if ("eundo" in d) travel(past, future);
  else if (d.cn === "confirm") { if (photoBusy) { toast(BUSY_MSG); return; } if (change(() => { D.confirmed = true; })) centreNotice = false; /* round 29: the note goes only when the confirmation was saved */ }
  else if (d.cn === "undo") travel(past, future);
  else if (d.cn === "hide") { centreNotice = false; draw(); }
});
/* "Add item…": choose an item, then tap the plan to place it */
document.addEventListener("change", e => {
  const t = e.target; if (t.dataset?.eadd === undefined || !t.value) return;
  placing = t.value; sel = null; t.blur(); draw(); toast("Now tap the plan to place it");
});

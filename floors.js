/* Several floors in one drawing, and "what to check": this floor, chosen rooms, or the whole building.
   Uses the globals of app.js; every function here is called only after app.js has loaded.
   Project VDRW. Version 1.2.0. Change CHG-VDRW-20261217-001, 17 Dec 2026: the Astro caption in a per-floor report page only. */
const LEVELS = ["Basement", "Ground", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th"];
/* what belongs to one floor; the open floor lives in D itself, the others in D.floors */
const FLOORKEYS = ["fid", "plan", "openings", "items", "nextNo", "perFt", "measured", "photo", "guides", "printed", "leaveOut", "confirmed", "anchor", "picks", "marks", "stage", "other", "centreAt", "wallsSuggested", "flow"];
/* numbers must be numbers, and no text may start a tag */
const NUMBERS = new Set(["id", "no", "x", "y", "l", "w", "h", "rot", "t", "width", "height", "north", "perFt", "next", "wall", "a", "b", "d", "o", "face", "anchor"]);
function safe(v, key) {
  if (Array.isArray(v)) return v.map(x => safe(x, key === "picks" ? "id" : ""));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k.replace(/[<>"'&`]/g, ""), safe(x, k)]));
  if (NUMBERS.has(key) && v !== null) return Number.isFinite(+v) ? +v : 0;
  if (typeof v !== "string") return v;
  if (key === "fid") return v.replace(/[^\w-]/g, "");
  return key === "src" ? v : v.replace(/</g, "\u2039");
}
function normalize(d) { d = safe(d, ""); if (!(d.perFt >= .01)) d.perFt = 20; d.fid ||= "f1"; d.floors ||= []; d.scope ||= "floor"; d.picks ||= []; d.marks ||= {}; d.stage ||= "before"; d.other ||= {}; d.buildingBy ||= "all"; return d; }
const floorData = () => ({ ...Object.fromEntries(FLOORKEYS.map(k => [k, D[k]])), floor: D.info.floor });
const level = f => { const i = LEVELS.indexOf(f.floor); return i < 0 ? LEVELS.length : i; };
const allFloors = () => [floorData(), ...D.floors].sort((a, b) => level(a) - level(b));
const floorPhotos = (fid = D.fid) => photos.filter(p => (p.floor || "f1") === fid);

function openFloor(f) {
  forgetDrag(); /* the open floor is replaced: a drag that began on the old one is dropped */
  for (const k of FLOORKEYS) D[k] = f[k];
  D.info.floor = f.floor;
}
function switchFloor(fid) {
  if (readOnly) return toast(RO_MSG);
  if (photoBusy) return toast("One moment: the photos are being changed.");
  if (typeof dragging === "function" && dragging()) return toast("Finish the move you are making first.");
  const next = D.floors.find(f => f.fid === fid);
  if (!next) return;
  /* round 26: one transact: if the save fails, the floors, the drawing and the Undo lists go back as they were */
  transactNow("Switching floor", () => {
    D.floors = D.floors.filter(f => f !== next).concat(floorData());
    openFloor(next);
    past = []; future = []; showPhoto = true;
  });
  go(stepNo);
}
function addFloor(copy, wanted) {
  if (readOnly) return toast(RO_MSG);
  if (photoBusy) return toast("One moment: the photos are being changed.");
  if (dragging()) return toast("Finish the move you are making first.");
  const used = new Set(allFloors().map(f => f.floor));
  const top = Math.max(...allFloors().map(level));
  const name = (!used.has(wanted) && wanted) || LEVELS.find((n, i) => i > top && !used.has(n)) || LEVELS.find(n => !used.has(n));
  if (!name) return toast("All floor names are used");
  const from = copy ? JSON.parse(JSON.stringify(floorData())) : fresh();
  const next = { ...Object.fromEntries(FLOORKEYS.map(k => [k, from[k]])), fid: "f" + Date.now().toString(36), floor: name, confirmed: false };
  next.picks ||= []; next.marks ||= {}; next.stage ||= "before"; next.other ||= {};
  /* round 26: one transact: a floor that cannot be saved is not added, and nothing else changes */
  if (!transactNow("Adding this floor", () => {
    D.floors.push(floorData());
    openFloor(next);
    past = []; future = [];
  })) return;
  go(copy ? stepNo : wanted ? 0 : 1);
  toast(copy ? `${name} floor added as a copy` : `${name} floor added. Upload its plan or draw it.`);
}
async function removeFloor() {
  if (readOnly) return toast(RO_MSG);
  if (dragging()) return toast("Finish the move you are making first.");
  if (photoBusy) return toast(BUSY_MSG);
  if (!D.floors.length || !confirm(`Delete the ${D.info.floor} floor, with its drawing and photos?`)) return;
  const tok = busyOn(); /* taken at once: no floor or stage switching, Undo or edits until this is done */
  const open = D.fid, next = D.floors[D.floors.length - 1]; /* the floor to remove and the floor to show afterwards, noted now */
  if (D.floors.indexOf(next) < 0) { busyOff(tok); return toast("The floors changed, so nothing was removed."); } /* checked BEFORE any photo is deleted */
  try {
    /* round 26: the photos of the floor, the floor itself and the saved drawing are ONE transact: if the save fails, all of it goes back */
    await transact("Removing this floor", async () => {
      await photoStore.apply(() => { if (D.fid !== open) throw Object.assign(new Error("moved"), { userMessage: "The open floor changed, so nothing was removed." }); return floorPhotos().map(p => ({ op: "delete", id: p.id })); });
      const at = D.floors.indexOf(next);
      if (at < 0) throw Object.assign(new Error("moved"), { userMessage: "The floors changed while the photos were being removed, so nothing was removed." });
      D.floors.splice(at, 1); openFloor(next);
      past = []; future = [];
    });
  } finally { busyOff(tok); }
  go(0);
}
/* run something as if another floor were open */
function onFloor(f, work) {
  const keep = D, picked = sel;
  /* every floor is seen at the stage that is open now */
  const want = keep.stage || "before", all = { ...f.other, [f.stage || "before"]: { items: f.items, marks: f.marks } };
  const at = all[want] || (want === "after" && all.suggested) || all.before || { items: f.items, marks: f.marks };
  D = { ...keep, centreAt: undefined, wallsSuggested: undefined, ...f, ...at, stage: want, info: { ...keep.info, floor: f.floor } }; sel = null;
  try { return work(); } finally { D = keep; sel = picked; }
}
function floorBar() {
  if (!D.floors.length) return "";
  return `<div class="row floors"><b>Floor:</b>${allFloors().map(f => `<button data-floor="${esc(f.fid)}" class="${f.fid === D.fid ? "sel" : ""}">${esc(f.floor)}</button>`).join("")}</div>`;
}
const floorTools = () => `<div class="row"><button data-addfloor>+ Add floor</button><button data-addfloor="copy">+ Copy this floor</button>${D.floors.length ? `<button data-delfloor>${ICON("bin")}Delete this floor</button>` : ""}</div>`;
function anchorPanel() {
  if (!D.floors.length) return "";
  return `<label>Common point of the building: choose the same real corner (a staircase or lift corner) on every floor</label><select data-anchor><option value="">Not chosen</option>${P().nodes.map((n, i) => `<option value="${n.id}"${D.anchor === n.id ? " selected" : ""}>C${i + 1}</option>`).join("")}</select>`;
}

/* ---- rooms chosen to be checked together ---- */
const roomAt = (q, r) => r.filter(f => E.inside(q, f.pts)).sort((a, b) => a.area - b.area)[0];
/* a point that belongs to this room and to no room inside it */
function pointIn(f, r) {
  const P = f.pts, tries = [f.centre];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], c = P[(i + 2) % P.length];
    tries.push({ x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 });
    for (const t of [0.05, 0.2]) tries.push({ x: b.x + (f.centre.x - b.x) * t, y: b.y + (f.centre.y - b.y) * t });
  }
  const q = tries.find(q => roomAt(q, r) === f) || f.centre;
  return { x: q.x, y: q.y };
}
const chosenRooms = r => { const hit = new Set(D.picks.map(q => roomAt(q, r))); return r.filter(f => hit.has(f)); };
function pickRoom(i, on) {
  const r = rooms(), now = new Set(chosenRooms(r));
  on ? now.add(r[i]) : now.delete(r[i]);
  D.picks = r.filter(f => now.has(f)).map(f => pointIn(f, r));
}
const onOutline = (q, faces) => faces.some(f => f.pts.some((a, i) => {
  const b = f.pts[(i + 1) % f.pts.length], dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L));
  return Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy) < D.perFt * 0.2;
}));

/* ---- a "view": everything the chakra, entrances, chart and report need ---- */
const doorList = () => doors().map(o => ({ label: label(o), main: o.main, wall: wallNo(o.wall), q: E.openingPoint(P(), o), floor: D.info.floor }));
const itemList = () => D.items.map(it => ({ ...it, q: { x: it.x, y: it.y }, floor: D.info.floor }));

function floorView() {
  const r = rooms();
  return { mode: "floor", title: D.info.floor + " floor", faces: r, sk: skip, c: centre(r), pts: P().nodes, pf: D.perFt, ready: ready(),
    doors: doorList(), items: itemList(), layer: (k, names) => planSvg(r, k, { faint: true, names }) };
}
function roomsView(chosen, r = rooms()) {
  const sk = f => !chosen.includes(f);
  const inside = q => chosen.some(f => E.inside(q, f.pts)) && !r.some(o => sk(o) && chosen.includes(o.within) && E.inside(q, o.pts));
  return { mode: "rooms", title: chosen.map(f => roomName(f, r.indexOf(f))).join(" + "), faces: r, sk, c: chosen.length ? E.gravity(r, sk) : null,
    pts: chosen.flatMap(f => f.pts), pf: D.perFt, ready: ready(), why: "Tick the rooms to check.",
    doors: doorList().filter(d => onOutline(d.q, chosen)), items: itemList().filter(it => inside(it.q)),
    layer: (k, names) => planSvg(r, k, { faint: true, names: names && chosen.length > 1, only: chosen }) };
}
function buildingView() {
  const floors = allFloors(), base = floors.find(f => f.floor === "Ground") || floors[0], many = floors.length > 1;
  const anchor = f => (many && f.anchor && E.node(f.plan, f.anchor)) || null;
  const problems = [];
  for (const f of floors) {
    if (!onFloor(f, () => rooms().length)) problems.push(f.wallsSuggested ? `${f.floor} floor: confirm its walls (step 2)` : `${f.floor} floor: close its outer walls (step 2)`);
    else if (many && !anchor(f)) problems.push(`${f.floor} floor: choose its common point (step ${stepNum(4)})`);
  }
  const view = { mode: "building", title: "Whole building (" + floors.map(f => f.floor).join(", ") + ")", faces: [], sk: f => f.out, c: null, pts: [], pf: base.perFt,
    ready: false, why: problems.join(". "), doors: [], items: [], layer: () => "" };
  if (problems.length) return view;
  const zero = { x: 0, y: 0 }, b = anchor(base) || zero, layers = [];
  let groundFaces = [];
  const byHand = []; /* floors whose centre the user placed: how far it is from the automatic one */
  for (const f of floors) onFloor(f, () => {
    const a = anchor(f) || zero, s = base.perFt / f.perFt;
    const move = q => ({ x: (q.x - a.x) * s + b.x, y: (q.y - a.y) * s + b.y });
    const r = rooms(), made = new Map(r.map(face => [face, { ...face, pts: face.pts.map(move), centre: move(face.centre), area: face.area * s * s, net: face.net * s * s, out: skip(face) }]));
    for (const [face, copy] of made) copy.within = face.within ? made.get(face.within) : face.within;
    view.faces.push(...made.values());
    if (f.centreAt) {
      const auto = E.gravity([...made.values()], view.sk), q = move(f.centreAt);
      if (auto) byHand.push({ fid: f.fid, x: (q.x - auto.x) * auto.area, y: (q.y - auto.y) * auto.area });
    }
    if (f.fid === base.fid) groundFaces = [...made.values()];
    view.pts.push(...P().nodes.map(move));
    view.doors.push(...doorList().map(d => ({ ...d, q: move(d.q) })));
    view.items.push(...itemList().map(it => ({ ...it, q: move(it.q) })));
    layers.push(k => onFloor(f, () => `<g transform="translate(${b.x} ${b.y}) scale(${s}) translate(${-a.x} ${-a.y})">${planSvg(rooms(), k / s, { faint: true, names: false })}</g>`));
  });
  view.c = E.gravity(D.buildingBy === "ground" ? groundFaces : view.faces, view.sk);
  /* the building centre is the area-weighted average of the floor centres, so a hand-placed floor centre moves it by its share; with none, nothing changes */
  if (view.c) for (const h of byHand) if (D.buildingBy !== "ground" || h.fid === base.fid) view.c = { x: view.c.x + h.x / view.c.area, y: view.c.y + h.y / view.c.area, area: view.c.area };
  view.ready = !!(D.mapped && floors.every(f => f.confirmed));
  /* the lowest floor is drawn last, so its items stay clear */
  view.layer = k => layers.slice().reverse().map(draw => draw(k)).join("");
  return view;
}
function scopeView() {
  if (D.scope === "building") return buildingView();
  if (D.scope === "rooms") { const r = rooms(); return roomsView(chosenRooms(r), r); }
  return floorView();
}
const roomTicks = r => { const on = chosenRooms(r); return r.map((f, i) => `<label class="check"><input type="checkbox" data-pick="${i}" ${on.includes(f) ? "checked" : ""}> Include ${esc(roomName(f, i))}</label>`).join(""); };
function scopeBar(v) {
  let s = `<label>What to check</label><div class="row">${[["floor", "This floor"], ["rooms", "Chosen rooms"], ["building", "Whole building"]].map(([k, l]) => `<button data-scope="${k}" class="${D.scope === k ? "sel" : ""}">${l}</button>`).join("")}</div>`;
  if (D.scope === "rooms") s += roomTicks(rooms());
  if (D.scope === "building") {
    if (!D.floors.length) s += `<p>This drawing has one floor. Add floors in step 1.</p>`;
    else s += `<label>Building centre taken from</label><select data-by><option value="all"${D.buildingBy === "all" ? " selected" : ""}>All floors added together</option><option value="ground"${D.buildingBy === "ground" ? " selected" : ""}>Ground floor only</option></select>`;
  }
  if (!v.c) s += `<p class="warn">${esc(v.why || "Close the outer walls first.")}</p>`;
  return s + "<hr>";
}
/* one page of the report for a room, rooms together, or the building */
function reportPage(v, heading) {
  if (!v.c) return `<h3 class="page">${esc(heading)}</h3><p>${esc(v.why || "Not closed yet.")}</p>`;
  const chakra = chakraSvg(v, 800, false), chart = chartSvg(v.faces, v.c, v.sk), area = Math.round(v.c.area / v.pf / v.pf);
  if (!v.ready) return `<h3 class="page">${esc(heading)}</h3><p>Counted area ${area} sq ft. Directions need the centre (step ${stepNum(4)}, on every floor used) and North (step ${stepNum(5)}) confirmed.</p>`;
  return `<h3 class="page">${esc(heading)}</h3><p>${esc(v.title)} · counted area ${area} sq ft</p><svg viewBox="${chakra.box}">${chakra.body}</svg>${astroOn()?`<p>${esc(Astro.SOURCE)}</p>${astroLegend()}`:""}
    <h4>Doors</h4>${doorTable(v)}<h4>Items</h4>${itemTable(v)}<h4>Area by direction</h4><svg viewBox="0 0 750 360">${chart.body}</svg>${zoneTable(chart, v.pf)}`;
}
function extraPages() {
  const r = rooms(), chosen = chosenRooms(r);
  let s = "";
  if (D.roomPages) (chosen.length ? chosen : r).forEach(f => { s += reportPage(roomsView([f], r), "Room " + roomName(f, r.indexOf(f))); });
  if (chosen.length > 1) s += reportPage(roomsView(chosen, r), "Chosen rooms together");
  if (D.floors.length) s += reportPage(buildingView(), "Whole building");
  return s;
}

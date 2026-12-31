/* Project VDRW. Unreleased (after 1.5.2). Change CHG-VDRW-20261231-002. Date 2026-12-31.
   Purpose: the step by step way of tracing one floor, approved by the owner on 31 Dec 2026:
     2 mark the corners of the outer wall, 3 trace that wall with a finger (doors, windows, gates), 4 open areas without
     a ceiling, 5 stairs, 6 lift, 7 onwards the rooms, one at a time. Then the existing steps (items, centre, North ...).
   How it fits: it lives on the drawing screen (internal step 1) while D.flow is set and not "done". app.js hands it the
   finger (grab, move, drop, tap), Back and Next. It only ADDS walls, room names, doors and windows to the drawing, so the
   centre, areas and directions are worked out by the same rules as before. A shape that would change the outer wall's
   area is refused. Room names are worked out from the record of what was traced, never carried from space to space (see
   "names" below), so what is outside the outer wall is never house. A drawing without D.flow (an older one) is never
   touched by this file. */
const Flow = (() => {
  "use strict";
  const STAGES = ["corners", "outer", "open", "stairs", "lift", "rooms"];
  const TITLE = { corners: "Mark the corners of the outer wall", outer: "Trace the outer wall with your finger",
    open: "Open areas outside the roof", stairs: "Stairs", lift: "Lift", rooms: "Rooms, one at a time" };
  const NO_OPEN = "no verandah, balcony, field or any open area without a ceiling.";
  const WORDS = {
    corners: ["tap every corner of the outer wall, going round in order.", NO_OPEN + " No inside corners."],
    outer: ["slide along the dark outer wall. At a door, window or gate, choose it, then slide over it.", NO_OPEN],
    open: ["slide round a verandah, balcony or park.", "don't include any part under the ceiling."],
    stairs: ["slide across the stairs from one corner to the other.", "don't include the lift."],
    lift: ["slide across the lift from one corner to the other.", "don't include the stairs."],
    rooms: ["slide round one room, then type its name.", "don't draw two rooms as one."] };
  /* "Park" is saved as "Open area": that name is already left out of the centre by the existing rule */
  const KINDS = [["Verandah", "Verandah"], ["Balcony", "Balcony"], ["Open area", "Park"], ["gate", "Gate here"]];
  const TINTS = { Verandah: "#15803d", Balcony: "#15803d", "Open area": "#15803d", Stairs: "#7c3aed", Lift: "#0f766e" };
  const LETTER = { door: ["D", "#c2410c"], window: ["W", "#1d4ed8"], gate: ["G", "#7c3aed"] };
  const PIECES = 10; /* each side of the outer wall is traced in ten pieces; nine of them make the side done */

  /* choices that are not part of the drawing */
  let tool = "wall", kind = "Verandah", pending = null, name = "", tapped = [], side = 0, seen = "";

  const at = () => D.flow && D.flow.at;
  const on = () => stepNo === 1 && !editing && !!at() && at() !== "done";
  const px = n => n / scale(); /* n screen pixels in plan units */
  const corners = () => D.flow.corners;
  const outline = () => D.flow.outer || [];
  const sides = (pts = outline()) => pts.map((a, i) => [a, pts[(i + 1) % pts.length]]);
  const isGate = o => o.type === "window" && !!o.gate;
  const sort = o => isGate(o) ? "gate" : o.type;
  const poly = pts => pts.map(p => p.x + "," + p.y).join(" ");
  const area = pts => Math.abs(pts.reduce((s, a, i) => { const b = pts[(i + 1) % pts.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2);

  /* ---- starting and moving between the stages ---- */
  const start = d => { d.flow = { at: "corners", corners: [] }; };
  const forget = () => { pending = null; name = ""; tapped = []; };
  /* the walls as these screens last left them. The traced outer wall and shapes describe those walls and no others, so
     when the walls are changed anywhere else (Edit plan, the step 2 tools) the step by step tracing of the floor ends. The
     drawing and its names stay as they are. Called after every change of walls, before it is saved, so Undo brings it back. */
  const drawn = () => JSON.stringify([D.plan.nodes, D.plan.walls]);
  function wallsChanged() {
    if (!D.flow || D.flow.at === "done" || !D.flow.walls || D.flow.walls === drawn()) return;
    D.flow.at = "done"; forget();
    toast("The walls were changed, so tracing this floor step by step has ended. Name rooms in step 3.");
  }
  function setStage(stage) {
    if (!change(() => { D.flow.at = stage; })) return false;
    forget(); tool = "wall"; side = 0; draw(); enter();
    $("#side").scrollTop = 0;
    return true;
  }
  /* the screen is shown: the whole plan, or one side of the wall when tracing */
  function enter() {
    if (!on()) return;
    if (at() === "outer") { const i = sides().findIndex((_, n) => !sideDone(n)); if (i >= 0) return zoomSide(i); }
    fit();
  }
  function zoomSide(i) {
    side = i;
    const [a, b] = sides()[i], w = svg.clientWidth, h = svg.clientHeight; if (!w || !h) return;
    const wide = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y) * w / h, D.perFt * 6) * 1.35;
    view = { x: (a.x + b.x) / 2 - wide / 2, y: (a.y + b.y) / 2 - wide * h / w / 2, w: wide }; draw();
  }

  /* ---- how much of the outer wall has been traced ---- */
  const cov = i => (D.flow.cov && D.flow.cov[i]) || "0".repeat(PIECES);
  const sideDone = i => [...cov(i)].filter(c => c === "1").length >= PIECES - 1;
  const tracedCount = () => outline().filter((_, i) => sideDone(i)).length;
  const allTraced = () => outline().length > 2 && tracedCount() === outline().length;
  /* the finger is at q: the nearest side within reach is marked there. Near a marked corner it settles on the corner. */
  function mark(q) {
    let best = null;
    sides().forEach(([a, b], i) => { const h = E.onSegment(q, a, b), d = E.dist(h, q); if (d <= px(28) && (!best || d < best.d)) best = { d, i, t: h.t, a, b }; });
    if (!best) return;
    const list = [...cov(best.i)], len = E.dist(best.a, best.b) || 1, reach = Math.min(.2, px(24) / len);
    list[Math.min(PIECES - 1, Math.floor(best.t * PIECES))] = "1";
    if (best.t <= reach) list[0] = "1";
    if (best.t >= 1 - reach) list[PIECES - 1] = "1";
    D.flow.cov = sides().map((_, i) => i === best.i ? list.join("") : cov(i));
  }
  function stroke(from, to) { const n = Math.max(1, Math.ceil(E.dist(from, to) / px(5))); for (let i = 0; i <= n; i++) mark({ x: from.x + (to.x - from.x) * i / n, y: from.y + (to.y - from.y) * i / n }); }

  /* ---- doors, windows and gates: the finger slides over the opening ---- */
  function addOpening(what, from, to) {
    const near = E.nearestWall(P(), from);
    if (!near || near.d > px(28)) { toast("Slide on a wall"); return false; }
    const a = E.node(P(), near.wall.a), b = E.node(P(), near.wall.b), len = E.dist(a, b) || 1;
    const t1 = E.onSegment(from, a, b).t, t2 = E.onSegment(to, a, b).t, slid = Math.abs(t2 - t1) * len;
    const usual = { door: 3, window: 4, gate: 6 }[what];
    /* the slid length gives the width only when the size of the plan is known; a short touch gives the usual width */
    const width = D.measured && slid > px(12) ? Math.min(12, Math.max(1.5, Math.round(slid / D.perFt * 4) / 4)) : usual;
    const type = what === "door" ? "door" : "window", key = what === "gate" ? "g" : what === "door" ? "d" : "w";
    const t = Math.min(.98, Math.max(.02, (t1 + t2) / 2));
    /* never two openings in one place: sliding over one of the same kind moves it, anything else is refused */
    const there = D.openings.find(o => o.wall === near.wall.id && Math.abs(o.t - t) * len < Math.max(px(20), Math.min(o.width, width) * D.perFt / 2));
    if (there) {
      if (sort(there) === what && slid > px(12)) { there.t = t; there.width = width; return true; }
      toast(`${LETTER[sort(there)][0]}${there.no} is already there. Delete it first.`); return false;
    }
    D.nextNo[key] ||= 1;
    const o = { id: newId(), type, no: D.nextNo[key]++, wall: near.wall.id, t, width, height: what === "door" ? 7 : what === "gate" ? 6 : 4, main: what === "door" && !D.openings.some(x => x.main) };
    if (what === "gate") o.gate = true;
    D.openings.push(o);
    return true;
  }

  /* one opening is taken away (works at any time, also after a reload); a door stays marked as the main one */
  function remove(id) {
    change(() => {
      D.openings = D.openings.filter(o => o.id !== id);
      const first = D.openings.find(o => o.type === "door");
      if (first && !D.openings.some(o => o.main)) first.main = true;
    });
  }
  /* Undo on these screens: a half drawn shape first; on the corners screen the last corner; then the last change. After a
     reload there is no change to take back, so the last door, window or gate goes. */
  const canUndo = () => !!(pending || tapped.length || past.length || (at() === "corners" ? corners().length : (at() === "outer" || at() === "open") && D.openings.length));
  function undo() {
    if (pending || tapped.length) { forget(); return draw(); }
    if (at() === "corners" && corners().length) return void change(() => { corners().pop(); });
    if (past.length) return travel(past, future);
    if ((at() === "outer" || at() === "open") && D.openings.length) remove(Math.max(...D.openings.map(o => o.id)));
  }

  /* ---- shapes: open areas, stairs, lift and rooms ---- */
  /* keeps only the turning points of a finger path */
  function simplify(pts, tolerance) {
    if (pts.length < 3) return pts;
    const a = pts[0], b = pts[pts.length - 1];
    let far = 0, index = 0;
    for (let i = 1; i < pts.length - 1; i++) { const d = E.dist(pts[i], E.onSegment(pts[i], a, b)); if (d > far) { far = d; index = i; } }
    if (far <= tolerance) return [a, b];
    return simplify(pts.slice(0, index + 1), tolerance).slice(0, -1).concat(simplify(pts.slice(index), tolerance));
  }
  /* a finger path that ends where it began becomes a many-cornered shape */
  function fromPath(path) {
    let far = 0, index = 0;
    path.forEach((p, i) => { const d = E.dist(p, path[0]); if (d > far) { far = d; index = i; } });
    const t = px(14), out = simplify(path.slice(0, index + 1), t).slice(0, -1).concat(simplify(path.slice(index), t));
    if (out.length > 1 && E.dist(out[0], out[out.length - 1]) < px(30)) out.pop();
    return out.map(p => ({ x: p.x, y: p.y }));
  }
  const onLine = (q, pts) => { let best = null; sides(pts).forEach(([a, b]) => { const h = E.onSegment(q, a, b), d = E.dist(h, q); if (!best || d < best.d) best = { d, x: h.x, y: h.y }; }); return best; };
  const within = (q, pts) => E.inside(q, pts) || onLine(q, pts).d < .5;
  /* corners settle on what is there, nearly straight sides become straight, and the shape is kept on its own side of
     the outer wall (rooms, stairs and lift inside it; open areas outside it). Returns null (and says why) if it cannot be. */
  function settle(raw, roofed) {
    const reach = px(18), fixed = [];
    const pts = raw.map((p, i) => {
      const n = P().nodes.filter(m => E.dist(m, p) <= reach).sort((a, b) => E.dist(a, p) - E.dist(b, p))[0];
      if (n) { fixed[i] = true; return { x: n.x, y: n.y }; }
      const w = E.nearestWall(P(), p);
      if (w && w.d <= reach) { const h = E.onSegment(p, E.node(P(), w.wall.a), E.node(P(), w.wall.b)); fixed[i] = true; return { x: h.x, y: h.y }; }
      return { x: p.x, y: p.y };
    });
    pts.forEach((a, i) => {
      const j = (i + 1) % pts.length, b = pts[j], angle = Math.abs(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI);
      const key = angle < 12 || angle > 168 ? "y" : Math.abs(angle - 90) < 12 ? "x" : null;
      if (!key) return;
      if (!fixed[j]) b[key] = a[key]; else if (!fixed[i]) a[key] = b[key];
    });
    const out = outline();
    for (const p of pts) {
      const h = onLine(p, out), inside = E.inside(p, out);
      if (h.d > .01 && inside !== roofed) {
        if (h.d > px(40)) { toast(roofed ? "Stay inside the outer wall" : "Stay outside the outer wall"); return null; }
        p.x = h.x; p.y = h.y;
      }
    }
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (roofed ? !within(m, out) : E.inside(m, out) && onLine(m, out).d > .5) { toast(roofed ? "Stay inside the outer wall" : "Stay outside the outer wall"); return null; }
    }
    const clean = pts.filter((p, i) => E.dist(p, pts[(i + 1) % pts.length]) > 1);
    if (clean.length < 3 || area(clean) < D.perFt * D.perFt) { toast("That shape is too small. Please draw it again."); return null; }
    return clean;
  }
  function offer(raw) {
    tapped = [];
    const pts = settle(raw, at() !== "open");
    if (pts) pending = pts;
    /* a room name read from the picture or PDF that lies inside the shape is offered */
    if (pts && at() === "rooms") name = (D.flow.names || []).find(n => E.inside(n, pts))?.name || "";
    draw();
  }
  const topArea = () => E.rooms(P()).filter(f => !f.within).reduce((s, f) => s + f.area, 0);

  /* ---- names ----
     The walls cut the drawing into spaces. What a space is called is never carried over from the drawing as it was: every
     time it is worked out afresh from the record of what was traced (D.flow.shapes) and the traced outer wall. So the
     order of drawing cannot change it.
       Inside the outer wall is covered: a space there takes a name only from stairs, lift and rooms, else it is house.
       Outside it is open sky: a space there takes a name only from open areas, else it is "Open area". It is never house.
       Where shapes overlap, stairs and lift win over a room, and then the smaller shape wins. */
  const fixed = s => s.label === "Stairs" || s.label === "Lift";
  const first = (a, b) => fixed(b) - fixed(a) || Math.round(area(a.pts) - area(b.pts)) || a.label.localeCompare(b.label);
  const spaces = () => { const faces = E.rooms(P()); return faces.map(f => { const q = E.pointIn(f, faces); return { f, q, covered: E.inside(q, outline()) }; }); };
  const called = (q, covered) => D.flow.shapes.filter(s => s.roofed === covered && E.inside(q, s.pts)).sort(first)[0]?.label || (covered ? "" : "Open area");
  /* the same outline given again is a correction: the new entry takes the old one's place */
  const alike = (a, b) => [[a, b], [b, a]].every(([p, q]) => p.every(v => onLine(v, q).d <= Math.min(px(18), D.perFt * .75)));
  function record(shape, replaces) {
    D.flow.shapes = D.flow.shapes.filter(s => !(s.roofed === shape.roofed && replaces(s) && alike(s.pts, shape.pts))).concat([shape]);
  }
  /* a name changed by hand on another screen (the Rooms list) goes into the record first, so it is not undone here */
  function adopt() {
    D.flow.shapes ||= [];
    spaces().forEach(({ f, q, covered }) => { if (f.name !== called(q, covered)) record({ label: f.name, pts: f.pts.map(p => ({ x: p.x, y: p.y })), roofed: covered }, () => true); });
  }
  const rename = () => { P().names = spaces().map(({ q, covered }) => ({ x: q.x, y: q.y, name: called(q, covered) })).filter(n => n.name); };

  /* draws the walls of the shape, records it and names every space. Refused if a roofed shape would change the outer
     wall's area, or if nothing is left for the new shape to name. */
  function addSpace(pts, label) {
    let refused = false;
    const stage = at(), roofed = stage !== "open";
    const ok = change(() => {
      const before = topArea(), kept = JSON.stringify([D.plan, D.openings, D.flow]);
      adopt();
      record({ label, pts, roofed }, s => fixed(s) === fixed({ label }));
      const reach = Math.min(px(6), D.perFt * .4);
      E.keepOpenings(P(), D.openings, () => pts.forEach((a, i) => E.addWall(P(), a, pts[(i + 1) % pts.length], reach)));
      D.openings = D.openings.filter(o => o.wall !== null);
      rename();
      const named = P().names.some(n => n.name === label && E.inside(n, pts) && E.inside(n, outline()) === roofed);
      if (!named || roofed && Math.abs(topArea() - before) > before * .002) {
        [D.plan, D.openings, D.flow] = JSON.parse(kept); refused = true; return;
      }
      D.flow.walls = drawn();
      if (stage === "rooms") D.flow.rooms = (D.flow.rooms || 0) + 1;
    });
    if (refused) toast("That shape could not be added. Please draw it again, a little larger.");
    return ok && !refused;
  }
  /* "Next room", "Add another" and Next: keeps the shape that is waiting */
  function keep() {
    if (!pending) return true;
    const label = at() === "stairs" ? "Stairs" : at() === "lift" ? "Lift" : at() === "open" ? kind : name.trim();
    if (!label) { toast("Type the room name first, or press Skip"); return false; }
    if (!addSpace(pending, label)) return false;
    forget(); draw();
    return true;
  }

  /* ---- the outer wall itself ---- */
  function crosses(pts) {
    const s = sides(pts);
    for (let i = 0; i < s.length; i++) for (let j = i + 2; j < s.length; j++) if (!(i === 0 && j === s.length - 1) && E.cross(s[i][0], s[i][1], s[j][0], s[j][1])) return true;
    return false;
  }
  /* "All corners marked": the walls of this floor become the outer wall through those corners */
  function allCorners() {
    const list = corners().map(p => ({ x: p.x, y: p.y }));
    if (list.length < 3) return toast("Mark at least 3 corners");
    /* each tap was straightened against the one before; the side that closes the wall is straightened here */
    const first = list[0], last = list[list.length - 1], slope = Math.abs(Math.atan2(first.y - last.y, first.x - last.x) * 180 / Math.PI);
    if (slope < 7 || slope > 173) last.y = first.y; else if (Math.abs(slope - 90) < 7) last.x = first.x;
    if (crosses(list) || area(list) < D.perFt * D.perFt) return toast("The sides cross. Press Undo and mark the corners going round in order.");
    if (JSON.stringify(list) === JSON.stringify(D.flow.outer) && P().walls.length) return setStage("outer");
    if (D.flow.outer && (D.openings.length || D.plan.names.length) && !confirm("Change the outer wall? The doors, windows and rooms traced on this floor are removed.")) return;
    /* room names read from the plan are set aside and offered as each room is traced */
    const names = D.flow.names || D.plan.names.slice();
    const ok = change(() => {
      const plan = E.empty(); plan.next = D.plan.next;
      const ids = list.map(p => { const id = plan.next++; plan.nodes.push({ id, x: p.x, y: p.y }); return id; });
      ids.forEach((id, i) => plan.walls.push({ id: plan.next++, a: id, b: ids[(i + 1) % ids.length] }));
      D.plan = plan; D.openings = [];
      delete D.wallsSuggested; delete D.centreAt;
      D.flow = { at: "outer", corners: list, outer: list, names, walls: drawn() };
    });
    if (ok) { forget(); tool = "wall"; enter(); }
  }

  /* why Next is off ("" when it is not) */
  function reason() {
    if (at() === "corners") return corners().length < 3 ? "Next opens after at least 3 corners." : "";
    if (at() === "outer") {
      if (!allTraced()) return `Trace every side: ${tracedCount()} of ${outline().length} done.`;
      /* an upper floor or basement may have no door to the outside */
      if (D.info.floor === "Ground" && !doors().some(o => o.main)) return "Mark the main door: choose Door and slide over it.";
      return D.flow.ok ? "" : "Tick “I confirm: this is the outer wall”.";
    }
    if (at() === "rooms") return D.flow.done ? "" : "Tick “All rooms of this floor are done” after the last room.";
    return "";
  }
  function next() {
    if (at() === "corners") return allCorners();
    if (reason()) return toast(reason());
    if (at() === "rooms") {
      if (pending) return toast("Press “Next room” or “Skip” for the shape first");
      if (change(() => { D.flow.at = "done"; })) { forget(); go(3); }
      return;
    }
    if (keep()) setStage(STAGES[STAGES.indexOf(at()) + 1]);
  }
  function back() {
    const i = STAGES.indexOf(at());
    if (i <= 0) return go(0);
    setStage(STAGES[i - 1]);
  }
  function skip() {
    forget();
    if (at() === "rooms") return draw();
    setStage(STAGES[STAGES.indexOf(at()) + 1]);
  }

  /* ---- the finger. app.js calls these; a null from grab leaves the drag to move the view ---- */
  function grab(p) {
    const stage = at(), before = snapshot();
    if (stage === "corners") return null;
    if (stage === "outer") {
      if (onLine(p, outline()).d > px(30)) return null;
      return { flow: tool === "wall" ? "trace" : "opening", from: p, last: p, before };
    }
    if (stage === "open" && kind === "gate") return { flow: "opening", from: p, last: p, before };
    if (pending) return null;
    return { flow: stage === "stairs" || stage === "lift" ? "box" : "path", from: p, last: p, pts: [p], before };
  }
  function move(drag, p) {
    if (drag.flow === "trace") stroke(drag.last, p);
    else if (drag.pts) drag.pts.push(p);
    drag.last = p;
  }
  function drop(drag) {
    const to = drag.last;
    if (drag.flow === "trace") {
      /* when the side in view is finished, the next one is brought into view (after the change is saved) */
      if (sideDone(side) && !allTraced()) setTimeout(() => { if (on() && at() === "outer") zoomSide(sides().findIndex((_, i) => !sideDone(i))); }, 0);
    } else if (drag.flow === "opening") addOpening(at() === "open" ? "gate" : tool, drag.from, to);
    else if (drag.flow === "box") {
      if (Math.abs(to.x - drag.from.x) < px(12) || Math.abs(to.y - drag.from.y) < px(12)) return void toast("Slide from one corner to the opposite corner");
      offer([drag.from, { x: to.x, y: drag.from.y }, to, { x: drag.from.x, y: to.y }]);
    } else if (drag.flow === "path") {
      const pts = fromPath(drag.pts);
      if (pts.length < 3) return void toast("Slide all the way round, back to where you began");
      offer(pts);
    }
  }
  /* a tap: a corner of the outer wall; an opening of the usual width; or a corner of a shape (a second way to draw it) */
  function tap(p) {
    const stage = at();
    if (stage === "corners") {
      let q = guided(p);
      const list = corners(), last = list[list.length - 1];
      if (list.some(c => E.dist(c, q) < px(14))) return toast(list.length > 2 ? "Press “All corners marked”" : "That corner is already marked");
      if (last) q = E.straighten(last, q);
      return void change(() => { list.push({ x: q.x, y: q.y }); });
    }
    if (stage === "outer") {
      if (tool !== "wall") change(() => { addOpening(tool, p, p); });
      return;
    }
    if (stage === "open" && kind === "gate") return void change(() => { addOpening("gate", p, p); });
    if (pending) return;
    if (stage === "stairs" || stage === "lift") {
      if (!tapped.length) tapped = [p];
      else { const a = tapped[0]; tapped = []; return offer([a, { x: p.x, y: a.y }, p, { x: a.x, y: p.y }]); }
    } else if (tapped.length > 2 && E.dist(tapped[0], p) < px(22)) return offer(tapped);
    else tapped.push(p);
    draw();
  }

  /* ---- drawing ---- */
  const badge = (o, k) => {
    const q = E.openingPoint(P(), o); if (!q) return "";
    const w = P().walls.find(x => x.id === o.wall), a = E.node(P(), w.a), b = E.node(P(), w.b), len = E.dist(a, b) || 1, half = Math.min(o.width * D.perFt, len) / 2, u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    const [letter, colour] = LETTER[sort(o)];
    return `<g data-opening="${sort(o)}">${line({ x: q.x - u.x * half, y: q.y - u.y * half }, { x: q.x + u.x * half, y: q.y + u.y * half }, colour, 11 * k)}<circle cx="${q.x}" cy="${q.y}" r="${10 * k}" fill="${colour}" stroke="#fff" stroke-width="${2 * k}"/><text x="${q.x}" y="${q.y}" font-size="${12 * k}" font-weight="700" fill="#fff" text-anchor="middle" dominant-baseline="central">${letter}</text></g>` + (o.main ? text(q.x, q.y - 18 * k, "main", 10, "#1c2b3a", 700, k) : "");
  };
  /* the outer wall, its traced parts in green, the named spaces and the openings */
  function wallSvg(k, strong) {
    const out = outline();
    let s = "";
    const faces = E.rooms(P());
    faces.filter(f => f.name).sort((a, b) => b.area - a.area).forEach(f => {
      const colour = TINTS[f.name] || "#ca8a04", q = E.pointIn(f, faces);
      /* a space all round another (a garden round the house) is not tinted over what is inside it */
      const d = [f, ...faces.filter(g => g.within === f)].map(g => "M" + poly(g.pts).replaceAll(" ", "L") + "Z").join("");
      s += `<path data-space="${esc(f.name)}" d="${d}" fill-rule="evenodd" fill="${colour}" fill-opacity=".3" stroke="${colour}" stroke-width="${3 * k}"/>` + text(q.x, q.y, esc(f.name), 12, "#111", 600, k);
    });
    s += `<polygon data-outer points="${poly(out)}" fill="none" stroke="${strong ? "#111" : "#555"}" stroke-width="${(strong ? 9 : 3) * k}" stroke-linejoin="round"/>`;
    if (strong) sides(out).forEach(([a, b], i) => {
      const bit = cov(i), q = t => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      if (sideDone(i)) s += line(a, b, "#16a34a", 9 * k, 'data-traced="side" stroke-linecap="round"');
      else for (let n = 0; n < PIECES; n++) if (bit[n] === "1") s += line(q(n / PIECES), q((n + 1) / PIECES), "#16a34a", 9 * k, 'data-traced="part"');
    });
    D.openings.forEach(o => { s += badge(o, k); });
    return s;
  }
  function board(k, x, y, w, h) {
    let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f4f4f2"/>`;
    const pts = at() === "corners" ? corners() : outline();
    if (D.photo && showPhoto) {
      const image = extra => `<image href="${imgSrc(D.photo.src)}" width="${D.photo.w}" height="${D.photo.h}"${extra}/>`;
      s += image("");
      /* while the outer wall is marked and traced only it reads clearly; after that the whole plan is needed, so no blur */
      if (pts.length > 2 && (at() === "corners" || at() === "outer")) {
        const whole = `x="${x}" y="${y}" width="${w}" height="${h}"`, band = `<polygon points="${poly(pts)}" fill="${at() === "corners" ? "#fff" : "none"}" stroke="#000" stroke-width="${30 * k}" stroke-linejoin="round"/>`;
        s += `<mask id="flowMask" maskUnits="userSpaceOnUse" ${whole}><rect ${whole} fill="${at() === "corners" ? "#000" : "#fff"}"/>${band}</mask><g data-blur mask="url(#flowMask)"><rect ${whole} fill="#fff"/>${image(` style="filter:blur(${3 * k}px)" opacity=".5"`)}</g>`;
      }
    } else {
      let grid = D.perFt * (w / D.perFt > 45 ? 5 : 1); while ((w + h) / grid > 200) grid *= 10;
      for (let gx = Math.ceil(x / grid) * grid; gx < x + w; gx += grid) s += `<path d="M${gx} ${y}v${h}" stroke="#e4e1d8" stroke-width="${k}"/>`;
      for (let gy = Math.ceil(y / grid) * grid; gy < y + h; gy += grid) s += `<path d="M${x} ${gy}h${w}" stroke="#e4e1d8" stroke-width="${k}"/>`;
    }
    return s;
  }
  function svgBody(k, h) {
    let s = board(k, view.x, view.y, view.w, h);
    if (at() === "corners") {
      const list = corners();
      if (list.length > 1) s += `<${list.length > 2 ? "polygon" : "polyline"} data-outer points="${poly(list)}" fill="none" stroke="#555" stroke-width="${3 * k}" stroke-linejoin="round"/>`;
      list.forEach((c, i) => { s += `<circle data-corner cx="${c.x}" cy="${c.y}" r="${9 * k}" fill="#1d4ed8"/><text x="${c.x}" y="${c.y}" font-size="${11 * k}" fill="#fff" text-anchor="middle" dominant-baseline="central">${i + 1}</text>`; });
      return s;
    }
    s += wallSvg(k, at() === "outer");
    if (pending) s += `<polygon data-pending points="${poly(pending)}" fill="#c8650a" fill-opacity=".25" stroke="#c8650a" stroke-width="${3 * k}" stroke-dasharray="${8 * k} ${5 * k}"/>`;
    if (drag && drag.pts && drag.pts.length > 1) {
      const a = drag.from, b = drag.last;
      s += drag.flow === "box" ? `<rect x="${Math.min(a.x, b.x)}" y="${Math.min(a.y, b.y)}" width="${Math.abs(a.x - b.x)}" height="${Math.abs(a.y - b.y)}" fill="#c8650a" fill-opacity=".2" stroke="#c8650a" stroke-width="${3 * k}"/>`
        : `<polyline points="${poly(drag.pts)}" fill="none" stroke="#c8650a" stroke-width="${4 * k}"/>`;
    }
    if (tapped.length > 1) s += `<polyline points="${poly(tapped)}" fill="none" stroke="#c8650a" stroke-width="${3 * k}"/>`;
    tapped.forEach(c => { s += `<circle cx="${c.x}" cy="${c.y}" r="${7 * k}" fill="#c8650a" stroke="#fff" stroke-width="${2 * k}"/>`; });
    return s;
  }
  /* the small picture of the whole wall, under the zoomed one */
  function map() {
    const out = outline(), xs = out.map(p => p.x), ys = out.map(p => p.y), m = D.perFt * 2;
    const box = [Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) - Math.min(...xs) + 2 * m, Math.max(...ys) - Math.min(...ys) + 2 * m];
    return `<svg id="flowMap" role="img" aria-label="The whole wall: green is traced, black is still to do" viewBox="${box.join(" ")}">${wallSvg(Math.max(box[2] / 300, box[3] / 80), true)}</svg>`;
  }

  /* ---- the buttons under the drawing. The outer wall and the rooms use the Next in the bottom bar, which is always in sight. ---- */
  const radio = (attr, value, label, ticked) => `<label class="check"><input type="radio" name="${attr}" data-${attr}="${esc(value)}"${ticked ? " checked" : ""}> ${label}</label>`;
  const box = (attr, label, ticked, off) => `<label class="check"><input type="checkbox" data-${attr}${ticked ? " checked" : ""}${off ? " disabled" : ""}> ${label}</label>`;
  const button = (act, label, primary) => `<button data-flow="${act}"${primary ? ' class="primary"' : ""}>${label}</button>`;
  function panel() {
    const stage = at();
    /* Undo can bring back an earlier stage: a shape half drawn in another stage is dropped */
    if (seen !== D.fid + stage) { seen = D.fid + stage; forget(); }
    const undo = button("undo", "↶ Undo");
    const wrong = D.openings.length ? `<div class="row">${D.openings.map(o => `<button data-flow="del" data-id="${o.id}">✕ Delete ${label(o)}</button>`).join("")}</div>` : "";
    if (stage === "corners") return `<div class="row">${undo}${button("next", "All corners marked", true)}</div><p>${corners().length} corner(s) marked.</p><div class="row">${P().walls.length && !D.flow.outer ? button("leave", "Use the walls found in my picture") : button("leave", "Draw walls by hand instead")}</div>`;
    if (stage === "outer") {
      return `<div class="row flowtools">${[["wall", "Wall"], ["door", "Door"], ["window", "Window"], ["gate", "Gate"]].map(([v, l]) => radio("flowtool", v, l, tool === v)).join("")}</div>` + map()
        + box("flowok", "<b>I confirm: this is the outer wall</b>", D.flow.ok, !allTraced())
        + doors().map(o => box(`flowmain="${o.id}"`, `Door ${label(o)} is the main door`, o.main)).join("")
        + `<div class="row">${button("side", "Next wall")}${button("whole", "Whole wall")}${undo}</div>` + wrong;
    }
    if (stage === "open") return `<div class="row flowtools">${KINDS.map(([v, l]) => radio("flowkind", v, l, kind === v)).join("")}</div><div class="row">${undo}${pending ? button("add", "Add another", true) : ""}${button("skip", "Skip")}${button("next", "Next", !pending)}</div>` + wrong;
    if (stage !== "rooms") return `<div class="row">${undo}${button("skip", "Skip")}${button("next", "Next", true)}</div>`;
    return (pending ? `<label for="flowName">Room name</label><input id="flowName" data-flowname maxlength="40" list="flowNames" value="${esc(name)}" placeholder="Kitchen"><datalist id="flowNames">${ROOMS.filter(r => !COUNTABLE.includes(r)).map(r => `<option value="${esc(r)}">`).join("")}</datalist>` : "")
      + `<div class="row">${button("add", "Next room", !!pending)}${button("skip", "Skip")}${undo}</div>`
      + box("flowdone", "All rooms of this floor are done", D.flow.done);
  }
  /* the title, "Do now" and "Don't do" of this stage. Rooms count on from step 7. */
  function hint() {
    const stage = at(), n = STAGES.indexOf(stage) + 2 + (stage === "rooms" ? D.flow.rooms || 0 : 0);
    return { title: `Step ${n}: ${TITLE[stage]}`, do: WORDS[stage][0], no: WORDS[stage][1] };
  }

  document.addEventListener("click", e => {
    /* "Draw it myself" on an empty floor starts with the corners (app.js has already opened the drawing screen) */
    if (e.target.closest("[data-manual]") && !P().walls.length && !D.flow) { if (change(() => start(D))) fit(); return; }
    const t = e.target.closest("[data-flow]"); if (!t || !on()) return;
    document.activeElement?.blur();
    const act = t.dataset.flow;
    if (act === "next") next();
    else if (act === "skip") skip();
    else if (act === "add") { if (!pending) toast(at() === "rooms" ? "Slide round the next room first" : "Slide round the next area first"); else keep(); }
    else if (act === "undo") undo();
    else if (act === "del") remove(+t.dataset.id);
    else if (act === "side") zoomSide((side + 1) % outline().length);
    else if (act === "whole") fit();
    else if (act === "leave") { if (change(() => { delete D.flow; })) { go(1); } }
  });
  document.addEventListener("input", e => { if (e.target.matches("[data-flowname]")) name = e.target.value; });
  document.addEventListener("change", e => {
    const t = e.target, d = t.dataset;
    if (d.floorpick !== undefined) { t.blur(); return pickFloor(d.floorpick); }
    if (!on()) return;
    if (d.flowtool !== undefined) { t.blur(); choose(d.flowtool); }
    else if (d.flowkind !== undefined) { kind = d.flowkind; t.blur(); draw(); }
    else if (d.flowmain !== undefined) change(() => D.openings.forEach(o => { if (o.type === "door") o.main = t.checked && o.id === +d.flowmain; }));
    else if ("flowok" in d) change(() => { D.flow.ok = t.checked; });
    else if ("flowdone" in d) change(() => { D.flow.done = t.checked; });
  });

  /* ---- step 1: one floor at a time ---- */
  function pickFloor(floor) {
    if (floor === D.info.floor) return draw();
    const there = D.floors.find(f => f.floor === floor), bare = !P().walls.length && !D.photo && !D.items.length && !(D.flow && D.flow.corners && D.flow.corners.length);
    if (there) {
      const left = D.fid;
      switchFloor(there.fid);
      /* a floor with nothing on it is not left behind */
      if (bare && D.fid !== left) transactNow("This change", () => { D.floors = D.floors.filter(f => f.fid !== left); });
    } else if (bare) transactNow("This change", () => { D.info.floor = floor; });
    /* a floor is never added by one tap */
    else if (confirm(`Add the ${floor} floor as a new floor? The ${D.info.floor} floor is kept. (To rename the open floor, press Cancel and use “Name of the open floor”.)`)) addFloor(false, floor);
    draw();
  }
  const floorPick = () => `<div class="floorpick" role="radiogroup" aria-label="Which floor now?">${[["Ground", "Ground floor"], ["1st", "First floor"], ["2nd", "Second floor"], ["Basement", "Basement"]].map(([v, l]) => radio("floorpick", v, l, D.info.floor === v)).join("")}</div>`;

  const choose = what => { tool = what; draw(); };
  return { on, start, wallsChanged, enter, next, back, undo, canUndo, keep, remove, choose, grab, move, drop, tap, svg: svgBody, panel, hint, reason, floorPick };
})();

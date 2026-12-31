/* Vastu Draw drawing engine: plain geometry, no screen code. Used by index.html (through app.js) and the *.test.js files
   Project VDRW. Version 1.1.0. Change CHG-VDRW-20261214-001 (14 Dec 2026): added moveWall, slideOpening, centreMoved and
   exported cross, for Edit plan; mergeNode gained an optional 4th parameter, apart (corners it must not
   join). Nothing else existing changed. */
(function (g) {
  const EPS = 1e-6;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const empty = () => ({ next: 1, nodes: [], walls: [], names: [] });
  const node = (p, id) => p.nodes.find(n => n.id === id);

  /* closest point on the segment ab to q, with its position t from 0 to 1 */
  function onSegment(q, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L)) : 0;
    return { x: a.x + t * dx, y: a.y + t * dy, t };
  }
  /* where two segments cross, away from their ends */
  function cross(a, b, c, d) {
    const r = { x: b.x - a.x, y: b.y - a.y }, s = { x: d.x - c.x, y: d.y - c.y };
    const den = r.x * s.y - r.y * s.x;
    if (Math.abs(den) < EPS) return null;
    const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den, u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
    return t > 0.001 && t < 0.999 && u > 0.001 && u < 0.999 ? { x: a.x + t * r.x, y: a.y + t * r.y } : null;
  }
  function addNode(p, q) { const n = { id: p.next++, x: q.x, y: q.y }; p.nodes.push(n); return n; }
  const joined = (p, a, b) => p.walls.some(w => (w.a === a && w.b === b) || (w.a === b && w.b === a));
  function link(p, a, b) { if (a !== b && !joined(p, a, b)) p.walls.push({ id: p.next++, a, b }); }
  function split(p, wall, n) { const end = wall.b; wall.b = n.id; link(p, n.id, end); }

  /* the existing corner or wall point near q, else q itself */
  function snap(p, q, tol) {
    let best = null;
    for (const n of p.nodes) { const d = dist(n, q); if (d <= tol && (!best || d < best.d)) best = { d, node: n }; }
    if (best) return { x: best.node.x, y: best.node.y, node: best.node };
    for (const w of p.walls) {
      const h = onSegment(q, node(p, w.a), node(p, w.b)), d = dist(h, q);
      if (d <= tol && (!best || d < best.d)) best = { d, wall: w, x: h.x, y: h.y };
    }
    return best ? { x: best.x, y: best.y, wall: best.wall } : { x: q.x, y: q.y };
  }
  /* nearly level or nearly upright lines become exactly so */
  function straighten(from, to, degrees = 7) {
    const a = Math.abs(Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI);
    if (a < degrees || a > 180 - degrees) return { x: to.x, y: from.y };
    if (Math.abs(a - 90) < degrees) return { x: from.x, y: to.y };
    return { x: to.x, y: to.y };
  }
  function place(p, s) {
    if (s.node) return s.node;
    const n = addNode(p, s);
    if (s.wall) split(p, s.wall, n);
    return n;
  }
  /* closing a shape: nudge the last drawn corner so that the closing wall is straight too */
  function squareUp(p, s, to) {
    const mine = p.walls.filter(w => w.a === s.node.id || w.b === s.node.id);
    if (mine.length !== 1) return;
    const other = node(p, mine[0].a === s.node.id ? mine[0].b : mine[0].a), q = straighten(to, s.node);
    if (q.x === to.x && s.node.x !== to.x && other.y === s.node.y) s.node.x = s.x = to.x;
    else if (q.y === to.y && s.node.y !== to.y && other.x === s.node.x) s.node.y = s.y = to.y;
  }
  /* add a wall; it joins what it touches and is cut where it crosses */
  function addWall(p, from, to, tol = 10) {
    const s = snap(p, from, tol);
    let end = snap(p, to, tol);
    if (!end.node && !end.wall) end = snap(p, straighten(s, to), tol);
    if (dist(s, end) < tol) return null;
    if (s.node && end.node) squareUp(p, s, end.node);
    const a = place(p, s);
    if (end.wall) end = snap(p, end, tol); /* the first point may have cut that wall */
    const b = place(p, end);
    const hits = [];
    for (const w of [...p.walls]) {
      const x = cross(a, b, node(p, w.a), node(p, w.b));
      if (x) { const n = addNode(p, x); split(p, w, n); hits.push(n); }
    }
    for (const n of p.nodes) {
      if (n === a || n === b || hits.includes(n)) continue;
      const h = onSegment(n, a, b);
      if (h.t > 0.001 && h.t < 0.999 && dist(h, n) < 0.5) hits.push(n);
    }
    hits.sort((m, n) => dist(a, m) - dist(a, n));
    const chain = [a, ...hits, b];
    for (let i = 1; i < chain.length; i++) link(p, chain[i - 1].id, chain[i].id);
    return b;
  }
  const tidy = p => { p.nodes = p.nodes.filter(n => p.walls.some(w => w.a === n.id || w.b === n.id)); };
  function deleteWall(p, id) { p.walls = p.walls.filter(w => w.id !== id); tidy(p); }
  /* move a corner; dropping it on another corner joins the two */
  function moveNode(p, id, q) { const n = node(p, id); n.x = q.x; n.y = q.y; }
  function mergeNode(p, id, tol = 10, apart = []) { /* apart: corners it must not join (VDRW 1.1.0: a wall's own other end) */
    const n = node(p, id), other = p.nodes.find(m => m !== n && !apart.includes(m.id) && dist(m, n) <= tol);
    if (!other) return;
    for (const w of p.walls) { if (w.a === id) w.a = other.id; if (w.b === id) w.b = other.id; }
    const seen = new Set();
    p.walls = p.walls.filter(w => { const k = Math.min(w.a, w.b) + ':' + Math.max(w.a, w.b); if (w.a === w.b || seen.has(k)) return false; seen.add(k); return true; });
    tidy(p);
  }

  const signed = pts => pts.reduce((s, a, i) => { const b = pts[(i + 1) % pts.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2;
  function centroid(pts) {
    const A = signed(pts); let x = 0, y = 0;
    pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], k = a.x * b.y - b.x * a.y; x += (a.x + b.x) * k; y += (a.y + b.y) * k; });
    return { x: x / (6 * A), y: y / (6 * A) };
  }
  function inside(q, pts) {
    let c = false;
    pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; if ((a.y > q.y) !== (b.y > q.y) && q.x < a.x + (q.y - a.y) / (b.y - a.y) * (b.x - a.x)) c = !c; });
    return c;
  }
  /* closed spaces: walk the walls keeping the room on one side */
  function rooms(p) {
    let walls = p.walls.slice(), changed = true;
    while (changed) { /* a wall with a free end closes nothing */
      const deg = {};
      walls.forEach(w => { deg[w.a] = (deg[w.a] || 0) + 1; deg[w.b] = (deg[w.b] || 0) + 1; });
      const kept = walls.filter(w => deg[w.a] > 1 && deg[w.b] > 1);
      changed = kept.length !== walls.length; walls = kept;
    }
    const at = new Map(p.nodes.map(n => [n.id, n])), next = {}, group = {};
    const root = i => (group[i] === i ? i : (group[i] = root(group[i])));
    walls.forEach(w => {
      for (const [a, b] of [[w.a, w.b], [w.b, w.a]]) { (next[a] ||= []).push(b); if (group[a] === undefined) group[a] = a; }
      group[root(w.a)] = root(w.b);
    });
    const ang = (a, b) => Math.atan2(at.get(b).y - at.get(a).y, at.get(b).x - at.get(a).x);
    for (const a in next) next[a].sort((m, n) => ang(+a, m) - ang(+a, n));
    const used = new Set(), faces = [];
    for (const key in next) for (const first of next[key]) {
      let a = +key, b = first; const ids = [];
      while (!used.has(a + '>' + b)) {
        used.add(a + '>' + b); ids.push(a);
        const l = next[b], c = l[(l.indexOf(a) - 1 + l.length) % l.length];
        a = b; b = c;
      }
      if (ids.length < 3) continue;
      const pts = ids.map(i => at.get(i));
      if (signed(pts) > EPS) faces.push({ ids, pts, area: signed(pts), centre: centroid(pts), group: root(ids[0]) });
    }
    /* a separate loop drawn inside a room is a room inside a room */
    for (const f of faces) f.within = faces.filter(o => o.group !== f.group && o.area > f.area && inside(f.pts[0], o.pts)).sort((x, y) => x.area - y.area)[0] || null;
    for (const f of faces) f.net = f.area;
    for (const f of faces) if (f.within && !faces.some(o => o !== f && o.group === f.group && o.within !== f.within)) f.within.net -= f.area;
    for (const f of faces) {
      const label = p.names.find(n => inside(n, f.pts) && !faces.some(o => o.within === f && inside(n, o.pts)));
      /* VDRW 1.3.1: when a missing wall leaves two named places in one space, both are named ("Toilet + Living room"), not just the first.
         Places that can be left out of the centre keep the old rule, so no calculation changes. */
      const all = [...new Set(p.names.filter(n => inside(n, f.pts) && !faces.some(o => o.within === f && inside(n, o.pts))).map(n => n.name))];
      f.name = all.length > 1 && !all.some(n => /^(Balcony|Verandah|Terrace|Courtyard|Stairs|Shaft|Lift|Garage|Open area)$/.test(n)) ? all.join(' + ') : label ? label.name : '';
    }
    return faces.sort((a, b) => a.centre.y - b.centre.y || a.centre.x - b.centre.x);
  }
  /* +1 floor to add, -1 a space left out from inside a counted room, 0 nothing */
  const weight = (f, skip) => {
    const around = f.within && !skip(f.within);
    return skip(f) ? (around ? -1 : 0) : around ? 0 : 1; /* 0: already counted in the room around it */
  };
  /* centre of gravity of the whole drawn floor */
  function gravity(faces, skip = () => false) {
    let A = 0, x = 0, y = 0;
    for (const f of faces) {
      const a = f.area * weight(f, skip);
      A += a; x += f.centre.x * a; y += f.centre.y * a;
    }
    return A > EPS ? { x: x / A, y: y / A, area: A } : null;
  }
  function setName(p, face, name) {
    p.names = p.names.filter(n => !inside(n, face.pts));
    if (!name) return;
    /* a point surely inside, even for an L-shaped room */
    let q = face.centre;
    if (!inside(q, face.pts)) {
      const P = face.pts;
      for (let i = 0; i < P.length && !inside(q, P); i++) {
        const a = P[i], b = P[(i + 1) % P.length], c = P[(i + 2) % P.length];
        q = { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 };
      }
    }
    p.names.push({ x: q.x, y: q.y, name });
  }

  /* VDRW CHG-VDRW-20261231-002: a point that is in this closed space and in no space drawn inside it, so that a name put
     there names this space and no other. The centre when it will do, else the middle of the widest stretch of it. Used for
     naming and for where a name is written; it takes no part in any calculation. */
  function pointIn(f, faces) {
    const rings = [f, ...faces.filter(g => g.within === f)].map(g => g.pts);
    const sides = rings.flatMap(r => r.map((a, i) => [a, r[(i + 1) % r.length]]));
    const c = f.centre;
    if (inside(c, f.pts) && !rings.slice(1).some(r => inside(c, r)) && sides.every(([a, b]) => dist(c, onSegment(c, a, b)) > 1)) return c;
    const ys = [...new Set(rings.flat().map(q => q.y))].sort((a, b) => a - b);
    let best = null;
    for (let i = 1; i < ys.length; i++) {
      const y = (ys[i - 1] + ys[i]) / 2, xs = sides.filter(([a, b]) => (a.y > y) !== (b.y > y)).map(([a, b]) => a.x + (y - a.y) / (b.y - a.y) * (b.x - a.x)).sort((a, b) => a - b);
      for (let j = 1; j < xs.length; j += 2) {
        const size = Math.min(xs[j] - xs[j - 1], ys[i] - ys[i - 1]);
        if (!best || size > best.size) best = { size, x: (xs[j - 1] + xs[j]) / 2, y };
      }
    }
    return best ? { x: best.x, y: best.y } : c;
  }

  /* ---- doors and windows live on a wall at position t ---- */
  function openingPoint(p, o) {
    const w = p.walls.find(x => x.id === o.wall); if (!w) return null;
    const a = node(p, w.a), b = node(p, w.b);
    return { x: a.x + (b.x - a.x) * o.t, y: a.y + (b.y - a.y) * o.t };
  }
  function nearestWall(p, q) {
    let best = null;
    for (const w of p.walls) {
      const h = onSegment(q, node(p, w.a), node(p, w.b)), d = dist(h, q);
      if (!best || d < best.d) best = { d, wall: w, t: h.t };
    }
    return best;
  }
  /* after walls are cut or joined, put each opening back where it was */
  function keepOpenings(p, openings, change) {
    const at = openings.map(o => openingPoint(p, o));
    const result = change();
    openings.forEach((o, i) => { const n = at[i] && nearestWall(p, at[i]); o.wall = n && n.d < 3 ? n.wall.id : null; if (o.wall !== null) o.t = n.t; });
    return result;
  }
  /* ---- directions: north is the compass bearing of the top of the drawing ---- */
  const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const bearing = (c, q, north) => ((Math.atan2(q.x - c.x, c.y - q.y) * 180 / Math.PI + north) % 360 + 360) % 360;
  const zone = deg => DIRS[Math.round(deg / 22.5) % 16];
  const gate = deg => { const k = Math.floor(((deg + 45) % 360) / 11.25); return 'NESW'[Math.floor(k / 8)] + (k % 8 + 1); };
  /* compass readings go round a circle: the average of 359 and 1 is 0, not 180 */
  const turn = d => ((d % 360) + 360) % 360;
  const apart = (a, b) => Math.abs(turn(a - b + 180) - 180);
  function meanAngle(list) {
    if (!list.length) return null;
    const sum = f => list.reduce((s, d) => s + f(d * Math.PI / 180), 0), y = sum(Math.sin), x = sum(Math.cos);
    return Math.hypot(x, y) < 1e-6 ? null : turn(Math.atan2(y, x) * 180 / Math.PI);
  }
  /* readings taken at the main entrance facing in, then facing out. facing = the way into the house;
     gap = how far the two sets are from being exactly opposite */
  function compass(inside, outside) {
    const nums = l => (l || []).filter(v => v !== '' && v != null && isFinite(v)).map(Number).filter(v => v >= 0 && v <= 360);
    const i = nums(inside), o = nums(outside), a = meanAngle(i), b = meanAngle(o);
    const back = b === null ? null : turn(b - 180);
    const spread = (l, m) => (m === null ? 0 : Math.max(0, ...l.map(v => apart(v, m))));
    return {
      a, b, count: i.length + o.length,
      facing: a === null || back === null ? null : meanAngle([a, back]),
      gap: a === null || back === null ? null : apart(a, back),
      spread: Math.max(spread(i, a), spread(o, b))
    };
  }

  /* floor area in each of the 16 zones seen from the centre */
  function shares(faces, c, north, skip = () => false) {
    const clip = (poly, deg, keep) => {
      const a = (deg - north) * Math.PI / 180, ux = Math.sin(a), uy = -Math.cos(a), side = q => keep * (ux * (q.y - c.y) - uy * (q.x - c.x)), out = [];
      poly.forEach((q, i) => { const r = poly[(i + 1) % poly.length], s = side(q), t = side(r); if (s >= 0) out.push(q); if (s * t < 0) { const k = s / (s - t); out.push({ x: q.x + (r.x - q.x) * k, y: q.y + (r.y - q.y) * k }); } });
      return out;
    };
    return DIRS.map((_, k) => Math.max(0, faces.reduce((sum, f) => { const w = weight(f, skip); return w ? sum + w * Math.abs(signed(clip(clip(f.pts, k * 22.5 - 11.25, 1), k * 22.5 + 11.25, -1))) : sum; }, 0)));
  }

  /* VDRW 1.1.0 (CHG-VDRW-20261214-001): helpers for the "Edit plan" drag. They only add; nothing above changed. */
  /* move a whole wall: both its corners go together. "start" holds the corners as they were when the drag began,
     so a long drag never drifts. A straight wall slides only sideways, so it stays straight. */
  function moveWall(p, id, start, dx, dy) {
    const w = p.walls.find(x => x.id === id); if (!w) return;
    const a = node(p, w.a), b = node(p, w.b);
    if (Math.abs(start.a.y - start.b.y) < EPS) dx = 0; else if (Math.abs(start.a.x - start.b.x) < EPS) dy = 0;
    a.x = start.a.x + dx; a.y = start.a.y + dy; b.x = start.b.x + dx; b.y = start.b.y + dy;
  }
  /* slide a door or window to the point q: it stays on its wall (position kept between 2% and 98%), jumps to another
     wall only when q is clearly nearer to that one, and settles on the middle when close to it. Returns false if no wall. */
  function slideOpening(p, o, q, tol = 10) {
    const cur = p.walls.find(w => w.id === o.wall), n = nearestWall(p, q);
    let wall = cur;
    /* "clearly nearer": near the new wall (within 2 x tol) and at least half a tol nearer than the wall it is on now */
    const dCur = cur ? dist(onSegment(q, node(p, cur.a), node(p, cur.b)), q) : Infinity;
    if (n && (!cur || (n.wall.id !== cur.id && n.d <= tol * 2 && n.d + tol / 2 < dCur))) wall = n.wall;
    if (!wall) return false;
    let t = Math.min(0.98, Math.max(0.02, onSegment(q, node(p, wall.a), node(p, wall.b)).t));
    if (Math.abs(t - 0.5) <= 0.03) t = 0.5;
    o.wall = wall.id; o.t = t;
    return true;
  }
  /* did the centre of gravity really move? a and b are centres (or null when there is no closed room) */
  function centreMoved(a, b, tol = 0.05) {
    if (!a || !b) return !!a !== !!b;
    return dist(a, b) > tol;
  }
  const api = { meanAngle, compass, openingPoint, nearestWall, keepOpenings, DIRS, bearing, zone, gate, shares, empty, node, dist, onSegment, snap, straighten, addWall, deleteWall, moveNode, mergeNode, cross, moveWall, slideOpening, centreMoved, rooms, gravity, setName, inside, pointIn };
  if (typeof module !== 'undefined') module.exports = api; else g.Engine = api;
})(this);

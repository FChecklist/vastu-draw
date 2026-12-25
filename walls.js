/* Automatic wall and outline finding for pictures of plans (sketches, graph paper photos, printed sheets).
   Pure functions, no screen code, no outside library. Methods are textbook ones written here from scratch:
   local mean threshold on an integral image, skew search by line profiles, run length line extraction,
   morphological closing and border flood fill for the outer outline. No third-party code, model or data is used.
   The settings in P were chosen on a tuning set of drawings with hand-marked truth (see tools/score.js).
   detect(rgba, w, h) -> { walls: [{x1,y1,x2,y2}], outline: [{x,y}], angle } in the pixels of the picture given. */
(function (root) {
  "use strict";
  const P = {
    work: 900,       /* long side of the working copy: averaging down fades thin grid lines */
    window: 0.035,   /* half window of the local mean, of the long side */
    contrast: 22,    /* how much darker than its surroundings a pencil or ink pixel must be */
    colour: 90,      /* max minus min channel above which a pixel is an overlay colour, not a wall */
    minLen: 0.05,   /* shortest line piece, of the long side */
    gap: 0.004,      /* break bridged inside one stroke */
    join: 0.08,      /* break bridged between two pieces of one wall (a door gap) */
    merge: 0.014,    /* parallel lines this close are the two faces or the retraced strokes of one wall */
    reach: 0.018,    /* an end this close to a crossing wall is carried to it */
    close: 0.03,     /* closing radius used to find the outer outline */
    lone: 0.3,       /* a line touching nothing must be at least this long */
    trim: 0.05,      /* a tail this short past the last crossing wall is cut off */
    thick: 0.003,    /* where most walls are thick (two faces, heavy pen), thinner lines than this are left out */
    crossings: 0.14, /* a line meeting only one other must be this long (dimension ticks, furniture) */
    stripes: 3,      /* this many parallel neighbours side by side are floor boards, stairs or hatching */
    group: 0.55,     /* a connected group with less than this share of the biggest one is left out */
    clean: 0.5,      /* more than this share of pure white: a clean page, read by the earlier rules */
    frame: 0.12,     /* how near the edge a sheet frame can be */
    frameLong: 0.6,  /* and how long its sides are at least */
    ring: 0.5,       /* walls closing less than this share of the outline get its sides as walls */
    cover: 0.5       /* if the outline covers at least this share of the box round the walls */
  };

  /* grey working copy; strongly coloured pixels become paper */
  function shrink(rgba, w, h, p) {
    const k = Math.min(1, p.work / Math.max(w, h)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
    const sum = new Float64Array(W * H), n = new Uint32Array(W * H);
    for (let y = 0; y < h; y++) {
      const Y = Math.min(H - 1, Math.floor(y * k));
      for (let x = 0; x < w; x++) {
        const i = 4 * (y * w + x), r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
        const colour = Math.max(r, g, b) - Math.min(r, g, b) > p.colour;
        const at = Y * W + Math.min(W - 1, Math.floor(x * k));
        sum[at] += colour || rgba[i + 3] < 128 ? 255 : (r * 3 + g * 6 + b) / 10;
        n[at]++;
      }
    }
    const grey = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) grey[i] = n[i] ? sum[i] / n[i] : 255;
    return { grey, W, H, k };
  }

  /* ink: clearly darker than the paper around it, so shadows on a photo do not count */
  function threshold(grey, W, H, p) {
    const S = new Float64Array((W + 1) * (H + 1)), r = Math.max(6, Math.round(p.window * Math.max(W, H)));
    for (let y = 0; y < H; y++) {
      let row = 0;
      for (let x = 0; x < W; x++) { row += grey[y * W + x]; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row; }
    }
    const ink = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
      const mean = (S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      ink[y * W + x] = grey[y * W + x] < mean - p.contrast ? 1 : 0;
    }
    return ink;
  }

  /* the small turn (in degrees, up to 8) at which rows and columns of ink are sharpest */
  function skew(ink, W, H) {
    const pts = [];
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (ink[y * W + x]) pts.push(x, y);
    const score = deg => {
      const t = Math.tan(deg * Math.PI / 180), rows = new Float64Array(W + H), cols = new Float64Array(W + H), off = Math.ceil(Math.abs(t) * Math.max(W, H)) + 1;
      for (let i = 0; i < pts.length; i += 2) {
        rows[Math.max(0, Math.round((pts[i + 1] - t * pts[i] + off) / 2))]++;
        cols[Math.max(0, Math.round((pts[i] + t * pts[i + 1] + off) / 2))]++;
      }
      let s = 0;
      for (let i = 0; i < rows.length; i++) s += rows[i] * rows[i] + cols[i] * cols[i];
      return s;
    };
    let best = 0, top = score(0);
    for (let d = -8; d <= 8; d += 0.5) { const s = score(d); if (s > top * 1.01) { top = s; best = d; } }
    return best;
  }

  function turned(ink, W, H, deg) {
    if (!deg) return ink;
    const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), out = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = x - W / 2, dy = y - H / 2, X = Math.round(W / 2 + c * dx - s * dy), Y = Math.round(H / 2 + s * dx + c * dy);
      if (X >= 0 && Y >= 0 && X < W && Y < H) out[y * W + x] = ink[Y * W + X];
    }
    return out;
  }

  /* level lines of one direction. get(i, j): row i, place j. Returns {at, a, b, t} */
  function runs(get, rows, cols, size, p) {
    const min = p.minLen * size, gap = Math.max(2, p.gap * size), mask = new Uint8Array(rows * cols);
    for (let i = 0; i < rows; i++) {
      let start = -1, last = -1;
      const close = () => {
        if (start >= 0 && last - start >= min) for (let j = start; j <= last; j++) mask[i * cols + j] = 1;
      };
      for (let j = 0; j < cols; j++) {
        /* one pixel up or down still counts, so a wobbly hand stroke stays one line */
        if (!(get(i, j) || (i > 0 && get(i - 1, j)) || (i < rows - 1 && get(i + 1, j)))) continue;
        if (start < 0) start = j;
        else if (j - last > gap) { close(); start = j; }
        last = j;
      }
      close();
    }
    const seen = new Uint8Array(rows * cols), out = [], stack = [];
    for (let s = 0; s < rows * cols; s++) {
      if (!mask[s] || seen[s]) continue;
      let a = cols, b = 0, sum = 0, n = 0, lo = rows, hi = 0;
      stack.push(s); seen[s] = 1;
      while (stack.length) {
        const q = stack.pop(), i = (q / cols) | 0, j = q - i * cols;
        a = Math.min(a, j); b = Math.max(b, j); lo = Math.min(lo, i); hi = Math.max(hi, i); sum += i; n++;
        for (const r of [j > 0 ? q - 1 : -1, j < cols - 1 ? q + 1 : -1, q - cols, q + cols])
          if (r >= 0 && r < rows * cols && mask[r] && !seen[r]) { seen[r] = 1; stack.push(r); }
      }
      const t = n / (b - a + 1);
      /* a blob (filled shape, thick lettering) is not a line */
      if (b - a >= min && t < (b - a) * 0.25 && t < size * 0.035) out.push({ at: sum / n, a, b, t });
    }
    return out;
  }

  /* floor boards, stair treads and hatching: many level lines of much the same length side by side. A wall has two faces, not five */
  function unstripe(list, size, p) {
    if (!p.stripes) return list;
    const reach = 0.05 * size;
    return list.filter(l => list.filter(o => o !== l && Math.abs(o.at - l.at) <= reach && Math.min(l.b, o.b) - Math.max(l.a, o.a) > 0.7 * (l.b - l.a)).length < p.stripes);
  }

  /* lines that are one wall (two faces, retraced strokes, or broken at a door) become one centre line */
  function join(list, size, p) {
    const near = p.merge * size, door = p.join * size;
    const todo = list.slice().sort((x, y) => (y.b - y.a) - (x.b - x.a)), out = [];
    for (const s of todo) {
      const o = out.find(o => Math.abs(o.at - s.at) <= near && s.a - o.b <= door && o.a - s.b <= door);
      if (!o) { out.push({ at: s.at, a: s.a, b: s.b, lo: s.at, hi: s.at, t: s.t }); continue; }
      o.lo = Math.min(o.lo, s.at); o.hi = Math.max(o.hi, s.at);
      o.at = (o.lo + o.hi) / 2; o.t = Math.max(o.t, s.t); o.a = Math.min(o.a, s.a); o.b = Math.max(o.b, s.b);
    }
    return out;
  }

  /* carry ends to crossing walls, then drop short lines that touch nothing and groups far smaller than the plan */
  function tidy(hs, vs, size, p) {
    const reach = p.reach * size;
    const stretch = (list, cross) => list.forEach(s => cross.forEach(c => {
      if (s.at < c.a - reach || s.at > c.b + reach) return;
      if (Math.abs(s.a - c.at) <= reach) s.a = c.at;
      if (Math.abs(s.b - c.at) <= reach) s.b = c.at;
    }));
    stretch(hs, vs); stretch(vs, hs);
    const cut = (list, cross) => list.forEach(s => {
      const at = cross.filter(c => s.at >= c.a - reach && s.at <= c.b + reach && c.at >= s.a - reach && c.at <= s.b + reach).map(c => c.at);
      if (at.length < 2) return;
      const lo = Math.min(...at), hi = Math.max(...at), tail = p.trim * size;
      if (lo - s.a > 0 && lo - s.a < tail) s.a = lo;
      if (s.b - hi > 0 && s.b - hi < tail) s.b = hi;
    });
    cut(hs, vs); cut(vs, hs);
    const all = hs.map(s => Object.assign(s, { d: "h" })).concat(vs.map(s => Object.assign(s, { d: "v" })));
    const group = all.map((_, i) => i), find = i => (group[i] === i ? i : (group[i] = find(group[i])));
    all.forEach((h, i) => h.d === "h" && all.forEach((v, j) => {
      if (v.d === "v" && v.at >= h.a - reach && v.at <= h.b + reach && h.at >= v.a - reach && h.at <= v.b + reach) group[find(i)] = find(j);
    }));
    const length = {}, members = {};
    all.forEach((s, i) => { const g = find(i); length[g] = (length[g] || 0) + s.b - s.a; members[g] = (members[g] || 0) + 1; });
    const top = Math.max(0, ...Object.values(length));
    return all.filter((s, i) => {
      const g = find(i);
      if (members[g] === 1) return s.b - s.a >= p.lone * size;
      const meets = all.filter(c => c.d !== s.d && s.at >= c.a - reach && s.at <= c.b + reach && c.at >= s.a - reach && c.at <= s.b + reach).length;
      if (meets < 2 && s.b - s.a < p.crossings * size) return false;
      return length[g] >= top * p.group;
    });
  }

  /* the outer outline: thicken the walls until near-miss gaps close, flood the outside, walk round what is left */
  function outline(lines, W, H, size, p) {
    const step = 3, gw = Math.ceil(W / step) + 2, gh = Math.ceil(H / step) + 2, r = Math.max(1, Math.round(p.close * size / step));
    const solid = new Uint8Array(gw * gh);
    for (const s of lines) {
      for (let j = s.a; j <= s.b; j++) {
        const x = Math.round((s.d === "h" ? j : s.at) / step) + 1, y = Math.round((s.d === "h" ? s.at : j) / step) + 1;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          const X = x + dx, Y = y + dy;
          if (X >= 0 && Y >= 0 && X < gw && Y < gh) solid[Y * gw + X] = 1;
        }
      }
    }
    /* flood from the border */
    const out = new Uint8Array(gw * gh), stack = [];
    const push = q => { if (!out[q] && !solid[q]) { out[q] = 1; stack.push(q); } };
    for (let x = 0; x < gw; x++) { push(x); push((gh - 1) * gw + x); }
    for (let y = 0; y < gh; y++) { push(y * gw); push(y * gw + gw - 1); }
    const beside = q => [q % gw ? q - 1 : -1, q % gw < gw - 1 ? q + 1 : -1, q - gw, q + gw].filter(n => n >= 0 && n < gw * gh);
    while (stack.length) for (const n of beside(stack.pop())) push(n);
    /* shrink back by the same amount */
    let inside = out.map(v => 1 - v);
    for (let k = 0; k < r; k++) inside = inside.map((v, q) => (v && beside(q).every(n => inside[n]) ? 1 : 0));
    /* largest piece */
    const seen = new Uint8Array(gw * gh);
    let best = [];
    for (let s = 0; s < gw * gh; s++) {
      if (!inside[s] || seen[s]) continue;
      const got = [s]; seen[s] = 1;
      for (let i = 0; i < got.length; i++) for (const n of beside(got[i])) if (inside[n] && !seen[n]) { seen[n] = 1; got.push(n); }
      if (got.length > best.length) best = got;
    }
    if (best.length < 20) return [];
    const piece = new Uint8Array(gw * gh);
    for (const q of best) piece[q] = 1;
    /* walk the boundary with the piece on the right hand side */
    const on = (x, y) => x >= 0 && y >= 0 && x < gw && y < gh && piece[y * gw + x];
    const first = best.reduce((m, q) => Math.min(m, q)), sx = first % gw, sy = (first / gw) | 0;
    const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    /* cell corners: the two cells ahead of a corner for each heading (left one, right one) */
    const ahead = [[[0, -1], [0, 0]], [[0, 0], [-1, 0]], [[-1, 0], [-1, -1]], [[-1, -1], [0, -1]]];
    let x = sx, y = sy, d = 0;
    const pts = [];
    for (let i = 0; i < gw * gh; i++) {
      const [l, rt] = ahead[d], L = on(x + l[0], y + l[1]), R = on(x + rt[0], y + rt[1]);
      const nd = L ? (d + 3) % 4 : R ? d : (d + 1) % 4;
      if (nd !== d) { pts.push({ x: (x - 1.5) * step + step / 2, y: (y - 1.5) * step + step / 2 }); d = nd; }
      x += DIR[d][0]; y += DIR[d][1];
      if (x === sx && y === sy) { pts.push({ x: (x - 1.5) * step + step / 2, y: (y - 1.5) * step + step / 2 }); break; }
    }
    return simplify(pts, Math.max(step * 2, size * 0.008));
  }
  function simplify(pts, tol) {
    if (pts.length < 4) return pts;
    const far = (a, b, p) => {
      const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
    };
    const cut = list => {
      let at = 0, most = 0;
      for (let i = 1; i < list.length - 1; i++) { const f = far(list[0], list[list.length - 1], list[i]); if (f > most) { most = f; at = i; } }
      return most > tol ? cut(list.slice(0, at + 1)).slice(0, -1).concat(cut(list.slice(at))) : [list[0], list[list.length - 1]];
    };
    let m = 1;
    for (let i = 1; i < pts.length; i++) if (Math.hypot(pts[i].x - pts[0].x, pts[i].y - pts[0].y) > Math.hypot(pts[m].x - pts[0].x, pts[m].y - pts[0].y)) m = i;
    return cut(pts.slice(0, m + 1)).slice(0, -1).concat(cut(pts.slice(m).concat(pts[0])).slice(0, -1));
  }

  function fresh(rgba, w, h, options) {
    const p = Object.assign({}, P, options);
    const { grey, W, H, k } = shrink(rgba, w, h, p), size = Math.max(W, H);
    let ink = threshold(grey, W, H, p);
    const angle = skew(ink, W, H);
    ink = turned(ink, W, H, angle);
    let hs = runs((y, x) => ink[y * W + x], H, W, size, p), vs = runs((x, y) => ink[y * W + x], W, H, size, p);
    /* a sheet border: long lines hugging the edge of the picture are not walls */
    const inner = (list, long, across) => list.filter(l => !((l.at < 0.04 * across || l.at > 0.96 * across) && l.b - l.a > 0.5 * long));
    hs = join(inner(unstripe(hs, size, p), W, H), size, p); vs = join(inner(unstripe(vs, size, p), H, W), size, p);
    const wide = l => Math.max(l.t, l.hi - l.lo + l.t) >= p.thick * size, all = hs.concat(vs), length = list => list.reduce((n, l) => n + l.b - l.a, 0);
    if (p.thick && length(all.filter(wide)) > length(all) * 0.45) { hs = hs.filter(wide); vs = vs.filter(wide); }
    const lines = tidy(hs, vs, size, p);
    const ring = outline(lines, W, H, size, p);
    /* back to the pixels of the picture given */
    const a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const back = (x, y) => ({ x: (W / 2 + c * (x - W / 2) - s * (y - H / 2)) / k, y: (H / 2 + s * (x - W / 2) + c * (y - H / 2)) / k });
    const walls = lines.map(l => {
      const p1 = l.d === "h" ? back(l.a, l.at) : back(l.at, l.a), p2 = l.d === "h" ? back(l.b, l.at) : back(l.at, l.b);
      return { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
    });
    return { walls, outline: ring.map(q => back(q.x, q.y)), angle };
  }

  const engine = () => root.Engine || require("./engine.js");

  /* a clean page (CAD print, scan) is mostly pure white; a photo or a pencil sketch is not */
  function whiteShare(rgba) {
    let white = 0, all = 0;
    for (let i = 0; i < rgba.length; i += 64) { all++; if (rgba[i + 1] >= 240) white++; }
    return white / all;
  }

  /* a sheet frame: long lines near at least three edges of the picture */
  function unframe(walls, w, h, p) {
    const side = l => {
      const level = Math.abs(l.y2 - l.y1) < Math.abs(l.x2 - l.x1), at = level ? (l.y1 + l.y2) / 2 / h : (l.x1 + l.x2) / 2 / w;
      const long = Math.hypot(l.x2 - l.x1, l.y2 - l.y1) > p.frameLong * (level ? w : h);
      return long && at < p.frame ? (level ? "top" : "left") : long && at > 1 - p.frame ? (level ? "bottom" : "right") : "";
    };
    let sides = walls.map(side);
    /* rooms are built against real outer walls, never against a sheet frame: a long edge line that other walls meet is kept */
    const touch = p.reach * Math.max(w, h);
    const meets = (f, i) => walls.some((l, j) => !sides[j] && [[l.x1, l.y1], [l.x2, l.y2]].some(([x, y]) => {
      const dx = f.x2 - f.x1, dy = f.y2 - f.y1, t = Math.max(0, Math.min(1, ((x - f.x1) * dx + (y - f.y1) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - f.x1 - t * dx, y - f.y1 - t * dy) <= touch;
    }));
    sides = sides.map((v, i) => (v && !meets(walls[i], i) ? v : ""));
    return new Set(sides.filter(Boolean)).size >= 3 ? walls.filter((_, i) => !sides[i]) : walls;
  }

  /* the floor area the drawing screen will find inside these walls */
  function closed(walls, w) {
    const E = engine(), plan = E.empty(), tol = 0.7 * w / 70;
    for (const l of walls) E.addWall(plan, { x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }, tol);
    return E.rooms(plan).filter(f => !f.within).reduce((n, f) => n + f.area, 0);
  }

  /* The drawing screen only shows an outline that the walls close. When they close far less than the outline found,
     the sides of that outline are added as walls, and the walls they replace are left out. */
  function enclose(walls, w, h, p) {
    if (!p.ring || !walls.length) return { walls, outline: [] };
    const k = Math.min(1, p.work / Math.max(w, h)), size = Math.max(w, h) * k;
    const level = walls.map(l => Math.abs(l.y2 - l.y1) < Math.abs(l.x2 - l.x1)
      ? { d: "h", at: (l.y1 + l.y2) / 2 * k, a: Math.min(l.x1, l.x2) * k, b: Math.max(l.x1, l.x2) * k }
      : { d: "v", at: (l.x1 + l.x2) / 2 * k, a: Math.min(l.y1, l.y2) * k, b: Math.max(l.y1, l.y2) * k });
    const ring = outline(level, Math.round(w * k), Math.round(h * k), size, p).map(q => ({ x: q.x / k, y: q.y / k }));
    const area = Math.abs(ring.reduce((n, a, i) => { const b = ring[(i + 1) % ring.length]; return n + a.x * b.y - b.x * a.y; }, 0)) / 2;
    if (ring.length < 3 || closed(walls, w) >= p.ring * area) return { walls, outline: ring };
    const sides = ring.map((a, i) => { const b = ring[(i + 1) % ring.length]; return { x1: a.x, y1: a.y, x2: b.x, y2: b.y }; });
    const near = p.reach * Math.max(w, h);
    const off = (x, y, s) => {
      const dx = s.x2 - s.x1, dy = s.y2 - s.y1, t = Math.max(0, Math.min(1, ((x - s.x1) * dx + (y - s.y1) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - s.x1 - t * dx, y - s.y1 - t * dy);
    };
    const inner = walls.filter(l => !sides.some(s => off(l.x1, l.y1, s) <= near && off(l.x2, l.y2, s) <= near && off((l.x1 + l.x2) / 2, (l.y1 + l.y2) / 2, s) <= near));
    const joined = sides.concat(inner), xs = walls.flatMap(l => [l.x1, l.x2]), ys = walls.flatMap(l => [l.y1, l.y2]);
    /* only an outline that covers most of what was found, and that the screen does close, is worth adding */
    const spread = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
    if (area < p.cover * spread || closed(joined, w) < p.ring * area) return { walls, outline: ring };
    return { walls: joined, outline: ring };
  }

  /* options.today: the walls the earlier rules find. A clean page keeps them, so it is never read worse than before */
  function detect(rgba, w, h, options) {
    const p = Object.assign({}, P, options);
    const clean = p.today && whiteShare(rgba) > p.clean;
    const found = clean ? { walls: p.today, angle: 0 } : fresh(rgba, w, h, p);
    const framed = p.frame ? unframe(found.walls, w, h, p) : found.walls;
    return Object.assign({ angle: found.angle, clean: !!clean }, enclose(framed, w, h, p));
  }

  const api = { detect, whiteShare, skew, outline, simplify, defaults: P };
  if (typeof module !== "undefined") module.exports = api;
  else root.Walls = api;
})(this);

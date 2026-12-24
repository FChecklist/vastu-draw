/* Rules for reading a plan (see READING-RULES.md). Pure functions, no screen code. */
(function (root) {
  "use strict";

  /* ---------- text ---------- */
  const inchesOk = n => n >= 0 && n <= 11;
  /* 15'-2" X 22'-5"  -> feet. Inch and foot marks are often misread, so only digits and the X are trusted. */
  function parseSize(text) {
    const t = String(text).trim();
    const metric = t.match(/^\D{0,3}(\d{1,2}\.\d{1,2})\s*M?\s*[xX×*]\s*(\d{1,2}\.\d{1,2})\s*M?\W*$/i);
    if (metric) return { a: +metric[1] * 3.28084, b: +metric[2] * 3.28084, text: t };
    const mm = t.match(/^(\d{3,5})\s*(?:MM)?\s*[xX×]\s*(\d{3,5})\s*(?:MM)?$/i);
    if (mm && [mm[1], mm[2]].every(v => v >= 600 && v <= 30000)) return { a: mm[1] / 304.8, b: mm[2] / 304.8, text: t };
    if (!/['’°]/.test(t) || !/[xX×]/.test(t)) return null;
    const raw = t.split(/[xX×](?:\s*[xX×])*/);
    if (raw.length !== 2) return null;
    const feet = side => {
      const s = (side.match(/\d+/g) || []).map(Number);
      /* 12' with no inches counts only when nothing else follows the foot mark */
      if (s.length === 1 && /\d\s*['’]\s*$/.test(side.trim()) && s[0] >= 2 && s[0] <= 200) return s[0];
      return s.length === 2 && s[0] >= 2 && s[0] <= 200 && inchesOk(s[1]) ? s[0] + s[1] / 12 : null;
    };
    const a = feet(raw[0]), b = feet(raw[1]);
    return a && b ? { a, b, text: t } : null;
  }
  /* a single length typed by the user: 22'5, 22 ft 5, 22.4 */
  function parseLength(text) {
    const t = String(text).trim();
    if (/^\d+(\.\d+)?$/.test(t)) return +t;
    const m = t.match(/^(\d+)\s*(?:'|’|ft|feet|-|\s)\s*-?\s*(\d{1,2})?\s*(?:"|”|''|in|inch|inches)?$/i);
    return m && inchesOk(+(m[2] || 0)) ? +m[1] + (m[2] || 0) / 12 : null;
  }

  const NAMES = [
    ["Drawing room", /DRAWING/], ["Dining room", /DIN+ING|DINETTE/], ["Entrance", /FOYER|LOBBY|ENTRANCE|\bENTRY\b|VESTIBULE|RECEPTION/],
    ["Living room", /LIVING|LOUNGE|SITTING|PARLOU?R|GREAT\s*ROOM|FAMILY\s*R/], ["Passage", /PASSAGE|CORRIDOR/], ["Living room", /\bHALL\b/],
    ["Bedroom", /BED\s*R|^BED$|BEDROOM|MASTER\s*BED|CHAMBER/], ["Kitchen", /KITCHEN|^KIT\.?$/], ["Toilet", /TOILET|\bW\.? ?C\.?\b|LAVATORY|POWDER/],
    ["Bathroom", /BATH|SHOWER/], ["Puja room", /PUJA|POOJA|MANDIR|PRAYER/], ["Study", /STUDY|LIBRARY/], ["Office", /OFFICE|CABIN|CONFERENCE|MEETING/],
    ["Utility", /UTILITY|LAUNDRY|WASH\s*(AREA|ROOM)/], ["Store room", /STOR(E|AGE)|PANTRY|CLOSET|\bCLO\b|WARDROBE|GODOWN|WAREHOUSE/],
    ["Work area", /WORK\s*(SHOP|AREA)|PRODUCTION|ASSEMBLY|MACHINE\s*(ROOM|AREA|HALL)/], ["Terrace", /TERR?ACE|TERRECE/], ["Balcony", /BALCON|^BAL\.?$/],
    ["Verandah", /VERAND|PORCH|PATIO|\bDECK\b|SIT\s*OUT/], ["Courtyard", /COURT\s*YARD|COURT$/], ["Stairs", /STAIR/], ["Lift", /\bLIFT\b|ELEVATOR/],
    ["Shaft", /SHAFT|\bDUCT\b/], ["Garage", /GARAGE|PARKING|CAR\s*PORT/], ["Open area", /OPEN\s*(SPACE|AREA|TO\s*SKY)|\bLAWN\b|GARDEN/]
  ];
  function roomName(text) {
    const t = String(text).toUpperCase().replace(/[^A-Z. ]+/g, " ").trim();
    if (!t || t.length > 24) return null;
    const hit = NAMES.find(n => n[1].test(t));
    return hit ? hit[0] : null;
  }

  /* items: [{text,x,y,w,h}] -> what the page says */
  function understand(items) {
    const out = { rooms: [], sizes: [], floor: "", area: "", other: [] };
    for (const it of items) {
      const c = { x: it.x + it.w / 2, y: it.y + it.h / 2, w: it.w, h: it.h, text: it.text };
      const size = parseSize(it.text), name = roomName(it.text);
      const area = it.text.match(/([\d.,]+)\s*(SQ\.?\s*(M|FT|FEET|MT|YD)\w*)/i);
      const floor = it.text.match(/\b(BASEMENT|STILT|GROUND|LOWER|UPPER|FIRST|SECOND|THIRD|TYPICAL)\b.*\b(FLOOR|PENT\s*HOUSE|PLAN)\b/i);
      if (size) out.sizes.push(Object.assign(c, size));
      else if (area) out.area = out.area ? out.area + " / " + area[0] : area[0];
      else if (floor) out.floor = floor[0];
      else if (name) out.rooms.push(Object.assign(c, { name }));
      else out.other.push(c);
    }
    return out;
  }

  /* ---------- straighten a photo (VDRW 1.3.0) ---------- */
  /* four corners in order: top left, top right, bottom right, bottom left. True when they make a shape that does not cross itself */
  function goodQuad(p) {
    return [0, 1, 2, 3].every(i => {
      const a = p[i], b = p[(i + 1) % 4], c = p[(i + 2) % 4];
      return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) > 0;
    });
  }
  /* the size of the flat page: the longer of each pair of opposite sides, not more than max */
  function flatSize(p, max) {
    const d = (i, j) => Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y);
    const w = Math.max(d(0, 1), d(3, 2)), h = Math.max(d(1, 2), d(0, 3)), k = Math.min(1, max / Math.max(w, h));
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
  }
  /* a point (u, v) of the unit square to the matching point of the four corners (perspective mapping) */
  function quadMap(p) {
    const [a0, a1, a2, a3] = p, sx = a0.x - a1.x + a2.x - a3.x, sy = a0.y - a1.y + a2.y - a3.y;
    const dx1 = a1.x - a2.x, dx2 = a3.x - a2.x, dy1 = a1.y - a2.y, dy2 = a3.y - a2.y, den = dx1 * dy2 - dx2 * dy1 || 1;
    const g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den;
    const a = a1.x - a0.x + g * a1.x, b = a3.x - a0.x + h * a3.x, d = a1.y - a0.y + g * a1.y, e = a3.y - a0.y + h * a3.y;
    return (u, v) => { const w = g * u + h * v + 1; return { x: (a * u + b * v + a0.x) / w, y: (d * u + e * v + a0.y) / w }; };
  }
  /* fills out (W x H, rgba) with the part of src (w x h, rgba) inside the four corners */
  function warp(src, w, h, p, out, W, H) {
    const map = quadMap(p);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const q = map((x + 0.5) / W, (y + 0.5) / H);
      const i = 4 * (Math.max(0, Math.min(h - 1, Math.floor(q.y))) * w + Math.max(0, Math.min(w - 1, Math.floor(q.x)))), o = 4 * (y * W + x);
      out[o] = src[i]; out[o + 1] = src[i + 1]; out[o + 2] = src[i + 2]; out[o + 3] = src[i + 3];
    }
    return out;
  }

  /* ---------- lines ---------- */
  /* dark, colourless pixels; stamps and signatures are dropped. rgba -> {grey, ink} */
  function clean(rgba, w, h) {
    const grey = new Uint8Array(w * h), ink = new Uint8Array(w * h);
    /* VDRW 1.3.1: a phone photo can be dim or half shaded, so "dark" is judged against the paper round it (brightest tenth of each tile
       and its neighbours). Wherever the paper is 185 or brighter the limit is 175, as before, so faint lines on off-white paper are kept. */
    const T = 64, cols = Math.ceil(w / T), rows = Math.ceil(h / T), paper = new Uint8Array(cols * rows);
    for (let ty = 0; ty < rows; ty++) for (let tx = 0; tx < cols; tx++) {
      const seen = new Uint32Array(256);
      let n = 0;
      for (let y = ty * T; y < Math.min(h, ty * T + T); y += 2) for (let x = tx * T; x < Math.min(w, tx * T + T); x += 2) {
        const i = 4 * (y * w + x);
        seen[(rgba[i] * 3 + rgba[i + 1] * 6 + rgba[i + 2]) / 10 | 0]++; n++;
      }
      let v = 255;
      for (let more = n / 10; v > 0 && (more -= seen[v]) >= 0; v--);
      paper[ty * cols + tx] = v;
    }
    const limit = Array.from(paper, (_, k) => {
      let best = 120;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = (k % cols) + dx, y = Math.floor(k / cols) + dy;
        if (x >= 0 && y >= 0 && x < cols && y < rows) best = Math.max(best, paper[y * cols + x]);
      }
      return best >= 185 ? 175 : best * 0.875;
    });
    for (let i = 0; i < w * h; i++) {
      const r = rgba[4 * i], g = rgba[4 * i + 1], b = rgba[4 * i + 2], max = Math.max(r, g, b), colour = max - Math.min(r, g, b) > 45;
      const v = rgba[4 * i + 3] < 128 ? 255 : colour ? 255 : (r * 3 + g * 6 + b) / 10;
      grey[i] = v; ink[i] = v < limit[Math.floor(Math.floor(i / w) / T) * cols + Math.floor((i % w) / T)] ? 1 : 0;
    }
    return { grey, ink };
  }

  /* long straight runs. Lines are {at, a, b, t}: position, from, to, thickness */
  function findLines(ink, w, h, min) {
    const scan = (rows, cols, get) => {
      const done = [], open = [];
      for (let i = 0; i < rows; i++) {
        let start = -1, last = -1;
        const close = () => {
          if (start < 0 || last - start < min) return;
          /* VDRW 1.3.1: a row joins a line only when it is about as long as the row before. Without this, a thick wall swallowed the short rows of the
             walls that meet it, became "too thick" and was thrown away, so no walls were found. */
          const len = last - start;
          const l = open.find(o => i - o.i1 <= 1 && len > 0.5 * o.len && o.len > 0.5 * len && Math.min(last, o.b) - Math.max(start, o.a) > 0.7 * Math.min(len, o.b - o.a));
          if (l) { l.len = len; l.i1 = i; l.a = Math.min(l.a, start); l.b = Math.max(l.b, last); }
          else open.push({ i0: i, i1: i, a: start, b: last, len });
        };
        for (let j = 0; j < cols; j++) {
          if (!get(i, j)) continue;
          if (start < 0) start = j;
          else if (j - last > 3) { close(); start = j; }
          last = j;
        }
        close();
        for (let k = open.length - 1; k >= 0; k--) if (i - open[k].i1 > 1) done.push(open.splice(k, 1)[0]);
      }
      return done.concat(open).map(l => ({ at: (l.i0 + l.i1) / 2, a: l.a, b: l.b, t: l.i1 - l.i0 + 1 })).sort((p, q) => p.at - q.at);
    };
    return { h: scan(h, w, (y, x) => ink[y * w + x]), v: scan(w, h, (x, y) => ink[y * w + x]) };
  }

  /* take out the paper's border: only when all four sides are there and there is a drawing inside */
  function dropFrame(lines, w, h) {
    const edge = (l, long, across) => l.b - l.a > 0.8 * long && (l.at < 0.1 * across || l.at > 0.9 * across);
    const hs = lines.h.filter(l => edge(l, w, h)), vs = lines.v.filter(l => edge(l, h, w));
    const both = (list, size) => list.some(l => l.at < 0.1 * size) && list.some(l => l.at > 0.9 * size);
    if (!both(hs, h) || !both(vs, w) || lines.h.length + lines.v.length - hs.length - vs.length < 8) return lines;
    return { h: lines.h.filter(l => !hs.includes(l)), v: lines.v.filter(l => !vs.includes(l)) };
  }

  /* walls: two parallel lines a wall-thickness apart, or one thick band; stair-like groups are left out */
  function findWalls(lines, perFt) {
    const lo = perFt * 0.25, hi = perFt * 1.3, min = perFt * 1.5;
    const side = list => {
      const stripes = new Set();
      list.forEach((p, i) => {
        const near = list.filter(q => q.at > p.at && q.at - p.at < perFt * 1.2 && Math.abs(q.a - p.a) < 6 && Math.abs(q.b - p.b) < 6);
        if (near.length >= 3) { stripes.add(i); near.forEach(q => stripes.add(list.indexOf(q))); }
      });
      const found = [];
      list.forEach((p, i) => {
        if (stripes.has(i)) return;
        if (p.t >= lo && p.t <= hi * 1.5 && p.b - p.a >= min) found.push({ at: p.at, a: p.a, b: p.b });
        for (let k = i + 1; k < list.length; k++) {
          const q = list[k], d = q.at - p.at;
          if (d > hi) break;
          const a = Math.max(p.a, q.a), b = Math.min(p.b, q.b);
          if (!stripes.has(k) && d >= lo && b - a >= min) found.push({ at: (p.at + q.at) / 2, a, b });
        }
      });
      /* join pieces in one line, bridging door-sized gaps */
      found.sort((p, q) => p.at - q.at || p.a - q.a);
      const out = [];
      for (const s of found) {
        const o = out.find(o => Math.abs(o.at - s.at) <= hi * 0.8 && s.a - o.b <= perFt * 4 && o.a - s.b <= perFt * 4);
        if (o) { o.a = Math.min(o.a, s.a); o.b = Math.max(o.b, s.b); }
        else out.push({ at: s.at, a: s.a, b: s.b });
      }
      return out;
    };
    const hs = side(lines.h), vs = side(lines.v), reach = perFt * 1.5;
    /* stretch each end to a crossing wall that it nearly touches */
    const stretch = (list, cross) => list.forEach(s => cross.forEach(c => {
      if (s.at < c.a - reach || s.at > c.b + reach) return;
      if (Math.abs(s.a - c.at) <= reach) s.a = c.at;
      if (Math.abs(s.b - c.at) <= reach) s.b = c.at;
    }));
    stretch(hs, vs); stretch(vs, hs);
    return hs.map(s => ({ x1: s.a, y1: s.at, x2: s.b, y2: s.at })).concat(vs.map(s => ({ x1: s.at, y1: s.a, x2: s.at, y2: s.b })));
  }

  /* VDRW 1.3.1: the walls to suggest. When the usual rule (two lines, or one thick line) finds fewer than three, long single lines are
     taken, for hand sketches. Lines that are not walls are left out first: stair treads, ruled paper, dimension lines and the paper's border. */
  function suggestWalls(lines, perFt, w, h) {
    const reach = perFt * 1.5;
    const same = (p, q, tol) => Math.abs(p.a - q.a) <= tol && Math.abs(p.b - q.b) <= tol;
    /* stairs (four or more close together) and ruled lines or many treads (five or more evenly spaced), all with the same ends */
    const thin = l => l.t <= Math.max(5, perFt * 0.25), close = Math.max(w, h) / 15;
    const unruled = list => {
      const out = new Set();
      list.forEach(p => {
        const near = list.filter(q => q.at > p.at && q.at - p.at < perFt * 1.2 && same(p, q, 6));
        if (near.length >= 3) [p, ...near].forEach(q => out.add(q));
        const group = list.filter(q => same(p, q, Math.max(10, (p.b - p.a) * 0.05))).sort((m, n) => m.at - n.at);
        let run = 0;
        for (let k = 2; k < group.length; k++) {
          const g1 = group[k - 1].at - group[k - 2].at, g2 = group[k].at - group[k - 1].at;
          if (Math.max(g1, g2) > close || Math.abs(g1 - g2) > 0.25 * Math.max(g1, g2)) { run = k - 1; continue; }
          if (k - run >= 4) group.slice(run, k + 1).forEach(q => out.add(q));
        }
      });
      return list.filter(l => !(thin(l) && out.has(l))); /* only thin lines: a thick wall is never a tread or a ruled line */
    };
    const clean = { h: unruled(lines.h), v: unruled(lines.v) };
    const found = findWalls(clean, perFt);
    if (found.length >= 3) return found;
    let hs = clean.h.filter(l => l.b - l.a >= perFt * 3 && l.t <= perFt * 1.3);
    let vs = clean.v.filter(l => l.b - l.a >= perFt * 3 && l.t <= perFt * 1.3);
    /* a border of the paper is long, near the edge, and no inner line comes to it */
    const edge = (l, long, across) => l.b - l.a > 0.8 * long && (l.at < 0.1 * across || l.at > 0.9 * across);
    const inH = hs.filter(l => !edge(l, w, h)), inV = vs.filter(l => !edge(l, h, w));
    const joined = (s, cross) => cross.some(c => s.at >= c.a - reach && s.at <= c.b + reach && (Math.abs(c.a - s.at) <= reach || Math.abs(c.b - s.at) <= reach));
    /* when an inner line comes to any side of it, it is the plan's own outer wall and all its sides are kept */
    if (!hs.some(l => edge(l, w, h) && joined(l, inV)) && !vs.some(l => edge(l, h, w) && joined(l, inH))) { hs = inH; vs = inV; }
    /* a dimension line: the outer one of two lines with the same ends, a little apart, with no wall ending on it between its ends */
    const undimensioned = (list, cross) => {
      const middle = list.reduce((sum, l) => sum + l.at, 0) / (list.length || 1);
      return list.filter(p => !(list.some(q => q !== p && same(p, q, reach) && Math.abs(p.at - q.at) < perFt * 5 && Math.abs(p.at - middle) > Math.abs(q.at - middle)) &&
        !cross.some(c => c.at > p.a + reach && c.at < p.b - reach && (Math.abs(c.a - p.at) <= reach || Math.abs(c.b - p.at) <= reach))));
    };
    [hs, vs] = [undimensioned(hs, vs), undimensioned(vs, hs)];
    /* a wall runs from one crossing wall to another: each line is cut back to its outer crossings, and one with fewer than two is left out */
    const trim = (list, cross) => list.map(s => {
      const at = cross.filter(c => s.at >= c.a - reach && s.at <= c.b + reach && c.at >= s.a - reach && c.at <= s.b + reach).map(c => c.at);
      return at.length > 1 && Math.max(...at) - Math.min(...at) > reach ? { at: s.at, a: Math.min(...at), b: Math.max(...at) } : null;
    }).filter(Boolean);
    for (let n = 0; n < 4; n++) [hs, vs] = [trim(hs, vs), trim(vs, hs)];
    const single = hs.map(l => ({ x1: l.a, y1: l.at, x2: l.b, y2: l.at })).concat(vs.map(l => ({ x1: l.at, y1: l.a, x2: l.at, y2: l.b })));
    return single.length > found.length ? single : found;
  }

  /* a length read from a plan, written so that a number keypad can edit it (feet, two decimals) */
  const decimalFeet = v => String(Math.round(v * 100) / 100);

  /* slanted lines of a CAD file, as walls; segments are measured from the page centre and
     follow the quarter turns, then the picked box (box.x, box.y) and its enlargement k */
  function slantWalls(segs, quarters, W, H, box, k, perFt) {
    const place = (u, v) => {
      for (let i = 0; i < quarters % 4; i++) [u, v] = [-v, u];
      return [(u + W / 2 - box.x) * k, (v + H / 2 - box.y) * k];
    };
    const inside = (x, y) => x >= 0 && y >= 0 && x <= box.w * k && y <= box.h * k;
    return segs.map(s => { const [x1, y1] = place(s[0], s[1]), [x2, y2] = place(s[2], s[3]); return { x1, y1, x2, y2 }; }).filter(w => {
      const dx = Math.abs(w.x2 - w.x1), dy = Math.abs(w.y2 - w.y1), len = Math.hypot(dx, dy);
      return len >= perFt * 1.5 && Math.min(dx, dy) > len * 0.05 && inside(w.x1, w.y1) && inside(w.x2, w.y2);
    });
  }

  /* pixels per foot, from rooms whose size is printed: try every scale and keep the one at which
     rectangles of the printed sizes, around their labels, have all four sides drawn */
  function findScale(sizes, lines) {
    const covered = (list, at, a, b, slack) => {
      const spans = list.filter(l => Math.abs(l.at - at) <= slack).map(l => [Math.max(a, l.a), Math.min(b, l.b)]).filter(s => s[1] > s[0]).sort((p, q) => p[0] - q[0]);
      let sum = 0, end = a;
      for (const [p, q] of spans) { if (q > end) { sum += q - Math.max(p, end); end = q; } }
      return sum / (b - a);
    };
    const fit = (s, W, H) => {
      const slack = Math.max(3, Math.min(W, H) * 0.025);
      const lefts = lines.v.filter(l => l.at < s.x - 4 && s.x - l.at < W - 4 && l.b >= s.y - H && l.a <= s.y + H);
      const tops = lines.h.filter(l => l.at < s.y - 4 && s.y - l.at < H - 4 && l.b >= s.x - W && l.a <= s.x + W);
      let best = 0;
      for (const L of lefts) for (const T of tops) {
        const x0 = L.at, y0 = T.at, c = [covered(lines.v, x0, y0, y0 + H, slack), covered(lines.h, y0, x0, x0 + W, slack)];
        if (Math.min(...c) < 0.35) continue;
        c.push(covered(lines.v, x0 + W, y0, y0 + H, slack), covered(lines.h, y0 + H, x0, x0 + W, slack));
        if (Math.min(...c) >= 0.35) best = Math.max(best, (c[0] + c[1] + c[2] + c[3]) / 4);
      }
      return best;
    };
    let best = { perFt: 0, score: 0, support: 0 };
    if (sizes.length >= 2)
      for (let p = 6; p <= 60; p *= 1.015) {
        let score = 0, support = 0;
        for (const s of sizes) {
          const f = Math.max(fit(s, s.a * p, s.b * p), fit(s, s.b * p, s.a * p));
          if (f > 0.6) support++;
          score += f ** 4;
        }
        if (score > best.score) best = { perFt: p, score, support };
      }
    const enough = best.support >= Math.max(2, Math.ceil(sizes.length / 2));
    return { perFt: enough ? best.perFt : 0, support: best.support, of: sizes.length };
  }

  /* ---------- CAD (DXF text file) ---------- */
  const FEET_PER_UNIT = { 1: 1 / 12, 2: 1, 4: 0.00328084, 5: 0.0328084, 6: 3.28084 };
  const cadText = t => String(t)
    .replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/%%[dD]/g, "°").replace(/%%[uUoO]/g, "")
    .replace(/\\P/g, " ").replace(/\\S([^;^\/#]*)[\^\/#]([^;]*);/g, "$1/$2").replace(/\\[A-Za-z][^;\\]*;|\\[LlOoKk]|[{}]/g, "").trim();

  function readDxf(source) {
    const rows = source.split(/\r?\n/), blocks = {}, top = [];
    let unit = 0, section = "", e = null, block = null;
    const keep = () => {
      if (!e) return;
      if (section === "ENTITIES" && e[67] !== "1") top.push(e); /* 67=1 is the print layout, not the plan */
      if (section === "BLOCKS" && block && e.type !== "BLOCK" && e.type !== "ENDBLK") block.ents.push(e);
      if (section === "BLOCKS" && e.type === "BLOCK") block = blocks[e[2]] = { x: +e[10] || 0, y: +e[20] || 0, ents: [] };
    };
    for (let i = 0; i + 1 < rows.length; i += 2) {
      const code = +rows[i].trim(), value = rows[i + 1].trim();
      if (code === 9 && value === "$INSUNITS") unit = +(rows[i + 3] || "").trim();
      if (code === 0) {
        keep();
        if (value === "ENDSEC") section = "";
        e = { type: value, pts: [], pre: "" };
      } else if (code === 2 && e && e.type === "SECTION") section = value;
      else if (e) {
        if (e.type === "LWPOLYLINE" && code === 10) e.pts.push({ x: +value, y: 0 });
        else if (e.type === "LWPOLYLINE" && code === 20 && e.pts.length) e.pts[e.pts.length - 1].y = +value;
        else if (e.type === "MTEXT" && code === 3) e.pre += value;
        else e[code] = value;
      }
    }
    keep();

    const segs = [], texts = [];
    /* m turns a point of a block into a point of the drawing: [a, b, c, d, e, f] */
    const walk = (ents, m, depth) => {
      const X = (x, y) => m[0] * x + m[2] * y + m[4], Y = (x, y) => m[1] * x + m[3] * y + m[5];
      const grow = Math.hypot(m[0], m[1]);
      const line = (x1, y1, x2, y2) => { if (segs.length < 80000) segs.push({ x1: X(x1, y1), y1: Y(x1, y1), x2: X(x2, y2), y2: Y(x2, y2) }); };
      const chain = (p, closed) => { for (let i = 1; i < p.length; i++) line(p[i - 1].x, p[i - 1].y, p[i].x, p[i].y); if (closed && p.length > 2) line(p[p.length - 1].x, p[p.length - 1].y, p[0].x, p[0].y); };
      const arc = (cx, cy, r, from, to) => {
        const sweep = ((to - from) % 360 + 360) % 360 || 360, n = Math.max(2, Math.ceil(sweep / 15));
        chain(Array.from({ length: n + 1 }, (_, i) => { const a = (from + (sweep * i) / n) * Math.PI / 180; return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }; }));
      };
      let poly = null;
      for (const q of ents) {
        const t = q.type;
        if (t === "LINE") line(+q[10], +q[20], +q[11], +q[21]);
        else if (t === "LWPOLYLINE") chain(q.pts, +q[70] & 1);
        else if (t === "POLYLINE") poly = { pts: [], closed: +q[70] & 1 };
        else if (t === "VERTEX" && poly) poly.pts.push({ x: +q[10], y: +q[20] });
        else if (t === "SEQEND" && poly) { chain(poly.pts, poly.closed); poly = null; }
        else if (t === "ARC") arc(+q[10], +q[20], +q[40], +q[50], +q[51]);
        else if (t === "CIRCLE") arc(+q[10], +q[20], +q[40], 0, 360);
        else if (t === "TEXT" || t === "MTEXT" || t === "ATTRIB") {
          /* where the given point sits on the text: ha 0 left, .5 middle, 1 right; va 0 bottom, .5 middle, 1 top */
          let x = +q[10], y = +q[20], ha = 0, va = 0;
          if (t === "MTEXT") { const k = (+q[71] || 1) - 1; ha = (k % 3) / 2; va = 1 - Math.floor(k / 3) / 2; }
          else if ((+q[72] || +q[73] || +q[74]) && q[11] !== undefined) {
            x = +q[11]; y = +q[21];
            ha = +q[72] === 1 || +q[72] === 4 ? 0.5 : +q[72] === 2 ? 1 : 0;
            va = +q[73] === 2 || +q[74] === 2 || +q[72] === 4 ? 0.5 : +q[73] === 3 || +q[74] === 3 ? 1 : 0;
          }
          const text = cadText(q.pre + (q[1] || ""));
          if (text) texts.push({ x: X(x, y), y: Y(x, y), size: (+q[40] || 1) * grow, text, ha, va });
        } else if (t === "INSERT" && blocks[q[2]] && depth < 4) {
          const b = blocks[q[2]], sx = +q[41] || 1, sy = +q[42] || 1, r = ((+q[50] || 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
          const a = c * sx, bb = s * sx, cc = -s * sy, d = c * sy, ex = +q[10] - a * b.x - cc * b.y, ey = +q[20] - bb * b.x - d * b.y;
          walk(b.ents, [m[0] * a + m[2] * bb, m[1] * a + m[3] * bb, m[0] * cc + m[2] * d, m[1] * cc + m[3] * d, X(ex, ey), Y(ex, ey)], depth + 1);
        }
      }
    };
    walk(top, [1, 0, 0, 1, 0, 0], 0);
    return { segs: segs.filter(s => [s.x1, s.y1, s.x2, s.y2].every(Number.isFinite)), texts: texts.filter(t => Number.isFinite(t.x) && Number.isFinite(t.y)), feetPerUnit: FEET_PER_UNIT[unit] || 0 };
  }

  const api = { parseSize, parseLength, roomName, understand, clean, findLines, dropFrame, findWalls, slantWalls, findScale, readDxf, goodQuad, flatSize, quadMap, warp, suggestWalls, decimalFeet };
  if (typeof module !== "undefined") module.exports = api;
  else root.Reader = api;
})(this);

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
    if (!/['’°]/.test(t) || !/[xX×]/.test(t)) return null;
    const sides = t.replace(/[^0-9xX×]+/g, " ").split(/[xX×](?:\s*[xX×])*/).map(s => s.trim().split(/\s+/).filter(Boolean).map(Number));
    if (sides.length !== 2) return null;
    const feet = s => (s.length === 2 && s[0] >= 2 && s[0] <= 200 && inchesOk(s[1]) ? s[0] + s[1] / 12 : null);
    const a = feet(sides[0]), b = feet(sides[1]);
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
    ["Drawing room", /DRAWING/], ["Living room", /LIVING|LOUNGE|\bHALL\b/], ["Dining room", /DIN+ING/], ["Bedroom", /BED\s*R|^BED$|BEDROOM|MASTER\s*BED/],
    ["Kitchen", /KITCHEN|^KIT\.?$/], ["Toilet", /TOILET|\bW\.?C\.?\b|LAVATORY/], ["Bathroom", /BATH/], ["Puja room", /PUJA|POOJA|MANDIR|PRAYER/],
    ["Study", /STUDY|OFFICE/], ["Store room", /STORE/], ["Terrace", /TERR?ACE|TERRECE/], ["Balcony", /BALCON|^BAL\.?$/], ["Courtyard", /COURT\s*YARD|COURT$/],
    ["Stairs", /STAIR/], ["Lift", /\bLIFT\b|ELEVATOR/], ["Shaft", /SHAFT|\bDUCT\b/], ["Garage", /GARAGE|PARKING/], ["Open area", /OPEN\s*(SPACE|AREA|TO\s*SKY)|\bLAWN\b|GARDEN/]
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

  /* ---------- lines ---------- */
  /* dark, colourless pixels; stamps and signatures are dropped. rgba -> {grey, ink} */
  function clean(rgba, w, h) {
    const grey = new Uint8Array(w * h), ink = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const r = rgba[4 * i], g = rgba[4 * i + 1], b = rgba[4 * i + 2], max = Math.max(r, g, b), colour = max - Math.min(r, g, b) > 45;
      const v = rgba[4 * i + 3] < 128 ? 255 : colour ? 255 : (r * 3 + g * 6 + b) / 10;
      grey[i] = v; ink[i] = v < 175 ? 1 : 0;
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
          const l = open.find(o => i - o.i1 <= 1 && Math.min(last, o.b) - Math.max(start, o.a) > 0.7 * Math.min(last - start, o.b - o.a));
          if (l) { l.i1 = i; l.a = Math.min(l.a, start); l.b = Math.max(l.b, last); }
          else open.push({ i0: i, i1: i, a: start, b: last });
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
  function readDxf(source) {
    const rows = source.split(/\r?\n/), pairs = [];
    for (let i = 0; i + 1 < rows.length; i += 2) pairs.push([+rows[i].trim(), rows[i + 1].trim()]);
    const segs = [], texts = [];
    let unit = 0, section = "", type = "", e = null, poly = null;
    const finish = () => {
      if (!e || section !== "ENTITIES") return;
      if (type === "LINE") segs.push({ x1: +e[10], y1: +e[20], x2: +e[11], y2: +e[21] });
      if (type === "LWPOLYLINE") {
        e.pts.forEach((p, i) => { if (i) segs.push({ x1: e.pts[i - 1].x, y1: e.pts[i - 1].y, x2: p.x, y2: p.y }); });
        if (+e[70] & 1 && e.pts.length > 2) segs.push({ x1: e.pts[e.pts.length - 1].x, y1: e.pts[e.pts.length - 1].y, x2: e.pts[0].x, y2: e.pts[0].y });
      }
      if (type === "POLYLINE") poly = { pts: [], closed: +e[70] & 1 };
      if (type === "VERTEX" && poly) poly.pts.push({ x: +e[10], y: +e[20] });
      if (type === "SEQEND" && poly) {
        const p = poly.pts;
        for (let i = 1; i < p.length; i++) segs.push({ x1: p[i - 1].x, y1: p[i - 1].y, x2: p[i].x, y2: p[i].y });
        if (poly.closed && p.length > 2) segs.push({ x1: p[p.length - 1].x, y1: p[p.length - 1].y, x2: p[0].x, y2: p[0].y });
        poly = null;
      }
      if (type === "TEXT" || type === "MTEXT") texts.push({ x: +e[10], y: +e[20], size: +e[40] || 1, text: String(e[1] || "").replace(/\\P/g, " ").replace(/\\[A-Za-z][^;]*;|[{}]/g, "") });
    };
    for (let i = 0; i < pairs.length; i++) {
      const [code, value] = pairs[i];
      if (code === 9 && value === "$INSUNITS") unit = +pairs[i + 1][1];
      if (code === 0) {
        finish(); type = value; e = { pts: [] };
        if (value === "ENDSEC") section = "";
      } else if (code === 2 && type === "SECTION") section = value;
      else if (e) {
        if (type === "LWPOLYLINE" && code === 10) e.pts.push({ x: +value, y: 0 });
        else if (type === "LWPOLYLINE" && code === 20 && e.pts.length) e.pts[e.pts.length - 1].y = +value;
        else e[code] = value;
      }
    }
    finish();
    return { segs: segs.filter(s => [s.x1, s.y1, s.x2, s.y2].every(Number.isFinite)), texts: texts.filter(t => t.text && Number.isFinite(t.x)), feetPerUnit: FEET_PER_UNIT[unit] || 0 };
  }

  const api = { parseSize, parseLength, roomName, understand, clean, findLines, dropFrame, findWalls, findScale, readDxf };
  if (typeof module !== "undefined") module.exports = api;
  else root.Reader = api;
})(this);

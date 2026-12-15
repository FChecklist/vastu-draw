/* SPIKE (not part of the app, not loaded by index.html): propose a floor-plan outline from a picture.
   Project VDRW. Branch spike/outline-from-image-2026-12-15. Date 2026-12-15.
   Purpose: find thick wall bands (dark, grey or yellow double line) as straight squared segments,
   ignore furniture, text, colour fill and thin overlay lines, and mark gaps in walls as door/window openings.
   Pure functions: pixels in, numbers out. Runs on the device. No network, no new dependency (uses reader.js findLines). */
(function (root) {
  "use strict";
  const R = root.Reader || (typeof require !== "undefined" ? require("../reader.js") : null);

  /* wall colour classes. A plan uses one of them for its walls; the detector tries all and keeps the one that
     gives the most long straight thick bands. gap = how many pixels of paper may sit between the two lines of
     a double-line wall (the band is closed across them). */
  const CLASSES = {
    yellow: { gap: 3, test: (r, g, b, l, s) => r > 170 && g > 105 && r - b >= 80 && r >= g - 6 }
  };
  /* printed walls are one flat grey tone (dark, mid or light), so the tones that fill the most pixels among the
     colourless, non-white pixels become candidate wall classes (up to 3). */
  function toneClasses(rgba, w, h) {
    const hist = new Float64Array(64);
    for (let i = 0, n = w * h; i < n; i += 2) {
      const r = rgba[4 * i], g = rgba[4 * i + 1], b = rgba[4 * i + 2];
      if (rgba[4 * i + 3] < 128 || Math.max(r, g, b) - Math.min(r, g, b) >= 28) continue;
      const l = (r * 3 + g * 6 + b) / 10;
      if (l < 195) hist[l >> 2]++;
    }
    const out = [];
    for (let k = 0; k < 3; k++) {
      let bi = -1;
      for (let i = 0; i < 64; i++) if (hist[i] > (bi < 0 ? 0 : hist[bi])) bi = i;
      if (bi < 0 || hist[bi] < w * h * 0.004) break;
      const tone = bi * 4 + 2;
      out.push(tone);
      for (let i = Math.max(0, bi - 7); i <= Math.min(63, bi + 7); i++) hist[i] = 0;
    }
    return out;
  }

  function masks(rgba, w, h, classes) {
    const out = {};
    for (const k of Object.keys(classes)) out[k] = new Uint8Array(w * h);
    for (let i = 0, n = w * h; i < n; i++) {
      if (rgba[4 * i + 3] < 128) continue;
      const r = rgba[4 * i], g = rgba[4 * i + 1], b = rgba[4 * i + 2];
      const l = (r * 3 + g * 6 + b) / 10, s = Math.max(r, g, b) - Math.min(r, g, b);
      for (const k in classes) if (classes[k].test(r, g, b, l, s)) out[k][i] = 1;
    }
    return out;
  }

  /* fill short gaps of paper between ink along one direction (the two lines of a double-line wall) */
  function bridge(mask, w, h, gap, vertical) {
    if (!gap) return mask;
    const out = Uint8Array.from(mask), outer = vertical ? w : h, inner = vertical ? h : w;
    for (let o = 0; o < outer; o++) {
      let last = -1;
      for (let j = 0; j < inner; j++) {
        const i = vertical ? j * w + o : o * w + j;
        if (!mask[i]) continue;
        if (last >= 0 && j - last > 1 && j - last - 1 <= gap)
          for (let k = last + 1; k < j; k++) out[vertical ? k * w + o : o * w + k] = 1;
        last = j;
      }
    }
    return out;
  }

  /* bands -> candidate wall pieces {at, a, b, t} with thickness and length limits */
  function pieces(mask, w, h, cls, p) {
    const lines = {
      h: R.findLines(bridge(mask, w, h, cls.gap, true), w, h, p.minLen).h,
      v: R.findLines(bridge(mask, w, h, cls.gap, false), w, h, p.minLen).v
    };
    const ok = l => l.t >= p.tMin && l.t <= p.tMax + cls.gap && l.b - l.a >= p.minLen && l.b - l.a >= 2.2 * l.t;
    return { h: lines.h.filter(ok), v: lines.v.filter(ok) };
  }

  /* join pieces lying on one line; a gap of door/window size is remembered as an opening */
  function join(list, p, orient) {
    list = list.slice().sort((x, y) => x.at - y.at || x.a - y.a);
    const out = [];
    for (const s of list) {
      const o = out.find(o => Math.abs(o.at - s.at) <= Math.max(3, 0.4 * Math.max(o.t, s.t)) && s.a - o.b <= p.gapMax && o.a - s.b <= p.gapMax);
      if (o) {
        if (s.a > o.b) o.gaps.push([o.b, s.a]); else if (o.a > s.b) o.gaps.push([s.b, o.a]);
        const w1 = o.b - o.a, w2 = s.b - s.a;
        o.at = (o.at * w1 + s.at * w2) / (w1 + w2); o.t = Math.max(o.t, s.t);
        o.a = Math.min(o.a, s.a); o.b = Math.max(o.b, s.b);
        o.gaps = o.gaps.concat(s.gaps || []);
      } else out.push({ at: s.at, a: s.a, b: s.b, t: s.t, gaps: (s.gaps || []).slice() });
    }
    /* two bands of one wall side by side (double line not closed): keep one */
    return out.filter((s, i) => !out.some((q, k) => k !== i && Math.abs(q.at - s.at) <= Math.max(q.t, s.t) * 0.9 && Math.min(q.b, s.b) - Math.max(q.a, s.a) > 0.8 * (s.b - s.a) && (q.b - q.a > s.b - s.a || (q.b - q.a === s.b - s.a && k < i))));
  }

  /* a wall end that nearly touches a crossing wall is stretched onto its centre line, so corners close */
  function square(hs, vs, reach) {
    const stretch = (list, cross) => list.forEach(s => cross.forEach(c => {
      if (s.at < c.a - reach || s.at > c.b + reach) return;
      if (Math.abs(s.a - c.at) <= reach) s.a = c.at;
      if (Math.abs(s.b - c.at) <= reach) s.b = c.at;
    }));
    stretch(hs, vs); stretch(vs, hs);
  }

  /* keep the walls that form the main drawing: pieces that touch each other make a group; small loose groups
     (a cupboard, a bar of dark furniture) are dropped */
  function mainGroup(hs, vs, reach, keepRatio) {
    const all = hs.map(s => ({ s, o: "h" })).concat(vs.map(s => ({ s, o: "v" })));
    const par = all.map((_, i) => i), find = i => par[i] === i ? i : (par[i] = find(par[i]));
    const hit = (p, q) => {
      if (p.o === q.o) return Math.abs(p.s.at - q.s.at) <= reach && Math.min(p.s.b, q.s.b) - Math.max(p.s.a, q.s.a) >= -reach;
      return q.s.at >= p.s.a - reach && q.s.at <= p.s.b + reach && p.s.at >= q.s.a - reach && p.s.at <= q.s.b + reach;
    };
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (hit(all[i], all[j])) par[find(i)] = find(j);
    const len = {};
    all.forEach((p, i) => { const r = find(i); len[r] = (len[r] || 0) + (p.s.b - p.s.a); });
    const top = Math.max(0, ...Object.values(len));
    const keep = all.filter((p, i) => len[find(i)] >= keepRatio * top);
    return { hs: keep.filter(p => p.o === "h").map(p => p.s), vs: keep.filter(p => p.o === "v").map(p => p.s) };
  }

  /* rgba pixels (optionally only the box {x,y,w,h}) -> { walls, openings, wallColour, ms } in the pixels of the picture */
  function detect(rgba, w, h, opts = {}) {
    const t0 = (typeof performance !== "undefined" ? performance : Date).now();
    const box = opts.box || { x: 0, y: 0, w, h };
    /* work on the box only */
    let data = rgba, W = w, H = h;
    if (opts.box) {
      W = Math.round(box.w); H = Math.round(box.h); data = new Uint8ClampedArray(W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = 4 * ((Math.round(box.y) + y) * w + Math.round(box.x) + x), d = 4 * (y * W + x); data[d] = rgba[s]; data[d + 1] = rgba[s + 1]; data[d + 2] = rgba[s + 2]; data[d + 3] = rgba[s + 3]; }
    }
    const M = Math.max(W, H);
    /* all sizes are fractions of the picture, so they follow the resolution (checked on 440 px to 1250 px samples) */
    const p = {
      tMin: Math.max(3, opts.tMin || 0.007 * M), tMax: opts.tMax || 0.04 * M,
      minLen: Math.max(18, opts.minLen || 0.03 * M), gapMax: opts.gapMax || 0.13 * M, gapMin: opts.gapMin || 0.025 * M
    };
    const classes = Object.assign({}, CLASSES);
    for (const t of toneClasses(data, W, H)) classes["grey" + t] = { gap: 0, test: (r, g, b, l, s) => s < 28 && l <= t + 13 };
    const which = Object.keys(classes), mk = masks(data, W, H, classes);
    /* each colour class runs the whole pipeline; the one whose walls make the longest connected drawing wins
       (dark ink gets a small head start: it is what thick printed walls usually are) */
    const reach = Math.max(6, p.tMax * 0.9), prior = {};
    let best = null;
    for (const k of which) {
      const pc = pieces(mk[k], W, H, classes[k], p);
      let hs = join(pc.h, p, "h"), vs = join(pc.v, p, "v");
      square(hs, vs, reach);
      ({ hs, vs } = mainGroup(hs, vs, reach, opts.keepRatio || 0.12));
      const total = hs.concat(vs).reduce((a, l) => a + (l.b - l.a), 0) * (prior[k] || 1);
      if (!best || total > best.total) best = { k, hs, vs, total };
    }
    const hs = best.hs, vs = best.vs;
    const walls = [], openings = [];
    for (const s of hs) {
      walls.push({ x1: s.a + box.x, y1: s.at + box.y, x2: s.b + box.x, y2: s.at + box.y, t: s.t, o: "h" });
      for (const g of s.gaps) if (g[1] - g[0] >= p.gapMin) openings.push({ x1: g[0] + box.x, y1: s.at + box.y, x2: g[1] + box.x, y2: s.at + box.y, o: "h" });
    }
    for (const s of vs) {
      walls.push({ x1: s.at + box.x, y1: s.a + box.y, x2: s.at + box.x, y2: s.b + box.y, t: s.t, o: "v" });
      for (const g of s.gaps) if (g[1] - g[0] >= p.gapMin) openings.push({ x1: s.at + box.x, y1: g[0] + box.y, x2: s.at + box.x, y2: g[1] + box.y, o: "v" });
    }
    return { walls, openings, wallColour: best.k, params: p, ms: (typeof performance !== "undefined" ? performance : Date).now() - t0 };
  }

  const api = { detect };
  if (typeof module !== "undefined") module.exports = api; else root.OutlineDetect = api;
})(this);

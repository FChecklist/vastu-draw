/* Project VDRW. Version 1.4.0. Change CHG-VDRW-20261226-001. Date 2026-12-26.
   Purpose: tell the user when a photo of a drawing is too dark, blurred or strongly tilted, before it is read.
   It only looks at the picture's own dots, on this phone. Nothing is sent anywhere. It never changes the picture,
   and the user can always carry on with it. */
(function (root) {
  "use strict";
  const DARK = 100;       /* even the lightest tenth of the picture (the paper) is darker than this */
  const SHARP = 0.24;     /* how fast a line edge changes, as a share of its contrast; a blurred edge changes slowly */
  const TILT = 12;        /* degrees away from level before it counts as strongly tilted */

  function grey(rgba, w, h) {
    const g = new Float32Array(w * h);
    for (let i = 0; i < g.length; i++) g[i] = 0.299 * rgba[4 * i] + 0.587 * rgba[4 * i + 1] + 0.114 * rgba[4 * i + 2];
    return g;
  }

  /* the level below which the given share of the picture lies */
  function percentile(g, share) {
    const count = new Uint32Array(256);
    for (let i = 0; i < g.length; i++) count[Math.min(255, g[i] | 0)]++;
    let seen = 0;
    for (let v = 0; v < 256; v++) { seen += count[v]; if (seen >= g.length * share) return v; }
    return 255;
  }

  function check(rgba, w, h) {
    /* a very small picture cannot be judged, so nothing is said about it */
    if (w < 200 || h < 200) return { problems: [], sharp: null, tilt: 0 };
    const g = grey(rgba, w, h), light = percentile(g, 0.9), dark = light < DARK;
    /* first only clear edges are looked at; a drawing in very thin or light lines has few of them, so then fainter ones too */
    let ratios, angles, strong;
    const scan = (minSlope, minContrast) => {
    ratios = []; angles = new Float64Array(90); strong = 0;
    for (let y = 4; y < h - 4; y += 1) {
      for (let x = 4; x < w - 4; x += 1) {
        const i = y * w + x;
        const dx = (g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1]) / 8;
        const dy = (g[i + w - 1] + 2 * g[i + w] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - w] - g[i - w + 1]) / 8;
        const m = Math.hypot(dx, dy);
        if (m < minSlope) continue;
        /* the lightest and darkest dot close by, along the way the edge runs across */
        const sx = Math.abs(dx) >= Math.abs(dy) ? 1 : 0, step = sx ? 1 : w;
        let lo = 255, hi = 0;
        for (let k = -4; k <= 4; k++) { const v = g[i + k * step]; if (v < lo) lo = v; if (v > hi) hi = v; }
        if (hi - lo < minContrast) continue;
        ratios.push(Math.max(Math.abs(g[i + step] - g[i - step]) / 2) / (hi - lo));
        /* the direction of the edge, folded into a quarter turn: level and upright lines both give 0 */
        const a = ((Math.round(Math.atan2(dy, dx) * 180 / Math.PI) % 90) + 90) % 90;
        angles[a] += m;
        strong += m;
      }
    }
    };
    const few = w * h * 0.001;
    scan(6, 35);
    if (ratios.length <= few) scan(2, 12);
    ratios.sort((a, b) => a - b);
    /* almost no clear edges at all also means the drawing cannot be made out */
    const sharp = ratios.length > few ? ratios[Math.floor(ratios.length * 0.9)] : 0;
    const blurry = !dark && sharp < SHARP;

    /* tilt: one direction must clearly stand out, so a plan with many slanting walls is not called tilted */
    let best = 0, weight = 0;
    for (let a = 0; a < 90; a++) {
      let s = 0;
      for (let k = -3; k <= 3; k++) s += angles[(a + k + 90) % 90];
      if (s > weight) { weight = s; best = a; }
    }
    const off = Math.min(best, 90 - best);
    const tilt = strong && weight / strong > 0.3 ? off : 0;

    const problems = [];
    if (dark) problems.push("dark");
    if (blurry) problems.push("blurry");
    if (!blurry && tilt > TILT) problems.push("tilted");
    return { problems, sharp, tilt };
  }

  const api = { check };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Quality = api;
})(typeof self !== "undefined" ? self : this);

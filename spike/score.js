/* SPIKE scoring. Project VDRW, spike/outline-from-image-2026-12-15. Compares detected walls and openings with the
   hand-written outline (ground-truth.json, numbers only). Pure functions, run in Node and in the browser.
   Walls and openings are axis-aligned: {x1,y1,x2,y2}. tol is in picture pixels. */
(function (root) {
  "use strict";
  const norm = s => s.y1 === s.y2 || Math.abs(s.y1 - s.y2) < Math.abs(s.x1 - s.x2)
    ? { o: "h", at: (s.y1 + s.y2) / 2, a: Math.min(s.x1, s.x2), b: Math.max(s.x1, s.x2) }
    : { o: "v", at: (s.x1 + s.x2) / 2, a: Math.min(s.y1, s.y2), b: Math.max(s.y1, s.y2) };

  /* length of s covered by the union of the parts of `others` lying within tol of its line */
  function covered(s, others, tol) {
    const iv = others.filter(q => q.o === s.o && Math.abs(q.at - s.at) <= tol).map(q => [Math.max(s.a, q.a), Math.min(s.b, q.b)]).filter(v => v[1] > v[0]).sort((p, q) => p[0] - q[0]);
    let sum = 0, end = s.a;
    for (const [p, q] of iv) if (q > end) { sum += q - Math.max(p, end); end = q; }
    return sum;
  }

  function score(truth, found, tol) {
    const T = truth.walls.map(norm), F = found.walls.map(norm);
    const tLen = T.reduce((a, s) => a + s.b - s.a, 0), fLen = F.reduce((a, s) => a + s.b - s.a, 0);
    const tHit = T.map(s => covered(s, F, tol)), fHit = F.map(s => covered(s, T, tol));
    const missed = T.filter((s, i) => tHit[i] < 0.5 * (s.b - s.a)).length;
    const extra = F.filter((s, i) => fHit[i] < 0.5 * (s.b - s.a)).length;
    const TO = (truth.openings || []).map(o => Object.assign(norm(o), { kind: o.kind })), FO = (found.openings || []).map(norm);
    const match = (g, d) => d.o === g.o && Math.abs(d.at - g.at) <= tol * 1.5 && Math.min(d.b, g.b) - Math.max(d.a, g.a) >= 0.5 * (g.b - g.a);
    const kinds = {};
    for (const g of TO) { const k = kinds[g.kind] ||= { truth: 0, found: 0 }; k.truth++; if (FO.some(d => match(g, d))) k.found++; }
    const openExtra = FO.filter(d => !TO.some(g => match(g, d))).length;
    return {
      tol, recall: tLen ? tHit.reduce((a, v) => a + v, 0) / tLen : 0, precision: fLen ? fHit.reduce((a, v) => a + v, 0) / fLen : 0,
      truthWalls: T.length, foundWalls: F.length, missedWalls: missed, extraWalls: extra,
      openings: kinds, openingsTruth: TO.length, openingsFound: Object.values(kinds).reduce((a, k) => a + k.found, 0), openingsExtra: openExtra
    };
  }
  const api = { score, norm };
  if (typeof module !== "undefined") module.exports = api; else root.OutlineScore = api;
})(this);

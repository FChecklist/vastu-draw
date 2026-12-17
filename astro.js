/* Project VDRW. Version 1.2.0. Date 2026-12-17. Change CHG-VDRW-20261217-001 (17 Dec 2026): new file, the Astro layer (layer 2).
   Purpose: the owner's Astro Vastu table as data (12 signs over 32 padas), the lookup from a compass angle to a sign and a pada,
   and the drawing of the outer ring on the chakra. Plain geometry and strings: no screen code, so the unit tests (astro.test.js) can run it.
   Source of the table: the owner's own document (Agarwal_Family_Final_Plan_Metals_Colours_Remedies_v1.7, 25 Nov 2026). The source is
   NOT published; the owner's ruling of 26 Nov 2026 is that W3 and W6 are West and belong to Aquarius. This layer gives no forecast and
   no health or legal claim. It is shown only when the owner switches it on, and it does not change layer 1 (the 16-zone chakra). */
(function (g) {
  /* One pada is a quarter of a side: 11.25 degrees. Every boundary is a multiple of 11.25, which is exact in binary, so the
     boundary tests are exact and not a matter of rounding. */
  const PADA_DEG = 11.25;
  const PADA_COUNT = 32;
  /* The 32 padas in compass order, starting at N5 (0 degrees, straight up) and going clockwise. Index k covers k*11.25 to (k+1)*11.25.
     North is 315 to 45, East 45 to 135, South 135 to 225, West 225 to 315 (so N1 starts at the NW corner, 315 degrees). */
  const ORDER = ['N5', 'N6', 'N7', 'N8', 'E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8', 'S1', 'S2', 'S3', 'S4',
    'S5', 'S6', 'S7', 'S8', 'W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8', 'N1', 'N2', 'N3', 'N4'];
  /* The owner's table: sign, symbol, the zone label shown to the user, and the padas the sign holds (owner's ruling: W3 and W6 are West). */
  const TABLE = [
    ['Aries', '♈', 'East/ESE', ['E4', 'E5', 'E6']],
    ['Taurus', '♉', 'WNW/NW', ['W7', 'W8', 'N1']],
    ['Gemini', '♊', 'NNW', ['N2', 'N3']],
    ['Cancer', '♋', 'NNE', ['N6', 'N7']],
    ['Leo', '♌', 'ENE', ['E2', 'E3']],
    ['Virgo', '♍', 'North', ['N4', 'N5']],
    ['Libra', '♎', 'SW/WSW', ['S8', 'W1', 'W2']],
    ['Scorpio', '♏', 'South/SSW', ['S5', 'S6', 'S7']],
    ['Sagittarius', '♐', 'NE', ['N8', 'E1']],
    ['Capricorn', '♑', 'SSE/South', ['S2', 'S3', 'S4']],
    ['Aquarius', '♒', 'West', ['W3', 'W4', 'W5', 'W6']],
    ['Pisces', '♓', 'ESE/SE', ['E7', 'E8', 'S1']],
  ];
  const SOURCE = "Astro layer: owner's Astro Vastu table (source not published)";

  /* the 32 padas, each with its start and end in compass degrees and the index of its sign */
  const PADAS = ORDER.map((id, k) => ({ id, k, start: k * PADA_DEG, end: (k + 1) * PADA_DEG, sign: -1 }));
  /* build the signs from the padas they hold; a sign's arc starts at the first of its padas (the one whose previous pada is not its own) */
  const SIGNS = TABLE.map(([name, symbol, zone, ids], i) => {
    const ks = ids.map(id => ORDER.indexOf(id)).sort((a, b) => a - b);
    const first = ks.find(k => !ks.includes((k - 1 + PADA_COUNT) % PADA_COUNT));
    const start = PADAS[first === undefined ? ks[0] : first].start;
    ks.forEach(k => { PADAS[k].sign = i; });
    return { index: i, name, symbol, zone, padas: ids.slice(), start, span: ids.length * PADA_DEG, end: (start + ids.length * PADA_DEG) % 360 };
  });
  /* the pada that a compass angle (degrees, 0 = north, clockwise) falls in: [start, end); a boundary belongs to the clockwise-next arc */
  function padaAt(deg) {
    const d = ((deg % 360) + 360) % 360;
    return PADAS[Math.floor(d / PADA_DEG) % PADA_COUNT];
  }
  function signAt(deg) { return SIGNS[padaAt(deg).sign]; }
  /* both at once, for the layer's tap line and the tests */
  function lookup(deg) { const pada = padaAt(deg); return { sign: SIGNS[pada.sign], pada }; }
  /* the plain line for a tapped sign: zone, padas, degrees (no forecast, no claim) */
  function describe(sign) {
    const deg = x => String(Math.round(x * 100) / 100);
    return `${sign.name}: zone ${sign.zone}. Padas ${sign.padas.join(', ')}. ${deg(sign.start)} to ${deg(sign.end)} degrees (compass).`;
  }

  /* Geometry of the ring, in multiples of R (the radius of the 16-zone chakra): the ring sits just outside the 16-zone circle,
     from 1.03 R to 1.30 R (a band of about 32 px on a 360 px phone, above the 24 px tap target). The drawing is 2.72 R across when the layer is on (2.1 R when it is off, as before). */
  const RING_IN = 1.03, RING_OUT = 1.30, HALF = 1.36;
  const LABEL_PX = 12;      /* smallest legible label on a 360 px phone */
  const SYMBOL_PX = 14;     /* a crowded sign is shown as its symbol at this size */
  const INK = '#4b3a73', LINE = '#6b4f9e';
  /* the layer's arc of the circle at radius r from centre c, at compass angle deg (0 = top, clockwise) */
  const at = (c, r, deg) => ({ x: c.x + r * Math.sin(deg * Math.PI / 180), y: c.y - r * Math.cos(deg * Math.PI / 180) });
  const f = n => String(Math.round(n * 1000) / 1000);
  /* the ring as SVG text. pxPerUser = screen pixels per drawing unit, so a label is set in pixels and keeps its size on any screen.
     A sign whose name does not fit along its arc is drawn as its symbol; its name is then on the tap line. Each sign is a tap target. */
  function ring(c, R, pxPerUser, labels = true) {
    const ri = RING_IN * R, ro = RING_OUT * R, mid = (ri + ro) / 2, u = 1 / pxPerUser;
    let s = '';
    SIGNS.forEach(sg => {
      const large = sg.span > 180 ? 1 : 0, a0 = sg.start, a1 = sg.start + sg.span;
      const p0 = at(c, ro, a0), p1 = at(c, ro, a1), q1 = at(c, ri, a1), q0 = at(c, ri, a0);
      s += `<path data-astro="${sg.index}" d="M${f(p0.x)} ${f(p0.y)} A${f(ro)} ${f(ro)} 0 ${large} 1 ${f(p1.x)} ${f(p1.y)} L${f(q1.x)} ${f(q1.y)} A${f(ri)} ${f(ri)} 0 ${large} 0 ${f(q0.x)} ${f(q0.y)} Z" fill="${sg.index % 2 ? '#ece4f7' : '#f6f1fc'}"><title>${sg.name}: ${sg.zone}, padas ${sg.padas.join(', ')}</title></path>`;
    });
    /* the two edges of the ring, and a tick at every pada boundary (32 of them) */
    s += `<circle cx="${c.x}" cy="${c.y}" r="${f(ri)}" fill="none" stroke="${LINE}" stroke-width="${f(u)}"/>`;
    s += `<circle cx="${c.x}" cy="${c.y}" r="${f(ro)}" fill="none" stroke="${LINE}" stroke-width="${f(u)}"/>`;
    for (let k = 0; k < PADA_COUNT; k++) {
      const a = at(c, ri, k * PADA_DEG), b = at(c, ro, k * PADA_DEG);
      /* pointer-events none: a tick lies on a boundary, so a tap there must still reach the sign arc */
      s += `<line x1="${f(a.x)}" y1="${f(a.y)}" x2="${f(b.x)}" y2="${f(b.y)}" stroke="${LINE}" stroke-width="${f(u)}" pointer-events="none"/>`;
    }
    /* a name along its arc (text runs with the ring, kept upright) when it fits; else the symbol. Labels ignore the pointer, so a tap reaches the arc under them. */
    const arcPx = arcLen => arcLen * pxPerUser;
    if (!labels) return s;   /* the report draws no labels on the ring: its legend lists the signs at a legible size */
    SIGNS.forEach(sg => {
      const m = sg.start + sg.span / 2, p = at(c, mid, m), rot = m > 90 && m < 270 ? m + 180 : m;
      const arc = mid * sg.span * Math.PI / 180;               /* the arc's length in drawing units at the label's radius */
      const named = sg.name.length * LABEL_PX * 0.56 <= 0.9 * arcPx(arc);  /* rough width of the name in pixels */
      const text = named ? sg.name : sg.symbol, px = named ? LABEL_PX : SYMBOL_PX;
      s += `<text data-astro-label="${sg.index}" data-px="${px}" transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(rot)})" font-size="${f(px * u)}" fill="${INK}" font-weight="700" text-anchor="middle" dominant-baseline="central" stroke="#fff" stroke-width="${f(2 * u)}" paint-order="stroke" pointer-events="none">${text}</text>`;
    });
    return s;
  }
  const api = { PADA_DEG, PADA_COUNT, ORDER, TABLE, SOURCE, PADAS, SIGNS, padaAt, signAt, lookup, describe, ring, RING_IN, RING_OUT, HALF, LABEL_PX, SYMBOL_PX };
  if (typeof module !== 'undefined') module.exports = api; else g.Astro = api;
})(this);

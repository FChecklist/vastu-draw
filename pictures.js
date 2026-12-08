/* Top-view pictures of the items. picture(name, w, h, colour) draws inside a w by h box centred on 0,0.
   The front of an item is the bottom side. */
(function (g) {
  const INK = "#222", WHITE = "#fff", STEEL = "#c9d1d6", WATER = "#7ec3e6", WOOD = "#a8854f", CLOTH = "#f3ead9", LEAF = "#4f8a4c";
  function picture(name, w, h, colour) {
    const m = Math.min(w, h), line = m * 0.03;
    const style = (fill, stroke = INK, t = 1) => `fill="${fill}" stroke="${stroke}" stroke-width="${line * t}"`;
    /* positions are fractions of the box from its top left; radii are fractions of the shorter side */
    const X = x => (x - 0.5) * w, Y = y => (y - 0.5) * h;
    const box = (x, y, bw, bh, fill, round = 0.04, stroke, t) => `<rect x="${X(x)}" y="${Y(y)}" width="${bw * w}" height="${bh * h}" rx="${round * m}" ${style(fill, stroke, t)}/>`;
    const dot = (x, y, r, fill, stroke, t) => `<circle cx="${X(x)}" cy="${Y(y)}" r="${r * m}" ${style(fill, stroke, t)}/>`;
    const oval = (x, y, rx, ry, fill, stroke, t) => `<ellipse cx="${X(x)}" cy="${Y(y)}" rx="${rx * w}" ry="${ry * h}" ${style(fill, stroke, t)}/>`;
    const seg = (x1, y1, x2, y2, stroke = INK, t = 1) => `<line x1="${X(x1)}" y1="${Y(y1)}" x2="${X(x2)}" y2="${Y(y2)}" stroke="${stroke}" stroke-width="${line * t}" stroke-linecap="round"/>`;
    const poly = (pts, fill, stroke, t) => `<polygon points="${pts.map(p => X(p[0]) + "," + Y(p[1])).join(" ")}" ${style(fill, stroke, t)}/>`;
    const body = (fill = colour, round) => box(0, 0, 1, 1, fill, round);
    const each = (n, f) => Array.from({ length: n }, (_, i) => f(i, (i + 0.5) / n)).join("");
    const burner = (x, y) => dot(x, y, 0.17, "#111", STEEL, 1.6) + dot(x, y, 0.07, "#e8742c") + seg(x - 0.2 * m / w, y, x + 0.2 * m / w, y, STEEL) + seg(x, y - 0.2 * m / h, x, y + 0.2 * m / h, STEEL);
    const doors = (n, fill = colour) => body(fill) + each(n, (i, c) => box(i / n + 0.02, 0.08, 1 / n - 0.04, 0.84, "none", 0.02) + dot(c + (i % 2 ? -0.3 : 0.3) / n, 0.82, 0.05, WHITE));
    const chair = (x, y, cw, ch, back) => box(x, y, cw, ch, WOOD) + (back === "up" ? box(x, y, cw, ch * 0.28, "#6e5433") : box(x, y + ch * 0.72, cw, ch * 0.28, "#6e5433"));
    const tank = () => body(colour) + box(0.08, 0.08, 0.84, 0.84, WATER) + box(0.36, 0.36, 0.28, 0.28, STEEL) + seg(0.15, 0.2, 0.3, 0.2, WHITE, 2);
    const tree = () => each(6, i => dot(0.5 + 0.24 * Math.cos(i * Math.PI / 3), 0.5 + 0.24 * Math.sin(i * Math.PI / 3), 0.25, LEAF, "#2c5a29")) + dot(0.5, 0.5, 0.24, "#62a35c", "#2c5a29") + dot(0.5, 0.5, 0.06, "#6e5433");
    const temple = () => body(colour) + poly([[0.5, 0.08], [0.9, 0.45], [0.1, 0.45]], "#c8650a") + box(0.2, 0.45, 0.6, 0.45, CLOTH) + dot(0.5, 0.7, 0.09, "#e8742c");
    const P = {
      "Cooking gas": () => body("#3c4247", 0.08) + burner(0.27, 0.27) + burner(0.73, 0.27) + burner(0.27, 0.65) + burner(0.73, 0.65) + each(4, (i, c) => dot(c, 0.91, 0.045, WHITE)),
      "Gas cylinder": () => dot(0.5, 0.5, 0.48, "#c0392b") + dot(0.5, 0.5, 0.3, "none", WHITE, 2) + dot(0.5, 0.5, 0.12, STEEL) + seg(0.5, 0.5, 0.82, 0.32, INK, 2),
      "Kitchen sink": () => body(STEEL) + box(0.07, 0.2, 0.52, 0.7, "#8fa3ad", 0.12) + dot(0.33, 0.55, 0.07, INK) + each(4, i => seg(0.66, 0.3 + i * 0.16, 0.92, 0.3 + i * 0.16, "#7d8d96")) + seg(0.33, 0.07, 0.33, 0.34, INK, 3),
      Refrigerator: () => body("#e6edf2") + seg(0, 0.84, 1, 0.84) + seg(0.5, 0.84, 0.5, 1) + box(0.38, 0.88, 0.05, 0.1, INK) + box(0.57, 0.88, 0.05, 0.1, INK) + each(3, i => seg(0.2, 0.2 + i * 0.18, 0.8, 0.2 + i * 0.18, "#9fb4c4", 2)),
      Microwave: () => body(colour) + box(0.06, 0.14, 0.64, 0.72, "#bfe0ee") + box(0.76, 0.14, 0.18, 0.2, "#111") + each(3, i => dot(0.85, 0.48 + i * 0.16, 0.05, WHITE)),
      "Water purifier": () => body(WHITE, 0.15) + box(0.1, 0.12, 0.5, 0.76, WATER) + poly([[0.8, 0.2], [0.9, 0.62], [0.8, 0.8], [0.7, 0.62]], "#2f6f9f"),
      Chimney: () => poly([[0, 1], [0.25, 0], [0.75, 0], [1, 1]], STEEL) + box(0.37, 0.08, 0.26, 0.3, "#8b949b") + each(5, i => seg(0.22 + i * 0.14, 0.55, 0.22 + i * 0.14, 0.88)),
      "Mixer grinder": () => body(WHITE, 0.2) + dot(0.5, 0.45, 0.34, STEEL) + dot(0.5, 0.45, 0.2, "#8fa3ad") + seg(0.35, 0.45, 0.65, 0.45, INK, 2) + seg(0.5, 0.3, 0.5, 0.6, INK, 2) + dot(0.5, 0.9, 0.06, "#c0392b"),
      Dustbin: () => dot(0.5, 0.5, 0.46, colour) + dot(0.5, 0.5, 0.34, "none", WHITE) + box(0.36, 0.44, 0.28, 0.12, INK),
      "Counter slab": () => body(colour, 0) + box(0.03, 0.1, 0.94, 0.8, "none", 0, WHITE),
      "Washing machine": () => body(WHITE, 0.08) + box(0.04, 0.04, 0.92, 0.17, STEEL) + dot(0.18, 0.125, 0.05, INK) + box(0.45, 0.08, 0.42, 0.09, "#111") + dot(0.5, 0.6, 0.33, STEEL, INK, 2) + dot(0.5, 0.6, 0.23, WATER) + `<path d="M${X(0.34)} ${Y(0.62)}q${0.08 * w} ${-0.1 * h} ${0.16 * w} 0t${0.16 * w} 0" fill="none" stroke="${WHITE}" stroke-width="${line * 2}"/>`,
      AC: () => body(WHITE, 0.3) + each(3, i => seg(0.08, 0.35 + i * 0.2, 0.92, 0.35 + i * 0.2, "#5a93c4", 2)),
      Cooler: () => body(colour) + dot(0.5, 0.5, 0.4, WHITE) + each(3, i => oval(0.5, 0.5, 0.05, 0.28, STEEL).replace("/>", ` transform="rotate(${i * 60})"/>`)) + dot(0.5, 0.5, 0.07, INK),
      Fan: () => dot(0.5, 0.5, 0.49, "none", "#999") + each(3, i => `<ellipse cx="0" cy="${-0.27 * m}" rx="${0.11 * m}" ry="${0.22 * m}" transform="rotate(${i * 120})" ${style(colour)}/>`) + dot(0.5, 0.5, 0.11, INK),
      Geyser: () => body(WHITE, 0.5) + dot(0.3, 0.5, 0.12, "#c0392b") + seg(0.52, 0.5, 0.85, 0.5, STEEL, 4),
      Inverter: () => body(colour) + box(0.07, 0.2, 0.4, 0.6, "#111") + box(0.53, 0.2, 0.4, 0.6, "#111") + seg(0.2, 0.5, 0.34, 0.5, "#7ee07e", 2) + seg(0.66, 0.5, 0.8, 0.5, "#e8742c", 2) + seg(0.73, 0.35, 0.73, 0.65, "#e8742c", 2),
      Machine: () => body(colour) + dot(0.3, 0.45, 0.24, STEEL) + dot(0.3, 0.45, 0.08, INK) + dot(0.68, 0.55, 0.18, STEEL) + dot(0.68, 0.55, 0.06, INK) + box(0.82, 0.1, 0.12, 0.2, "#e8c52c"),
      "Broom stand": () => body(CLOTH) + seg(0.2, 0.15, 0.4, 0.65, WOOD, 3) + poly([[0.4, 0.62], [0.62, 0.9], [0.25, 0.92]], "#d4a24c") + seg(0.75, 0.15, 0.75, 0.7, "#5a93c4", 3) + box(0.65, 0.7, 0.2, 0.2, "#5a93c4"),
      Pillar: () => body(colour, 0) + seg(0, 0, 1, 1, STEEL, 2) + seg(1, 0, 0, 1, STEEL, 2),
      Beam: () => body("#ddd", 0) + each(12, i => seg(i / 12, 1, (i + 1) / 12, 0, "#555")),
      Duct: () => body(colour, 0) + seg(0, 0, 1, 1) + seg(1, 0, 0, 1) + box(0.2, 0.2, 0.6, 0.6, "none", 0),
      Almirah: () => doors(2), Wardrobe: () => doors(4), Cupboard: () => doors(2),
      Shelf: () => body(colour) + each(3, i => seg((i + 1) / 4, 0, (i + 1) / 4, 1, WHITE)),
      "Cash locker": () => body(colour, 0.1) + box(0.1, 0.1, 0.8, 0.8, "#6b6b6b") + dot(0.5, 0.5, 0.2, STEEL) + seg(0.5, 0.5, 0.5, 0.34, INK, 2) + box(0.76, 0.4, 0.07, 0.2, "#e8c52c"),
      "Shoe rack": () => body(colour) + each(3, (i, c) => oval(c - 0.05, 0.5, 0.045, 0.34, INK) + oval(c + 0.07, 0.5, 0.045, 0.34, INK)),
      Bookshelf: () => body(colour) + each(10, i => box(0.04 + i * 0.093, 0.14, 0.07, 0.72, ["#c0392b", "#2f6f9f", "#4f8a4c", "#e8c52c"][i % 4], 0)),
      Sofa: () => body(colour, 0.15) + box(0, 0, 1, 0.28, "#6e5433", 0.1) + box(0, 0.2, 0.12, 0.8, "#6e5433", 0.1) + box(0.88, 0.2, 0.12, 0.8, "#6e5433", 0.1) + each(3, i => box(0.13 + i * 0.25, 0.32, 0.24, 0.62, CLOTH, 0.08)),
      Chair: () => box(0.12, 0.1, 0.76, 0.82, colour, 0.1) + box(0.12, 0.02, 0.76, 0.2, "#6e5433", 0.08) + box(0.24, 0.32, 0.52, 0.5, CLOTH, 0.1),
      Table: () => body(colour, 0.12) + box(0.07, 0.1, 0.86, 0.8, "none", 0.08, WHITE) + [[0.08, 0.12], [0.92, 0.12], [0.08, 0.88], [0.92, 0.88]].map(p => dot(p[0], p[1], 0.05, "#6e5433")).join(""),
      "Dining table": () => each(3, i => chair(0.1 + i * 0.29, 0, 0.22, 0.26, "up") + chair(0.1 + i * 0.29, 0.74, 0.22, 0.26, "down")) + box(0.03, 0.22, 0.94, 0.56, colour, 0.1) + each(3, i => dot(0.21 + i * 0.29, 0.36, 0.07, WHITE) + dot(0.21 + i * 0.29, 0.64, 0.07, WHITE)),
      TV: () => box(0, 0, 1, 0.6, "#111", 0.1) + box(0.04, 0.12, 0.92, 0.3, "#4a90c2", 0) + box(0.4, 0.6, 0.2, 0.4, "#555"),
      "Plant pot": () => dot(0.5, 0.5, 0.48, "#b5651d") + each(5, i => `<ellipse cx="0" cy="${-0.2 * m}" rx="${0.12 * m}" ry="${0.23 * m}" transform="rotate(${i * 72})" ${style(LEAF)}/>`) + dot(0.5, 0.5, 0.08, "#e8c52c"),
      Aquarium: () => body(WATER) + [[0.28, 0.4], [0.68, 0.62]].map(p => oval(p[0], p[1], 0.1, 0.16, "#e8742c") + poly([[p[0] - 0.09, p[1]], [p[0] - 0.18, p[1] - 0.16], [p[0] - 0.18, p[1] + 0.16]], "#e8742c")).join("") + dot(0.5, 0.2, 0.05, WHITE) + dot(0.55, 0.38, 0.03, WHITE),
      Mirror: () => body("#bfe6f2") + seg(0.15, 0.8, 0.3, 0.2, WHITE, 3) + seg(0.4, 0.8, 0.5, 0.35, WHITE, 3),
      Clock: () => dot(0.5, 0.5, 0.49, WHITE) + seg(0.5, 0.5, 0.5, 0.18, INK, 3) + seg(0.5, 0.5, 0.5 + 0.28 * m / w, 0.5, INK, 3) + dot(0.5, 0.5, 0.07, "#c0392b"),
      Painting: () => body("#6e5433") + box(0.04, 0.15, 0.92, 0.7, CLOTH, 0) + poly([[0.1, 0.8], [0.35, 0.3], [0.55, 0.8]], LEAF) + poly([[0.45, 0.8], [0.65, 0.4], [0.9, 0.8]], "#5a93c4"),
      "Dressing table": () => box(0, 0.25, 1, 0.75, colour) + box(0.2, 0, 0.6, 0.3, "#bfe6f2", 0.1) + dot(0.18, 0.62, 0.08, WHITE) + box(0.4, 0.55, 0.2, 0.2, "none", 0.02, WHITE),
      "Study table": () => box(0, 0, 1, 0.68, colour) + box(0.32, 0.08, 0.36, 0.28, "#111") + box(0.34, 0.42, 0.32, 0.14, STEEL) + box(0.76, 0.2, 0.16, 0.34, WHITE) + chair(0.36, 0.7, 0.28, 0.3, "down"),
      "Temple (pooja)": temple,
      WC: () => box(0.12, 0, 0.76, 0.27, WHITE, 0.08) + oval(0.5, 0.63, 0.36, 0.36, WHITE) + oval(0.5, 0.65, 0.23, 0.25, WATER),
      Washbasin: () => body(WHITE, 0.2) + oval(0.5, 0.58, 0.36, 0.33, STEEL) + dot(0.5, 0.58, 0.07, INK) + seg(0.5, 0.05, 0.5, 0.3, "#555", 4),
      Shower: () => body("#e3f1f8", 0.05) + dot(0.5, 0.5, 0.26, STEEL) + [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12], [0.08, 0.08], [-0.08, -0.08], [0.08, -0.08], [-0.08, 0.08]].map(p => dot(0.5 + p[0], 0.5 + p[1], 0.025, "#2f6f9f")).join(""),
      Bathtub: () => body(WHITE, 0.1) + box(0.05, 0.1, 0.9, 0.8, WATER, 0.38) + dot(0.14, 0.5, 0.07, STEEL),
      "Water tap": () => box(0, 0.22, 0.2, 0.56, "#6e7b84") + box(0.18, 0.38, 0.52, 0.24, colour) + box(0.56, 0.38, 0.24, 0.5, colour) + seg(0.42, 0.38, 0.42, 0.18, INK, 3) + seg(0.28, 0.14, 0.56, 0.14, "#c0392b", 5) + poly([[0.68, 0.88], [0.76, 0.99], [0.68, 1], [0.6, 0.99]], WATER),
      "Underground tank": tank, "Water tank": () => dot(0.5, 0.5, 0.49, colour) + dot(0.5, 0.5, 0.38, WATER) + dot(0.5, 0.5, 0.14, STEEL),
      "Overhead tank": () => dot(0.5, 0.5, 0.49, "#333") + dot(0.5, 0.5, 0.38, "none", "#888", 2) + dot(0.5, 0.5, 0.2, "none", "#888", 2) + dot(0.5, 0.5, 0.08, STEEL),
      "Septic tank": () => body(colour) + seg(0.5, 0, 0.5, 1, CLOTH, 2) + dot(0.25, 0.5, 0.13, "#444", CLOTH) + dot(0.75, 0.5, 0.13, "#444", CLOTH),
      Borewell: () => dot(0.5, 0.5, 0.48, STEEL) + dot(0.5, 0.5, 0.28, "#12384f") + seg(0.5, 0.5, 0.95, 0.2, "#c0392b", 4),
      "Main gate": () => box(0, 0, 0.04, 1, "#222", 0) + box(0.96, 0, 0.04, 1, "#222", 0) + seg(0.04, 0.5, 0.96, 0.5, colour, 6) + each(14, i => seg(0.09 + i * 0.063, 0.1, 0.09 + i * 0.063, 0.9, colour, 2)) + seg(0.5, 0, 0.5, 1, "#c8650a", 3),
      Road: () => body("#6d6d6d", 0) + each(6, i => box(0.04 + i * 0.165, 0.46, 0.09, 0.08, WHITE, 0, "none")),
      "Water body": () => oval(0.5, 0.5, 0.49, 0.49, WATER, "#2f6f9f") + [0.35, 0.55, 0.72].map(y => `<path d="M${X(0.24)} ${Y(y)}q${0.13 * w} ${-0.1 * h} ${0.26 * w} 0t${0.26 * w} 0" fill="none" stroke="${WHITE}" stroke-width="${line * 2}"/>`).join(""),
      "Big tree": tree,
      "Electric pole": () => dot(0.5, 0.5, 0.45, colour) + poly([[0.58, 0.14], [0.3, 0.56], [0.48, 0.56], [0.4, 0.86], [0.72, 0.42], [0.53, 0.42]], "#f2d22e"),
      "Taller building": () => body(colour, 0) + each(4, i => each(3, j => box(0.1 + i * 0.22, 0.12 + j * 0.28, 0.13, 0.18, "#bfe0ee", 0))),
      "Temple nearby": temple,
      "Compound wall": () => body("#b5764f", 0) + seg(0, 0.5, 1, 0.5, CLOTH) + each(10, (i, c) => seg(c, 0, c, 0.5, CLOTH) + seg(i / 10, 0.5, i / 10, 1, CLOTH))
    };
    /* the bed: head at the top, two pillows and a folded cover */
    P.Bed = () => body("#6e5433", 0.05) + box(0.03, 0.02, 0.94, 0.96, CLOTH) + box(0.09, 0.06, 0.37, 0.2, WHITE, 0.08) + box(0.54, 0.06, 0.37, 0.2, WHITE, 0.08) + box(0.03, 0.34, 0.94, 0.64, colour) + box(0.03, 0.34, 0.94, 0.1, WHITE);
    return (P[name] || (() => body()))();
  }
  if (typeof module !== "undefined") module.exports = { picture }; else g.Pictures = { picture };
})(this);

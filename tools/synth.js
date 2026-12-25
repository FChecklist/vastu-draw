/* Made-up floor plans with their truth, so wall finding can be tested without any private drawing.
   Each seed gives one plan: hand wobble, graph paper, a coloured wheel over the plan, a sheet border and title block,
   a small tilt and uneven light are switched on at random. Seeds in HELD are never used for tuning. */
"use strict";
const TUNE = Array.from({ length: 20 }, (_, i) => i + 1), HELD = Array.from({ length: 10 }, (_, i) => i + 101);

async function make(page, seed) {
  const got = await page.evaluate(seed => {
    let s = seed * 2654435761 % 4294967296;
    const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
    const W = 1600, H = 1200, c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    g.fillStyle = "#e9e6df"; g.fillRect(0, 0, W, H);
    const grid = rnd() < 0.45, wheel = rnd() < 0.4, sheet = rnd() < 0.35, hand = rnd() < 0.65, double = !hand && rnd() < 0.7;
    const tilt = (rnd() - 0.5) * (hand ? 0.07 : 0.02);
    if (grid) {
      g.strokeStyle = "rgba(90,130,120,.45)"; g.lineWidth = 1;
      g.beginPath();
      for (let x = 0; x < W; x += 18) { g.moveTo(x, 0); g.lineTo(x, H); }
      for (let y = 0; y < H; y += 18) { g.moveTo(0, y); g.lineTo(W, y); }
      g.stroke();
    }
    /* the plan: an L or rectangle cut into rooms */
    const x0 = 250 + rnd() * 80, y0 = 180 + rnd() * 80, x1 = 1200 + rnd() * 150, y1 = 900 + rnd() * 120;
    const rooms = [{ x0, y0, x1, y1 }];
    for (let i = 0; i < 4 + Math.floor(rnd() * 4); i++) {
      rooms.sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0));
      const r = rooms.shift(), across = r.x1 - r.x0 > r.y1 - r.y0, at = 0.35 + rnd() * 0.3;
      if (across) { const x = r.x0 + at * (r.x1 - r.x0); rooms.push({ ...r, x1: x }, { ...r, x0: x }); }
      else { const y = r.y0 + at * (r.y1 - r.y0); rooms.push({ ...r, y1: y }, { ...r, y0: y }); }
    }
    let outline = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const corner = rooms.find(r => r.x1 === x1 && r.y1 === y1);
    if (corner && rooms.length > 3 && rnd() < 0.5) {
      outline = [[x0, y0], [x1, y0], [x1, corner.y0], [corner.x0, corner.y0], [corner.x0, y1], [x0, y1]];
      rooms.splice(rooms.indexOf(corner), 1);
    }
    const walls = [], keys = new Set();
    for (const r of rooms) for (const l of [[[r.x0, r.y0], [r.x1, r.y0]], [[r.x1, r.y0], [r.x1, r.y1]], [[r.x0, r.y1], [r.x1, r.y1]], [[r.x0, r.y0], [r.x0, r.y1]]]) {
      const key = l.flat().map(Math.round).join();
      if (!keys.has(key)) { keys.add(key); walls.push(l); }
    }
    const turn = ([x, y]) => {
      const dx = x - W / 2, dy = y - H / 2;
      return [W / 2 + Math.cos(tilt) * dx - Math.sin(tilt) * dy, H / 2 + Math.sin(tilt) * dx + Math.cos(tilt) * dy];
    };
    const stroke = (a, b, width, colour, wob) => {
      g.strokeStyle = colour; g.lineWidth = width; g.beginPath();
      const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 60));
      for (let i = 0; i <= n; i++) {
        const p = turn([a[0] + (b[0] - a[0]) * i / n + (rnd() - 0.5) * wob, a[1] + (b[1] - a[1]) * i / n + (rnd() - 0.5) * wob]);
        i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]);
      }
      g.stroke();
    };
    const pen = hand ? ["#3a3a40", "#55555c", "#2b2b30"][Math.floor(rnd() * 3)] : "#111";
    for (const [a, b] of walls) {
      const level = a[1] === b[1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      /* a door gap in the middle of some walls; the truth line runs through it */
      const parts = len > 180 && rnd() < 0.4 ? [[0, 0.38], [0.62, 1]] : [[0, 1]];
      for (const [p, q] of parts) {
        const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        if (double) for (const off of [-6, 6]) {
          const u = at(p), v = at(q);
          if (level) { u[1] += off; v[1] += off; } else { u[0] += off; v[0] += off; }
          stroke(u, v, 2.5, pen, 0);
        }
        else stroke(at(p), at(q), hand ? 3 + rnd() * 3 : 5 + rnd() * 6, pen, hand ? 5 : 0);
        if (hand && rnd() < 0.4) stroke(at(p), at(q), 2, pen, 9);
      }
    }
    g.fillStyle = "#333"; g.font = "28px sans-serif";
    for (const r of rooms) { const p = turn([(r.x0 + r.x1) / 2 - 50, (r.y0 + r.y1) / 2]); g.fillText(["Bed room", "Kitchen", "Toilet", "Dining", "10 x 12"][Math.floor(rnd() * 5)], p[0], p[1]); }
    if (wheel) {
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const colour = rnd() < 0.5 ? "#2bb24c" : "#333";
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8 + 0.3 + rnd() * 0.05;
        stroke([cx, cy], [cx + 520 * Math.cos(a), cy + 520 * Math.sin(a)], 1.5, colour, 0);
      }
      g.strokeStyle = "#c33"; g.lineWidth = 22; g.beginPath(); g.arc(cx, cy, 300, 0, 2); g.stroke();
      g.strokeStyle = colour; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, 400, 0, 7); g.stroke();
    }
    if (sheet) {
      g.strokeStyle = "#111"; g.lineWidth = 2;
      g.strokeRect(20, 20, W - 40, H - 40);
      g.strokeRect(W - 170, 20, 150, H - 40);
      for (let y = 700; y < H - 60; y += 60) g.strokeRect(W - 170, y, 150, 60);
    }
    /* uneven light, as in a photo */
    const light = g.createLinearGradient(0, 0, W, H);
    light.addColorStop(0, "rgba(0,0,0,0)"); light.addColorStop(1, `rgba(0,0,0,${rnd() * 0.35})`);
    g.fillStyle = light; g.fillRect(0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data;
    let str = "";
    for (let i = 0; i < d.length; i += 32768) str += String.fromCharCode.apply(null, d.subarray(i, i + 32768));
    return { w: W, h: H, data: btoa(str), truth: { outline: outline.map(turn), walls: walls.map(l => ({ line: l.map(turn) })) } };
  }, seed);
  return { px: { w: got.w, h: got.h, data: new Uint8ClampedArray(Buffer.from(got.data, "base64")) }, truth: got.truth };
}
module.exports = { make, TUNE, HELD };

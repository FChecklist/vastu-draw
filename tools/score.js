/* Scores automatic wall and outline finding against truth files (matching rules of the accuracy specification).
   Drawings and truth files stay outside the repository.
   node tools/score.js --data <folder holding truth/, the drawings, rendered/ and holdout.txt> [--method old|new] [--set tune|held] [--opt '{"contrast":18}']
   Without --data it scores the made-up plans of tools/synth.js (seeds 1-20 for tuning, 101-110 held back). */
"use strict";
const fs = require("fs"), path = require("path");
const { chromium } = require("@playwright/test");
const Reader = require("../reader.js"), Walls = require("../walls.js"), Engine = require("../engine.js"), synth = require("./synth.js");

const arg = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : process.argv[i + 1]; };

/* ---------- geometry ---------- */
const dist = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
const angle = l => Math.atan2(l[1][1] - l[0][1], l[1][0] - l[0][0]) * 180 / Math.PI;
const apart = (a, b) => { const d = Math.abs(angle(a) - angle(b)) % 180; return Math.min(d, 180 - d); };
/* share of the length of `lines` that lies within T and 5 degrees of one of `others` */
function covered(lines, others, T) {
  let good = 0, all = 0;
  for (const l of lines) {
    const len = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]), n = Math.max(1, Math.round(len / 3));
    const same = others.filter(o => apart(l, o) <= 5);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, p = [l[0][0] + t * (l[1][0] - l[0][0]), l[0][1] + t * (l[1][1] - l[0][1])];
      all += len / n;
      if (same.some(o => dist(p, o[0], o[1]) <= T)) good += len / n;
    }
  }
  return all ? good / all : 0;
}
const inside = (x, y, poly) => poly.reduce((v, a, i) => {
  const b = poly[(i + 1) % poly.length];
  return (a[1] > y) !== (b[1] > y) && x < a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]) ? !v : v;
}, false);
function iou(a, b, w, h) {
  if (a.length < 3) return 0;
  let both = 0, any = 0;
  const step = Math.max(w, h) / 400;
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    const p = inside(x, y, a), q = inside(x, y, b);
    if (p && q) both++;
    if (p || q) any++;
  }
  return any ? both / any : 0;
}
/* overlap of the true outline with the rooms the drawing screen closes from these walls (nothing closed scores 0) */
function shown(walls, truth, w, h) {
  const plan = Engine.empty(), tol = 0.7 * w / 70;
  for (const l of walls) Engine.addWall(plan, { x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }, tol);
  const faces = Engine.rooms(plan).map(f => f.pts.map(q => [q.x, q.y]));
  let both = 0, any = 0;
  const step = Math.max(w, h) / 300;
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    const p = faces.some(f => inside(x, y, f)), q = inside(x, y, truth);
    if (p && q) both++;
    if (p || q) any++;
  }
  return any ? both / any : 0;
}
function score(found, truth, w, h) {
  const xs = truth.outline.map(p => p[0]), ys = truth.outline.map(p => p[1]);
  const T = 0.015 * Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const real = truth.walls.map(x => x.line), got = found.walls.map(x => [[x.x1, x.y1], [x.x2, x.y2]]);
  const P = covered(got, real, T), R = covered(real, got, T);
  return { P, R, walls: P + R ? 2 * P * R / (P + R) : 0, outline: shown(found.walls, truth.outline, w, h) };
}

/* ---------- the two methods ---------- */
/* before: what version 1.3.1 does */
function old(rgba, w, h) {
  const { ink } = Reader.clean(rgba, w, h);
  const lines = Reader.dropFrame(Reader.findLines(ink, w, h, Math.round(Math.max(w, h) / 90)), w, h);
  return { walls: Reader.findWalls(lines, w / 70) };
}

/* ---------- pictures: opened in a real browser, sized as the app sizes them ---------- */
async function pixels(page, bytes, type) {
  const got = await page.evaluate(async ([b64, type]) => {
    const img = new Image();
    img.src = `data:${type};base64,${b64}`;
    await img.decode();
    /* the app: at most 2400 on the long side when opened, then enlarged up to 2.5 times for reading */
    const open = Math.min(1, 2400 / Math.max(img.width, img.height));
    const k = open * Math.min(2.5, 2400 / (Math.max(img.width, img.height) * open));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let s = "";
    for (let i = 0; i < d.length; i += 32768) s += String.fromCharCode.apply(null, d.subarray(i, i + 32768));
    return { w: c.width, h: c.height, k, data: btoa(s) };
  }, [bytes.toString("base64"), type]);
  return { w: got.w, h: got.h, k: got.k, data: new Uint8ClampedArray(Buffer.from(got.data, "base64")) };
}
const scaled = (truth, k) => ({
  outline: truth.outline.map(p => [p[0] * k, p[1] * k]),
  walls: truth.walls.map(w => ({ line: w.line.map(p => [p[0] * k, p[1] * k]) }))
});

async function main() {
  const data = arg("data"), method = arg("method", "new"), set = arg("set", "tune"), opt = JSON.parse(arg("opt", "{}"));
  const browser = await chromium.launch(), page = await browser.newPage();
  const cases = [];
  if (data) {
    /* holdout.txt names the held back plans: one per line, # starts a remark */
    const list = path.join(data, "holdout.txt");
    const held = new Set(fs.existsSync(list) ? fs.readFileSync(list, "utf8").split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith("#")) : []);
    for (const f of fs.readdirSync(path.join(data, "truth")).filter(f => f.endsWith(".json") && held.has(f.slice(0, -5)) === (set === "held")).sort()) {
      const t = JSON.parse(fs.readFileSync(path.join(data, "truth", f), "utf8"));
      const file = /\.pdf$/i.test(t.image) ? path.join(data, "rendered", t.name + ".png") : path.join(data, t.image);
      cases.push({ name: t.name, load: async () => {
        const px = await pixels(page, fs.readFileSync(file), /png$/i.test(file) ? "image/png" : "image/jpeg");
        return { px, truth: scaled(t, px.k) };
      } });
    }
  } else {
    for (const seed of set === "held" ? synth.HELD : synth.TUNE) cases.push({ name: "synthetic-" + seed, load: async () => synth.make(page, seed) });
  }
  const rows = [];
  for (const c of cases) {
    let got;
    try { got = await c.load(); }
    catch (e) {
      /* a drawing that cannot be opened scores 0 */
      console.error(c.name + " could not be opened: " + e.message.split("\n")[0]);
      rows.push({ name: c.name, ms: 0, P: 0, R: 0, walls: 0, outline: 0 });
      continue;
    }
    const { px, truth } = got, from = Date.now();
    const found = method === "old" ? old(px.data, px.w, px.h) : Walls.detect(px.data, px.w, px.h, Object.assign({ today: old(px.data, px.w, px.h).walls }, opt));
    const s = score(found, truth, px.w, px.h);
    rows.push(Object.assign({ name: c.name, ms: Date.now() - from }, s));
  }
  await browser.close();
  const pc = v => (100 * v).toFixed(1).padStart(6);
  const mean = k => rows.reduce((a, r) => a + r[k], 0) / rows.length;
  console.log(`method ${method}: precision recall  walls outline  ms`);
  for (const r of rows) console.log(`${r.name.padEnd(24)}${pc(r.P)}${pc(r.R)}${pc(r.walls)}${pc(r.outline)} ${r.ms}`);
  console.log(`${"MEAN".padEnd(24)}${pc(mean("P"))}${pc(mean("R"))}${pc(mean("walls"))}${pc(mean("outline"))}`);
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { score, covered, iou, pixels, scaled, old };

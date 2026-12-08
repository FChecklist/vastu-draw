/* Text reader: PaddleOCR PP-OCRv5 mobile models run with ONNX Runtime. No image leaves the device.
   An image here is {data: Uint8Array of grey pixels, w, h}. */
(function (root) {
  "use strict";

  function resize(img, w, h) {
    const out = new Uint8Array(w * h), sx = img.w / w, sy = img.h / h;
    for (let y = 0; y < h; y++) {
      const fy = Math.max(0, Math.min(img.h - 1, (y + 0.5) * sy - 0.5)), y0 = fy | 0, y1 = Math.min(img.h - 1, y0 + 1), ty = fy - y0;
      for (let x = 0; x < w; x++) {
        const fx = Math.max(0, Math.min(img.w - 1, (x + 0.5) * sx - 0.5)), x0 = fx | 0, x1 = Math.min(img.w - 1, x0 + 1), tx = fx - x0;
        const a = img.data[y0 * img.w + x0], b = img.data[y0 * img.w + x1], c = img.data[y1 * img.w + x0], d = img.data[y1 * img.w + x1];
        out[y * w + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
      }
    }
    return { data: out, w, h };
  }

  function crop(img, x, y, w, h) {
    x = Math.max(0, x | 0); y = Math.max(0, y | 0);
    w = Math.max(1, Math.min(img.w - x, Math.round(w))); h = Math.max(1, Math.min(img.h - y, Math.round(h)));
    const out = new Uint8Array(w * h);
    for (let r = 0; r < h; r++) out.set(img.data.subarray((y + r) * img.w + x, (y + r) * img.w + x + w), r * w);
    return { data: out, w, h };
  }

  /* quarter turns clockwise */
  function turn(img, quarters) {
    let q = ((quarters % 4) + 4) % 4, cur = img;
    while (q--) {
      const out = new Uint8Array(cur.w * cur.h);
      for (let y = 0; y < cur.h; y++)
        for (let x = 0; x < cur.w; x++) out[x * cur.h + (cur.h - 1 - y)] = cur.data[y * cur.w + x];
      cur = { data: out, w: cur.h, h: cur.w };
    }
    return cur;
  }

  /* groups of touching pixels above the threshold become boxes */
  function boxes(prob, w, h) {
    const seen = new Uint8Array(w * h), stack = [], out = [];
    for (let s = 0; s < w * h; s++) {
      if (seen[s] || prob[s] < 0.3) continue;
      let x0 = w, y0 = h, x1 = 0, y1 = 0, n = 0, sum = 0;
      seen[s] = 1; stack.push(s);
      while (stack.length) {
        const i = stack.pop(), x = i % w, y = (i / w) | 0;
        n++; sum += prob[i];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
          if (j >= 0 && j < w * h && !seen[j] && prob[j] >= 0.3) { seen[j] = 1; stack.push(j); }
      }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      if (n < 12 || bw < 4 || bh < 4 || sum / n < 0.55) continue;
      /* the model marks the core of the text, so grow the box back */
      const d = (bw * bh * 1.6) / (2 * (bw + bh));
      out.push({ x: x0 - d, y: y0 - d, w: bw + 2 * d, h: bh + 2 * d });
    }
    return out;
  }

  async function detect(ort, session, img, maxSide) {
    const k = Math.min(1, maxSide / Math.max(img.w, img.h));
    const W = Math.max(32, Math.round((img.w * k) / 32) * 32), H = Math.max(32, Math.round((img.h * k) / 32) * 32);
    const small = resize(img, W, H), input = new Float32Array(3 * W * H);
    const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
    for (let c = 0; c < 3; c++)
      for (let i = 0; i < W * H; i++) input[c * W * H + i] = (small.data[i] / 255 - mean[c]) / std[c];
    const res = await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, H, W]) });
    const prob = res[session.outputNames[0]].data;
    return boxes(prob, W, H).map(b => ({ x: (b.x * img.w) / W, y: (b.y * img.h) / H, w: (b.w * img.w) / W, h: (b.h * img.h) / H }));
  }

  async function recognise(ort, session, dict, img) {
    const H = 48, W = Math.max(16, Math.min(1200, Math.round((img.w * H) / img.h)));
    const small = resize(img, W, H), input = new Float32Array(3 * W * H);
    for (let i = 0; i < W * H; i++) input[i] = input[W * H + i] = input[2 * W * H + i] = small.data[i] / 127.5 - 1;
    const res = await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, H, W]) });
    const out = res[session.outputNames[0]], [, T, C] = out.dims, p = out.data;
    let text = "", last = 0, sum = 0, n = 0;
    for (let t = 0; t < T; t++) {
      let best = 0, bv = p[t * C];
      for (let c = 1; c < C; c++) if (p[t * C + c] > bv) { bv = p[t * C + c]; best = c; }
      if (best && best !== last) { text += best - 1 < dict.length ? dict[best - 1] : " "; sum += bv; n++; }
      last = best;
    }
    return { text: text.trim(), score: n ? sum / n : 0 };
  }

  /* pieces of one word found twice, on two tiles, become one box */
  function merge(list) {
    const out = [];
    for (let b of list) {
      for (let i = 0; i < out.length; i++) {
        const o = out[i], ox = Math.min(o.x + o.w, b.x + b.w) - Math.max(o.x, b.x), oy = Math.min(o.y + o.h, b.y + b.h) - Math.max(o.y, b.y);
        if (ox <= 0 || oy <= 0) continue;
        const upright = o.h > o.w * 1.5 && b.h > b.w * 1.5;
        if (upright ? ox < 0.6 * Math.min(o.w, b.w) : oy < 0.6 * Math.min(o.h, b.h)) continue;
        const x = Math.min(o.x, b.x), y = Math.min(o.y, b.y);
        b = { x, y, w: Math.max(o.x + o.w, b.x + b.w) - x, h: Math.max(o.y + o.h, b.y + b.h) - y };
        out.splice(i, 1); i = -1;
      }
      out.push(b);
    }
    return out;
  }

  /* the page is searched in tiles, so a phone does not run out of memory */
  async function find(ort, session, img, progress, size = 960, overlap = 192) {
    const starts = len => { const out = [0]; while (out[out.length - 1] + size < len) out.push(Math.min(len - size, out[out.length - 1] + size - overlap)); return out; };
    const all = [], ys = starts(img.h), xs = starts(img.w);
    let done = 0;
    for (const y of ys)
      for (const x of xs) {
        const tile = crop(img, x, y, size, size);
        for (const b of await detect(ort, session, tile, size)) all.push({ x: b.x + x, y: b.y + y, w: b.w, h: b.h });
        if (progress) progress("find", ++done, ys.length * xs.length);
      }
    return merge(all);
  }

  /* every piece of text on the page; tall boxes are read sideways both ways */
  async function read(ort, sessions, dict, img, progress) {
    const found = await find(ort, sessions.det, img, progress), out = [];
    for (let i = 0; i < found.length; i++) {
      const b = found[i], piece = crop(img, b.x, b.y, b.w, b.h);
      let best;
      if (piece.h > piece.w * 1.5) {
        const a = await recognise(ort, sessions.rec, dict, turn(piece, 1)), c = await recognise(ort, sessions.rec, dict, turn(piece, 3));
        best = a.score > c.score ? a : c; best.sideways = true;
      } else best = await recognise(ort, sessions.rec, dict, piece);
      if (best.text && best.score > 0.45) out.push(Object.assign(best, { x: b.x, y: b.y, w: b.w, h: b.h }));
      if (progress) progress("read", i + 1, found.length);
    }
    return out;
  }

  const api = { resize, crop, turn, boxes, detect, merge, find, recognise, read };
  if (typeof module !== "undefined") module.exports = api;
  else root.OCR = api;
})(this);

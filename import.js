/* "Read a plan": a step by step reader for PDF, picture and CAD (DXF) files. The user confirms everything. */
/* VDRW 1.4.0 (CHG-VDRW-20261226-001, 26 Dec 2026): the chosen file is previewed, unclear photos are warned about, plain file errors. */
(function () {
  "use strict";
  const MAX_BYTES = 40 * 1024 * 1024;
  const MAX = 2400, STAGES = ["Open", "Turn", "Pick floor", "Read", "Check text", "Size & walls", "Finish"];
  const box = document.createElement("div");
  box.id = "reader"; box.hidden = true;
  document.body.appendChild(box);
  let S = null, ortReady = null;

  const note = (html, cls = "") => `<p class="${cls}">${html}</p>`;
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const white = c => { const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); return g; };
  const rotated = (src, q) => {
    const odd = q % 2, c = canvas(odd ? src.height : src.width, odd ? src.width : src.height), g = c.getContext("2d");
    g.translate(c.width / 2, c.height / 2); g.rotate((q * Math.PI) / 2); g.drawImage(src, -src.width / 2, -src.height / 2);
    return c;
  };
  const pause = () => new Promise(r => setTimeout(r, 30));

  function frame(stage, body, buttons = "") {
    box.hidden = false;
    box.innerHTML = `<p class="rtitle">Step 1: Upload the drawing</p><div class="rhead">${STAGES.map((s, i) => `<span class="${i === stage ? "on" : i < stage ? "done" : ""}">${i + 1} ${s}</span>`).join("")}</div>
      <div class="rbody">${body}</div><div class="rfoot"><button data-r="cancel">Cancel</button><span>${buttons}</span></div>`;
  }
  const view = () => box.querySelector(".rbody");

  /* a wheel, a clock and a bar, so a long step never looks stuck */
  const busy = () => `<div class="busy"><span class="wheel"></span><b data-clock>0:00</b><span data-now>Working…</span></div><div class="readbar"><i data-bar></i></div>`;
  function startClock() {
    const el = box.querySelector("[data-clock]"), from = Date.now();
    const timer = setInterval(() => {
      if (!el.isConnected) return clearInterval(timer);
      const s = Math.floor((Date.now() - from) / 1000);
      el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    }, 250);
  }
  function now(text, percent) {
    const t = box.querySelector("[data-now]"), b = box.querySelector("[data-bar]");
    if (t) t.textContent = text;
    if (b && percent !== undefined) b.style.width = percent + "%";
  }
  function close() { box.hidden = true; box.innerHTML = ""; S = null; }

  /* ---- 1 open ---- */
  function open(file) {
    S = { quarters: 0, pdfText: null, dxf: null, photo: false };
    frame(0, `<h3>Open your plan</h3><label class="btn primary">Choose a file<input data-r="file" type="file" accept=".pdf,.dxf,.dwg,image/*" hidden></label>
      ${note("PDF, scanned page, phone photo, hand sketch, or CAD saved as DXF.")}
      ${note("The file stays on this device. Nothing is uploaded.")}<div data-msg></div>`);
    if (file) load(file);
  }
  const say = m => { const el = box.querySelector("[data-msg]"); if (el) el.innerHTML = m; };

  async function load(file) {
    const name = file.name.toLowerCase();
    /* 1.4.0: a wrong or huge file is turned away at once, with what to do next */
    if (!/\.(pdf|dxf|dwg|jpe?g|png|webp|gif|bmp|heic|heif|avif)$/.test(name) && !(file.type || "").startsWith("image/") && file.type !== "application/pdf")
      return say("<b>This kind of file cannot be used.</b> Press “Choose a file” and pick a photo, a picture (JPG or PNG), a PDF or a DXF file.");
    if (file.size > MAX_BYTES)
      return say("<b>This file is too big (over 40 MB).</b> Take a photo of the drawing instead, or choose a smaller file.");
    try {
      if (name.endsWith(".dwg")) return say("<b>DWG cannot be read in a browser.</b> In your CAD program use <i>Save As → DXF</i>, then open that file.");
      say(busy());
      startClock();
      now("Opening your file…", 20);
      await pause();
      S.isDxf = name.endsWith(".dxf");
      if (S.isDxf) return loadDxf(await file.text());
      if (name.endsWith(".pdf") || file.type === "application/pdf") return await loadPdf(file);
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); });
      const k = Math.min(1, MAX / Math.max(img.width, img.height)), c = canvas(img.width * k, img.height * k);
      white(c).drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      S.page = c; S.photo = true; turnStage();
    } catch (e) { console.error(e); say("<b>This file could not be opened.</b> It may be damaged. Press “Choose a file” and pick another, or take a new photo of the drawing."); }
  }

  async function loadPdf(file) {
    const pdfjs = await import("./vendor/pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.mjs";
    S.pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    if (S.pdf.numPages === 1) return pdfPage(1);
    frame(0, `<h3>This PDF has ${S.pdf.numPages} pages. Which one has the plan?</h3><div class="row">${Array.from({ length: Math.min(S.pdf.numPages, 40) }, (_, i) => `<button data-r="page" data-n="${i + 1}">Page ${i + 1}</button>`).join("")}</div>`);
  }
  async function pdfPage(n) {
    const page = await S.pdf.getPage(n), one = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: MAX / Math.max(one.width, one.height) });
    const c = canvas(vp.width, vp.height);
    white(c);
    await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
    /* if the PDF carries real text (made by CAD), use it instead of reading the picture */
    const content = await page.getTextContent();
    const items = content.items.filter(t => t.str.trim()).map(t => {
      const m = t.transform, [x, y] = vp.convertToViewportPoint(m[4], m[5]), h = Math.hypot(m[2], m[3]) * vp.scale, w = t.width * vp.scale;
      return { text: t.str.trim(), x, y: y - h, w, h, score: 1 };
    });
    S.pdfText = items.length >= 10 ? items : null;
    S.page = c; turnStage();
  }

  function loadDxf(source) {
    const d = Reader.readDxf(source);
    if (!d.segs.length) return say("No lines were found in this DXF file.");
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const s of d.segs) { x0 = Math.min(x0, s.x1, s.x2); x1 = Math.max(x1, s.x1, s.x2); y0 = Math.min(y0, s.y1, s.y2); y1 = Math.max(y1, s.y1, s.y2); }
    const k = (MAX - 80) / (Math.max(x1 - x0, y1 - y0) || 1), c = canvas((x1 - x0) * k + 80, (y1 - y0) * k + 80), g = white(c);
    const X = x => (x - x0) * k + 40, Y = y => (y1 - y) * k + 40;
    g.strokeStyle = "#000"; g.lineWidth = 2; g.beginPath();
    for (const s of d.segs) { g.moveTo(X(s.x1), Y(s.y1)); g.lineTo(X(s.x2), Y(s.y2)); }
    g.stroke();
    g.fillStyle = "#000";
    S.pdfText = d.texts.map(t => {
      const h = Math.max(10, t.size * k);
      g.font = `${h}px sans-serif`;
      const w = g.measureText(t.text).width;
      return { text: t.text, x: X(t.x) - w * t.ha, y: Y(t.y) - h * (1 - t.va), w, h, score: 1 };
    });
    S.dxfPerFt = d.feetPerUnit ? k / d.feetPerUnit : 0;
    S.slant = d.segs.map(s => [X(s.x1) - c.width / 2, Y(s.y1) - c.height / 2, X(s.x2) - c.width / 2, Y(s.y2) - c.height / 2]);
    S.page = c; turnStage();
  }

  /* ---- 2 turn, 3 pick the floor ---- */
  function show(src, cls = "") {
    const el = canvas(src.width, src.height);
    el.getContext("2d").drawImage(src, 0, 0);
    el.className = "page " + cls;
    view().appendChild(el);
    return el;
  }
  /* 1.4.0: the chosen file is shown first. A photo is also checked here, on this phone, for being dark, blurred or tilted */
  const FAULTS = {
    dark: "It is too dark. Move near a window or switch on a light.",
    blurry: "It is blurred. Hold the phone still and tap the drawing to focus before you take it.",
    tilted: "It is strongly tilted. Hold the phone straight above the paper, with the edges level."
  };
  function faultsOf() {
    if (!S.photo || S.anyway) return [];
    const k = Math.min(1, 1000 / Math.max(S.page.width, S.page.height)), c = canvas(S.page.width * k, S.page.height * k), g = white(c);
    g.imageSmoothingQuality = "high"; /* thin lines must survive being made smaller */
    g.drawImage(S.page, 0, 0, c.width, c.height);
    return Quality.check(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height).problems;
  }
  function turnStage() {
    const faults = faultsOf();
    const pickers = `<input data-r="file" data-another type="file" accept=".pdf,.dxf,.dwg,image/*" hidden><input data-r="file" data-retake type="file" accept="image/*" capture="environment" hidden><div data-msg></div>`;
    if (faults.length)
      frame(1, `<div class="warn unclear" role="alert"><h3>Photo not clear, retake</h3><ul>${faults.map(p => `<li>${FAULTS[p]}</li>`).join("")}</ul></div>${pickers}`,
        `<button data-r="anyway">Use it anyway</button><button class="primary" data-r="retake">Retake</button>`);
    else
      frame(1, `<h3>Is this the right drawing?</h3>${note("The writing should be the right way up. If not, press Turn left or Turn right.")}<div class="row"><button data-r="left">⟲ Turn left</button><button data-r="right">Turn right ⟳</button></div>${pickers}`,
        `<button data-r="another">Choose another</button><button class="primary" data-r="upright">Use this</button>`);
    show(S.page);
  }
  function turnBy(q) {
    S.page = rotated(S.page, q);
    if (S.pdfText) S.pdfText = null; /* the text positions no longer match: read the picture instead */
    S.quarters += q; turnStage();
  }
  function floorStage() {
    S.pick = null;
    frame(2, `<h3>Drag a box around one floor</h3>${note("If the page has only one plan, press Whole page. Each floor is a separate drawing.")}`, `<button data-r="whole">Whole page</button><button class="primary" data-r="picked" disabled>Use my box</button>`);
    const el = show(S.page, "pickable");
    let from = null;
    const at = e => { const r = el.getBoundingClientRect(); return { x: ((e.clientX - r.left) * el.width) / r.width, y: ((e.clientY - r.top) * el.height) / r.height }; };
    const paint = () => {
      const g = el.getContext("2d");
      g.drawImage(S.page, 0, 0);
      if (!S.pick) return;
      g.strokeStyle = "#c8650a"; g.lineWidth = el.width / 250; g.strokeRect(S.pick.x, S.pick.y, S.pick.w, S.pick.h);
    };
    el.onpointerdown = e => { from = at(e); try { el.setPointerCapture(e.pointerId); } catch {} };
    el.onpointermove = e => { if (!from) return; const p = at(e); S.pick = { x: Math.max(0, Math.min(from.x, p.x)), y: Math.max(0, Math.min(from.y, p.y)), w: Math.abs(p.x - from.x), h: Math.abs(p.y - from.y) }; paint(); };
    el.onpointerup = () => { from = null; box.querySelector("[data-r=picked]").disabled = !(S.pick && S.pick.w > 100 && S.pick.h > 100); };
  }

  /* VDRW 1.3.0: a photo taken at a slant is made flat by moving four dots to the corners of the paper. It can be skipped. */
  function straightenStage() {
    const W = S.page.width, H = S.page.height;
    S.corners = [[0, 0], [W, 0], [W, H], [0, H]].map(([x, y]) => ({ x, y }));
    S.moved = false;
    const pad = Math.round(Math.max(W, H) * 0.07); /* room round the picture, so a dot on a corner is whole */
    frame(1, `<h3>Drag the 4 dots to the corners of the plan</h3><div data-msg></div>`, `<button data-r="no-straight">Skip</button><button class="primary" data-r="straight">Straighten</button>`);
    const el = canvas(W + 2 * pad, H + 2 * pad);
    el.className = "page pickable";
    view().appendChild(el);
    let held = -1;
    const at = e => { const r = el.getBoundingClientRect(); return { x: Math.max(0, Math.min(W, ((e.clientX - r.left) * el.width) / r.width - pad)), y: Math.max(0, Math.min(H, ((e.clientY - r.top) * el.height) / r.height - pad)) }; };
    const paint = () => {
      const g = el.getContext("2d"), dot = 22 * el.width / (el.getBoundingClientRect().width || el.width);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = "#fff"; g.fillRect(0, 0, el.width, el.height);
      g.translate(pad, pad);
      g.drawImage(S.page, 0, 0);
      g.strokeStyle = "#c8650a"; g.lineWidth = dot / 6; g.beginPath();
      S.corners.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      g.closePath(); g.stroke();
      g.fillStyle = "rgba(200,101,10,.55)";
      for (const p of S.corners) { g.beginPath(); g.arc(p.x, p.y, dot, 0, 7); g.fill(); }
    };
    el.onpointerdown = e => {
      const p = at(e), far = c => Math.hypot(c.x - p.x, c.y - p.y);
      held = S.corners.reduce((best, c, i) => (far(c) < far(S.corners[best]) ? i : best), 0);
      try { el.setPointerCapture(e.pointerId); } catch {}
    };
    el.onpointermove = e => { if (held < 0) return; S.corners[held] = at(e); S.moved = true; paint(); };
    el.onpointerup = el.onpointercancel = () => { held = -1; };
    paint();
  }
  function straighten() {
    if (!S.moved) return floorStage(); /* no dot was moved: the whole picture is kept as it is */
    if (!Reader.goodQuad(S.corners)) return say("The dots cross each other. Put one dot at each corner.");
    const W = S.page.width, H = S.page.height, size = Reader.flatSize(S.corners, MAX), c = canvas(size.w, size.h), g = c.getContext("2d");
    const out = g.createImageData(c.width, c.height);
    Reader.warp(S.page.getContext("2d").getImageData(0, 0, W, H).data, W, H, S.corners, out.data, c.width, c.height);
    g.putImageData(out, 0, 0);
    S.page = c; floorStage();
  }

  /* ---- 4 read ---- */
  function script(src) {
    return new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  }
  function textReader() {
    ortReady ||= (async () => {
      await script("vendor/ort.wasm.min.js");
      ort.env.wasm.wasmPaths = new URL("vendor/", location.href).href;
      ort.env.wasm.numThreads = 1;
      /* read in a background worker, so the clock keeps running */
      ort.env.wasm.proxy = true;
      ort.env.logLevel = "error";
      /* keep memory low: phones stop the reader otherwise */
      const lean = { logSeverityLevel: 3, enableCpuMemArena: false, enableMemPattern: false };
      const det = await ort.InferenceSession.create("models/det.onnx", lean), rec = await ort.InferenceSession.create("models/rec.onnx", lean);
      const dict = await fetch("models/dict.json").then(r => r.json());
      return { sessions: { det, rec }, dict };
    })().catch(e => { ortReady = null; throw e; });
    return ortReady;
  }

  async function readStage() {
    const p = S.pick || { x: 0, y: 0, w: S.page.width, h: S.page.height };
    /* a small plan is enlarged so its letters can be read */
    const k = Math.min(2.5, MAX / Math.max(p.w, p.h));
    const c = canvas(p.w * k, p.h * k);
    white(c).drawImage(S.page, p.x, p.y, p.w, p.h, 0, 0, c.width, c.height);
    S.plan = c;
    frame(3, `<h3>Reading your plan</h3><ol class="log"><li data-s="clean">Removing stamps and coloured marks</li><li data-s="lines">Finding straight lines</li><li data-s="text">Reading the text</li></ol>${busy()}${note("Usually under a minute. The first time takes longer. Keep this page open.")}`);
    startClock();
    const step = (n, percent) => { box.querySelector(`[data-s=${n}]`)?.classList.add("on"); now(box.querySelector(`[data-s=${n}]`)?.textContent + "…", percent); };
    const mine = S;
    step("clean", 3); await pause();
    const rgba = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    const { grey, ink } = Reader.clean(rgba, c.width, c.height);
    step("lines", 8); await pause();
    S.lines = Reader.findLines(ink, c.width, c.height, Math.round(Math.max(c.width, c.height) / 90));
    if (!S.pick && !S.dxfPerFt) S.lines = Reader.dropFrame(S.lines, c.width, c.height);
    step("text", 12); await pause();
    let items = [];
    if (S.pdfText) {
      items = S.pdfText.map(t => ({ ...t, x: (t.x - p.x) * k, y: (t.y - p.y) * k, w: t.w * k, h: t.h * k })).filter(t => t.x >= 0 && t.y >= 0 && t.x < c.width && t.y < c.height);
    } else {
      try {
        now("Getting the text reader ready (first time: about 25 MB)…", 15);
        const R = await textReader();
        if (S !== mine) return;
        items = await OCR.read(ort, R.sessions, R.dict, { data: grey, w: c.width, h: c.height }, (stage, i, n) => {
          if (S !== mine) return;
          if (stage === "find") now(`Looking for text: part ${i} of ${n}`, 20 + Math.round((30 * i) / n));
          else now(`Reading text: ${i} of ${n}`, 50 + Math.round((50 * i) / n));
        });
      } catch (e) {
        console.error(e);
        S.textFailed = true;
      }
    }
    if (S !== mine) return;
    S.found = Reader.understand(items);
    textStage();
  }

  /* ---- 5 check the text ---- */
  const cut = t => {
    const c = canvas(Math.min(360, t.w + 8), t.h + 8);
    white(c).drawImage(S.plan, t.x - t.w / 2 - 4, t.y - t.h / 2 - 4, t.w + 8, t.h + 8, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.7);
  };
  const feet = v => { let i = Math.round(v * 12); const f = Math.floor(i / 12); return `${f}'${i % 12}"`; };
  function textStage() {
    const f = S.found, names = [...new Set(["", ...ROOMS])];
    const rows = f.rooms.map((r, i) => `<tr><td><input type="checkbox" data-room="${i}" checked></td><td><img src="${cut(r)}" alt=""></td><td><select data-name="${i}">${names.slice(1).map(n => `<option${n === r.name ? " selected" : ""}>${n}</option>`).join("")}</select></td></tr>`).join("");
    const sizes = f.sizes.map((s, i) => `<tr><td><input type="checkbox" data-size="${i}" checked></td><td><img src="${cut(s)}" alt=""></td><td><span class="two"><input data-a="${i}" inputmode="decimal" value="${Reader.decimalFeet(s.a)}"><input data-b="${i}" inputmode="decimal" value="${Reader.decimalFeet(s.b)}"></span></td></tr>`).join("");
    frame(4, `<h3>Check what was read</h3>${S.textFailed ? note("<b>The text reader could not start on this device.</b> You can continue and name the rooms yourself.", "warn") : ""}
      ${!f.rooms.length && !f.sizes.length && !S.textFailed ? note("No room names or sizes were found. You can add them yourself later.", "warn") : ""}
      ${rows ? `<h4>Room names (${f.rooms.length})</h4><table>${rows}</table>` : ""}${sizes ? `<h4>Room sizes in feet (${f.sizes.length})</h4><table>${sizes}</table>` : ""}
      ${f.floor ? note("Floor: <b>" + esc(f.floor) + "</b>") : ""}${f.area ? note("Area printed on plan: <b>" + esc(f.area) + "</b>") : ""}`,
      `<button data-r="back-floor">← Back</button><button class="primary" data-r="text-ok">Continue</button>`);
  }
  function keepText() {
    const f = S.found, on = (k, i) => box.querySelector(`[data-${k}="${i}"]`).checked;
    S.rooms = f.rooms.map((r, i) => ({ x: r.x, y: r.y, name: box.querySelector(`[data-name="${i}"]`).value, ok: on("room", i) })).filter(r => r.ok);
    /* an untouched box keeps the exact length that was read */
    const typed = (k, i, read) => { const el = box.querySelector(`[data-${k}="${i}"]`); return el.value === el.defaultValue ? read : Reader.parseLength(el.value); };
    S.sizes = f.sizes.map((s, i) => ({ x: s.x, y: s.y, a: typed("a", i, s.a), b: typed("b", i, s.b), ok: on("size", i) })).filter(s => s.ok && s.a && s.b);
  }

  /* ---- 6 size, walls, North ---- */
  async function sizeStage() {
    frame(5, `<h3>Working out the size…</h3>${busy()}`);
    startClock();
    now("Comparing printed sizes with the lines…", 50);
    await pause();
    const guess = S.dxfPerFt ? { perFt: S.dxfPerFt * (S.plan.width / (S.pick ? S.pick.w : S.page.width)), support: 0, of: 0, cad: true } : Reader.findScale(S.sizes, S.lines);
    S.guess = guess;
    S.walls = wallsFor(guess.perFt || S.plan.width / 70);
    S.points = []; S.known = 0; S.north = 0; S.useWalls = S.walls.length > 0; /* VDRW 1.3.0: walls are traced first and shown as suggestions */
    drawSizeStage();
  }
  /* a picture: walls.js looks at the picture itself, so the answer does not depend on the size. It is kept, as setting the size asks again */
  function pictureWalls(perFt) {
    if (S.seen && S.seen.plan === S.plan && S.seen.perFt === perFt) return S.seen.walls;
    const c = S.plan, rgba = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    S.seen = { plan: c, perFt, walls: Walls.detect(rgba, c.width, c.height, { today: Reader.findWalls(S.lines, perFt) }).walls };
    return S.seen.walls;
  }
  function wallsFor(perFt) {
    let found = S.dxfPerFt ? Reader.findWalls(S.lines, perFt) : pictureWalls(perFt);
    /* a CAD file drawn with single lines: every long line is a wall */
    if (S.dxfPerFt && found.length < 3) {
      const box = S.pick || { x: 0, y: 0, w: S.page.width, h: S.page.height };
      found = S.lines.h.map(l => ({ x1: l.a, y1: l.at, x2: l.b, y2: l.at })).concat(S.lines.v.map(l => ({ x1: l.at, y1: l.a, x2: l.at, y2: l.b })),
        Reader.slantWalls(S.slant, S.quarters, S.page.width, S.page.height, box, S.plan.width / box.w, perFt));
    }
    return found.map(w => ({ ...w, on: true }));
  }
  function drawSizeStage() {
    const g = S.guess, example = S.sizes[0] ? `, for example a ${esc(feet(S.sizes[0].a))} side` : "";
    const status = S.known ? note(`<b>Size set from your wall.</b>`) : g.cad ? note("<b>Size taken from the CAD file.</b>") :
      g.perFt ? note(`Estimated from the printed sizes (${g.support} of ${g.of} agree). <b>An estimate can be 10% out: tap one wall to set it exactly.</b>`, "warn") :
        note("<b>The size is not known yet.</b> Tap one wall to set it.", "warn");
    frame(5, `<h3>Size, walls and North</h3>${note(`1. Tap both ends of one length you know${example}, then type it.`)}
      <div class="row"><input data-r="length" inputmode="decimal" placeholder="15.5" size="8" value="${esc(S.lengthText || "")}"><button data-r="set-length">Set size</button><button data-r="clear-points">Clear points</button></div>${status}
      ${S.walls.length ? note(`2. <label><input type="checkbox" data-r="use-walls" ${S.useWalls ? "checked" : ""}> Show the ${S.walls.filter(w => w.on).length} walls found (orange). They are only suggestions: you can move or delete them next.</label>`) : note("2. <b>No walls were found. Trace them yourself:</b> press Continue, then tap ✎ Wall and tap from corner to corner.", "warn")}
      ${note(`3. On this page the North arrow points: <select data-r="north">${[["Up", 0], ["Up and right", 45], ["Right", 90], ["Down and right", 135], ["Down", 180], ["Down and left", 225], ["Left", 270], ["Up and left", 315]].map(([n, v]) => `<option value="${v}"${v === S.north ? " selected" : ""}>${n}</option>`).join("")}</select>`)}<div data-msg></div>`,
      `<button data-r="back-text">← Back</button><button class="primary" data-r="finish">Continue</button>`);
    const el = canvas(S.plan.width, S.plan.height);
    el.className = "page pickable";
    view().appendChild(el);
    const paint = () => {
      const c = el.getContext("2d");
      c.drawImage(S.plan, 0, 0);
      if (S.useWalls) {
        c.strokeStyle = "rgba(230,120,0,.85)"; c.lineWidth = el.width / 300; c.beginPath();
        for (const w of S.walls) if (w.on) { c.moveTo(w.x1, w.y1); c.lineTo(w.x2, w.y2); }
        c.stroke();
      }
      c.fillStyle = c.strokeStyle = "#d11f1f"; c.lineWidth = el.width / 400;
      for (const p of S.points) { c.beginPath(); c.arc(p.x, p.y, el.width / 220, 0, 7); c.fill(); }
      if (S.points.length === 2) { c.beginPath(); c.moveTo(S.points[0].x, S.points[0].y); c.lineTo(S.points[1].x, S.points[1].y); c.stroke(); }
    };
    el.onclick = e => {
      const r = el.getBoundingClientRect(), p = { x: ((e.clientX - r.left) * el.width) / r.width, y: ((e.clientY - r.top) * el.height) / r.height };
      /* settle onto a drawn line if the tap is near one */
      const near = (list, v, w) => list.filter(l => Math.abs(l.at - v) < el.width / 150 && w >= l.a - 20 && w <= l.b + 20).sort((a, b) => Math.abs(a.at - v) - Math.abs(b.at - v))[0];
      const vl = near(S.lines.v, p.x, p.y), hl = near(S.lines.h, p.y, p.x);
      if (S.points.length === 2) S.points = [];
      S.points.push({ x: vl ? vl.at : p.x, y: hl ? hl.at : p.y });
      paint();
    };
    paint();
  }
  function setLength() {
    const ft = Reader.parseLength(box.querySelector("[data-r=length]").value);
    if (S.points.length !== 2) return say("Tap two points on the plan first.");
    if (!ft || ft < 1) return say("Type the length in feet, like 15.5");
    S.known = Math.hypot(S.points[0].x - S.points[1].x, S.points[0].y - S.points[1].y) / ft;
    S.lengthText = box.querySelector("[data-r=length]").value;
    S.walls = wallsFor(S.known);
    drawSizeStage();
  }

  /* ---- 7 finish ---- */
  /* the warning on the last screen: shown when there is a drawing (walls, items or a traced picture) that would be replaced */
  function replaceNote() {
    return D.plan.walls.length || D.items.length || D.photo ? note("<b>Your present drawing will be replaced</b>: its walls, doors and windows, items, colours and comments, and the Suggested and After versions of this floor (other floors and the stored photos stay). Download it first if you want to keep it. Undo also brings it back.", "warn") : "";
  }
  function finishStage() {
    const sized = S.known ? "set from your wall" : S.guess.cad ? "from the CAD file" : S.guess.perFt ? "estimated (please check one wall later)" : "not set yet";
    frame(6, `<h3>Ready to put into your drawing</h3><ul><li>Plan picture, to trace over</li><li>${S.rooms.length} room names (they appear when the walls around them are closed)</li><li>${S.sizes.length} printed sizes, to check your rooms against</li>
      <li>${S.useWalls ? S.walls.length + " walls" : "No walls: you trace them, and your points settle onto the lines of the plan"}</li><li>Size: ${sized}</li></ul>
      ${replaceNote()}`,
      `<button data-r="back-size">← Back</button><button class="primary" data-r="apply">Put into my drawing</button>`);
  }
  function apply() {
    const perFt = S.known || S.guess.perFt || S.plan.width / 70;
    const jpg = S.plan.toDataURL("image/jpeg", 0.6);
    const data = fresh();
    data.info = { ...D.info }; /* a copy: the open drawing's details are not touched unless the plan is really loaded */
    data.perFt = perFt;
    data.measured = !!(S.known || S.guess.cad);
    data.photo = { src: jpg, w: S.plan.width, h: S.plan.height };
    data.north = (360 - S.north) % 360;
    data.guides = { h: S.lines.h.map(l => [Math.round(l.at), l.a, l.b]), v: S.lines.v.map(l => [Math.round(l.at), l.a, l.b]) };
    data.printed = S.sizes.map(s => ({ x: s.x, y: s.y, a: s.a, b: s.b }));
    data.plan.names = S.rooms.map(r => ({ x: r.x, y: r.y, name: r.name }));
    const floor = S.found.floor.toUpperCase(), floorName = !D.floors.length && /GROUND/.test(floor) ? "Ground" : !D.floors.length && /FIRST|UPPER/.test(floor) ? "1st" : null;
    if (S.useWalls) for (const w of S.walls) if (w.on) Engine.addWall(data.plan, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }, perFt * 0.7);
    if (floorName) data.info.floor = floorName; /* set on the copy, which only becomes the open drawing if loadDrawing accepts it */
    if (data.plan.walls.length) data.wallsSuggested = true; /* shown dashed until the user confirms them */
    /* a picture or PDF is traced step by step (flow.js). A CAD (DXF) file has exact walls, so those are kept as before. */
    if (!S.isDxf && typeof Flow !== "undefined") Flow.start(data);
    close();
    loadDrawing(data);
  }

  box.addEventListener("click", e => {
    const t = e.target.closest("[data-r]");
    if (!t || t.tagName === "INPUT" || t.tagName === "SELECT" || !S) return;
    const r = t.dataset.r;
    if (r === "cancel") close();
    else if (r === "page") pdfPage(+t.dataset.n);
    else if (r === "another") box.querySelector("[data-another]").click();
    else if (r === "retake") box.querySelector("[data-retake]").click();
    else if (r === "anyway") { S.anyway = true; turnStage(); }
    else if (r === "left") turnBy(3);
    else if (r === "right") turnBy(1);
    else if (r === "upright") (S.photo ? straightenStage : floorStage)();
    else if (r === "no-straight") floorStage();
    else if (r === "straight") straighten();
    else if (r === "whole") { S.pick = null; readStage(); }
    else if (r === "picked") readStage();
    else if (r === "back-floor") floorStage();
    else if (r === "text-ok") { keepText(); sizeStage(); }
    else if (r === "back-text") textStage();
    else if (r === "set-length") setLength();
    else if (r === "clear-points") { S.points = []; drawSizeStage(); }
    else if (r === "finish") finishStage();
    else if (r === "back-size") drawSizeStage();
    else if (r === "apply") apply();
  });
  box.addEventListener("change", e => {
    const r = e.target.dataset.r;
    if (r === "file" && e.target.files[0]) open(e.target.files[0]); /* a new choice starts clean */
    else if (r === "use-walls") { S.useWalls = e.target.checked; drawSizeStage(); }
    else if (r === "north") S.north = +e.target.value;
  });
  window.PlanReader = { open, state: () => S, replaceNote };
})();

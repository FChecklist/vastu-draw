/* Keeps this phone and laptop on the same drawing. Everything is encrypted here with a key made from the
   pairing code before it leaves the device; the relay never sees the code or the drawing. Loaded after app.js. */
/* round 29: sync is switched off in this build, the same as the button and the join box say. Nothing starts or joins while this is false. */
const SYNC_ENABLED = false;
const Sync = (() => {
  const HOME = location.protocol === "https:" ? location.origin : "https://vastu-draw.pages.dev";
  const STORE = "vastudraw.sync", LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const me = Math.random().toString(36).slice(2, 10);
  let on = null, socket = null, running = false, again = false, timer = 0, state = "off", applying = false;

  /* ---- the drawing as it travels: all floors side by side; which one is open stays with each device ---- */
  function toWire() {
    const g = { ...D };
    for (const k of [...FLOORKEYS, "floors", "scope", "info"]) delete g[k];
    const info = { ...D.info }; delete info.floor;
    return JSON.parse(JSON.stringify({ g, info, floors: Object.fromEntries([floorData(), ...D.floors].map(f => [f.fid, canon(f)])) }));
  }
  function canon(f) {
    const out = { ...f, versions: { ...f.other, [f.stage || "before"]: { items: f.items, marks: f.marks } } };
    delete out.items; delete out.marks; delete out.other; delete out.stage;
    return out;
  }
  function uncanon(f, stage) {
    if (!f.versions) return { stage: "before", other: {}, ...f };   /* shared from 0.12 */
    const versions = { ...f.versions }, name = versions[stage] ? stage : "before", open = versions[name];
    delete versions[name];
    const out = { ...f, ...open, stage: name, other: versions };
    delete out.versions;
    return out;
  }
  function fromWire(w) {
    const all = JSON.parse(JSON.stringify(w)), mine = Object.fromEntries([floorData(), ...D.floors].map(f => [f.fid, f.stage]));
    for (const [fid, f] of Object.entries(all.floors)) all.floors[fid] = uncanon(f, mine[fid] || "before");
    const open = all.floors[D.fid] || Object.values(all.floors)[0];
    const next = { ...all.g, scope: D.scope, info: { ...all.info, floor: open.floor }, floors: Object.values(all.floors).filter(f => f.fid !== open.fid) };
    for (const k of FLOORKEYS) next[k] = open[k];
    return normalize(next);
  }

  /* ---- keys and encryption ---- */
  async function keys(code) {
    const raw = await crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveBits"]);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode("vastu-draw-sync-1"), iterations: 250000 }, raw, 384));
    return { room: [...bits.slice(0, 16)].map(b => b.toString(16).padStart(2, "0")).join(""), key: await crypto.subtle.importKey("raw", bits.slice(16), "AES-GCM", false, ["encrypt", "decrypt"]) };
  }
  async function seal(value) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, on.key, new TextEncoder().encode(JSON.stringify(value))));
    const out = new Uint8Array(12 + body.length); out.set(iv); out.set(body, 12);
    return out;
  }
  async function open(buffer) {
    const b = new Uint8Array(buffer);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, on.key, b.slice(12))));
  }
  async function call(path, options = {}) {
    const url = `${HOME}/r/${on.room}${path}${path.includes("?") ? "&" : "?"}c=${me}`;
    /* VDR-02: relay 2.1.0 admits a new room only with the owner's sync ticket, sent as x-ticket on the first save */
    const headers = on.ticket ? { "x-ticket": on.ticket } : {};
    const res = await fetch(url, { cache: "no-store", headers, ...options });
    if (!res.ok && res.status !== 409 && res.status !== 404) throw new Error("relay " + res.status);
    return res;
  }
  const remember = () => { try { localStorage.setItem(STORE, JSON.stringify({ code: on.code, rev: on.rev, base: on.base, known: on.known, ticket: on.ticket })); } catch { localStorage.setItem(STORE, JSON.stringify({ code: on.code, rev: -1, base: null, known: on.known, ticket: on.ticket })); } };

  const busy = () => held || press || drag || pinch || photoBusy;
  async function waitForHands() { while (busy()) await new Promise(r => setTimeout(r, 150)); }
  /* returns true only when the merged drawing was saved. A refused apply changes nothing and says nothing was applied (round 28). */
  function apply(wire) {
    if (readOnly || photoBusy) return false; /* this window must not replace its drawing now (dormant: sync is off) */
    const chosen = sel;
    applying = true;
    try {
    const ok = transactNow("The synced drawing", () => {
      D = fromWire(wire); forgetDrag(); past = []; future = [];
      sel = chosen && (chosen.t === "item" ? D.items.some(x => x.id === chosen.id) : chosen.t === "op" ? D.openings.some(x => x.id === chosen.id) : true) ? chosen : null;
      ask = null;
    }); /* round 27: a refused save puts the drawing back and says so */
    draw();
    return ok;
    } finally { applying = false; }   /* round 29: the flag is always put back, even if the apply throws */
  }

  /* may the photo lists be compared and changed? (exported so a test can check it) */
  const photosSafe = () => photosTrusted && !photosBlocked;
  /* round 29: round() reports how it ended: "done" (in step) or "held" (not in step: a refused apply, photos not safe, or a conflict to retry). Only "done" shows Synced. */
  async function round() {
    const s = on, first = await call("");
    /* VDR-02: the relay answers 404 for a room it does not hold yet (or has erased): that means "nothing there", not an error */
    const head = first.status === 404 ? { rev: 0, photos: [] } : await first.json();
    if (head.rev === 0 && s.joining) { stop(); toast("No drawing found for this code. Check the code."); return "done"; }
    if (head.rev !== s.rev && head.rev === 0) {
      /* nothing is stored there, so there is nothing to fetch: everything on this device is sent again */
      s.rev = 0; s.base = null; s.known = [];
    } else if (head.rev !== s.rev) {
      const res = await call("/drawing");
      if (res.ok) {
        const theirs = await open(await res.arrayBuffer());
        await waitForHands();
        if (on !== s) return;
        const mine = toWire(), merged = s.joining || !s.base ? theirs : Merge.merge(s.base, mine, theirs);
        /* round 28: the base moves on only after the merged drawing is saved. If it is refused, nothing is advanced and nothing is sent. */
        if (!Merge.same(merged, mine) && !apply(merged)) return "held";   /* refused: the base stays as it was, nothing is sent, and the retry comes later */
        s.base = theirs; s.rev = head.rev;
        /* 1.1.1: the "Connected" message waits for a round that ends "done" (see run); a round that is held must not say it */
        if (s.joining) { s.joining = false; s.joined = true; go(stepNo); }
      } else throw new Error("the drawing could not be fetched");   /* round 29: the base is kept (not cleared), so local edits are never replaced by a blank merge: the retry comes later */
    }
    if (!photosSafe() || readOnly || pendingForeign || photoBusy) return "held"; /* photos may be out of step: do not send the drawing now */
    const mine = toWire();
    if (!s.base || !Merge.same(mine, s.base)) {
      const res = await call(`/drawing?base=${s.rev}`, { method: "PUT", body: await seal(mine) });
      if (res.status === 409) { again = true; return "done"; }
      s.base = mine; s.rev = (await res.json()).rev;
    }
    /* photos: one the other side had before and no longer has was deleted; a new one is copied across */
    await loadPhotos();
    if (!photosSafe() || readOnly || pendingForeign || photoBusy) return "held"; /* photos could not be read, or may be out of step: never treat the list in memory as the truth, so nothing is deleted on the other side */
    const there = new Set(head.photos), here = new Set(photos.map(p => p.id)), known = new Set(s.known);
    let changed = false;
    for (const id of there) if (!here.has(id)) {
      if (known.has(id)) {
        /* VDR-02: the relay deletes only against the latest revision, and a delete moves the revision on */
        const gone = await call(`/p-${id}?base=${s.rev}`, { method: "DELETE" });
        if (gone.status === 409) { again = true; return "done"; }   /* the other device saved first: go round again */
        if (gone.ok) s.rev = (await gone.json()).rev;
        there.delete(id); continue;
      }
      const res = await call(`/p-${id}`);
      if (!res.ok) continue;
      const photo = await open(await res.arrayBuffer());
      if (on !== s) return; /* sync was stopped while this was being fetched: put nothing in */
      await photoStore.apply([{ op: "put", row: photo }]); here.add(id); changed = true;
    }
    for (const p of photos) if (!there.has(p.id)) {
      if (known.has(p.id) && there.size > 0) { /* never delete local photos because the relay list is empty */ await photoStore.apply([{ op: "delete", id: p.id }]); here.delete(p.id); changed = true; continue; }
      await call(`/p-${p.id}`, { method: "PUT", body: await seal(p) }); there.add(p.id);
    }
    if (on !== s) return;
    s.known = [...here].filter(id => there.has(id));
    if (changed) { await loadPhotos(); draw(); }
    remember();
    return "done";
  }
  async function run() {
    if (!on) return;
    if (running) { again = true; return; }
    running = true;
    try {
      let status;
      do { again = false; show("sending"); status = await round(); } while (again && on && status === "done");
      if (on) show(status === "done" ? "on" : "waiting");   /* round 29: a refused or held round is never shown as Synced */
      if (on && status === "done" && on.joined) { on.joined = false; toast("Connected. This is the same drawing now."); }   /* 1.1.1: said only once the round is really done */
      if (on && status !== "done") { clearTimeout(timer); timer = setTimeout(run, 4000); }
    } catch (e) { console.warn("sync", e); show("waiting"); clearTimeout(timer); timer = setTimeout(run, 4000); }
    running = false;
  }
  const changed = () => { if (!on || applying) return; clearTimeout(timer); timer = setTimeout(run, 250); };

  function listen() {
    socket?.close();
    if (!on) return;
    const ws = socket = new WebSocket(`${HOME.replace(/^http/, "ws")}/r/${on.room}/live?c=${me}`);
    ws.onmessage = run;
    ws.onopen = run;
    ws.onclose = () => { if (socket === ws && on) setTimeout(() => { if (socket === ws) listen(); }, 3000); };
  }
  async function connect(code, saved) {
    if (!SYNC_ENABLED) return;
    on = { code, ...(await keys(code)), rev: -1, base: null, known: [], joining: false, ...saved };
    show("sending"); listen(); await run();
  }
  /* ticket: the owner's sync ticket. No screen asks for it yet (sync is off); that box is added when sync is switched on. */
  async function start(ticket) {
    if (!SYNC_ENABLED) return toast("Sync is not available yet. Nothing was changed.");
    const code = [...crypto.getRandomValues(new Uint8Array(12))].map(b => LETTERS[b % LETTERS.length]).join("");
    await connect(code, ticket ? { ticket } : {}); if (on) { remember(); panel(); }
  }
  async function join(text) {
    const code = String(text).toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length !== 12) return toast("The code has 12 letters and numbers");
    /* Sync cannot be switched on yet (the button says so). Nothing after this line runs in this build: joining used to clear the photos
       on this device before it knew the join had worked, and it would contact the relay. 1.1.1: the join steps were removed from this
       file (they are in the git history of 1.1.0) and are written again when sync is built for real. */
    if (!SYNC_ENABLED) return toast("Sync is not available yet. Nothing was changed.");
  }
  function stop() { on = null; socket?.close(); socket = null; clearTimeout(timer); localStorage.removeItem(STORE); show("off"); }

  /* ---- the button and its box ---- */
  const button = document.createElement("button"); button.id = "syncButton";
  const box = document.createElement("div"); box.id = "syncBox"; box.hidden = true;
  const pretty = c => c.match(/.{4}/g).join("-");
  function show(next) {
    state = next;
    button.textContent = { off: "⇄ Sync", on: "● Synced", sending: "⇄ Syncing…", waiting: "○ Offline" }[state];
    button.className = state;
  }
  function panel() {
    box.hidden = false;
    box.innerHTML = `<div>${on ? `<h3>This drawing is shared</h3><p>On your other device open <b>${HOME.replace("https://", "")}</b>, press <b>Sync</b> and type this code:</p>
        <p class="code">${pretty(on.code)}</p><p>Anyone with this code can see and change the drawing. It is erased from the relay 7 days after its last save or delete.</p>
        <button data-sync="stop">Stop sync on this device</button> <button class="primary" data-sync="close">Done</button>`
      : `<h3>Same drawing on phone and laptop</h3><p><button class="primary" data-sync="start">Share this drawing</button></p>
        <p>or type the code shown on your other device:</p><input id="syncCode" maxlength="14" autocomplete="off" autocapitalize="characters" placeholder="XXXX-XXXX-XXXX">
        <p><button data-sync="join">Connect</button> <button data-sync="close">Close</button></p>`}</div>`;
  }
  const close = () => { box.hidden = true; };
  /* 1.0.1: sync is not available yet, because the relay is not reachable from this site. Show a plain notice instead of a pairing panel. */
  button.onclick = () => { box.hidden = false; box.innerHTML = '<div><h3>Sync is not available yet</h3><p>Your drawing stays on this device. Sync between phone and laptop will come in a later release.</p><p><button class="primary" data-sync="close">Done</button></p></div>'; };
  box.onclick = async e => {
    const what = e.target.dataset.sync;
    if (what === "close" || e.target === box) close();
    else if (what === "start") await start();
    else if (what === "join") await join(document.querySelector("#syncCode").value);
    else if (what === "stop") { stop(); close(); }
  };
  button.hidden = !SYNC_ENABLED; /* VD-17: no button for a thing that cannot be used yet */
  document.querySelector("header").append(button);
  document.body.append(box);
  show("off");

  /* every kept change is sent: drawing changes pass through save(), photo changes through loadPhotos() */
  const keep = save; save = function () { const ok = keep(); changed(); return ok; };
  const reload = loadPhotos; loadPhotos = async function () { await reload(); if (!running) changed(); };
  /* "New drawing" must not empty the other device: app.js stops sync once the drawing is replaced, before it is saved */
  addEventListener("online", run);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && on) { if (socket?.readyState !== 1) listen(); run(); } });
  setInterval(run, 15000);
  /* 1.0.1: no automatic reconnect while sync is not available; a saved code is left alone on this device. */

  return { start, join, stop, run, toWire, photosSafe, get code() { return on?.code; }, get state() { return state; } };
})();

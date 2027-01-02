/* Vastu Draw: "My clients", the saved jobs on this phone.
   Project VDRW. Plan item VD-02 (new work). Change CHG-VDRW-20261231-VD02. Date 2026-12-31.
   Why: the app held one job at a time, so "Start again" lost the last client unless a file had been saved.
   How: each job is kept in this phone's own browser store exactly as a downloaded drawing file would be (drawing and photos),
   and is opened again through the same checked "open a file" path. Nothing is sent anywhere. */
(function () {
  const DB = "vastudraw-clients";
  const openDb = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { r.result.createObjectStore("jobs", { keyPath: "id" }); r.result.createObjectStore("upload"); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  /* one small transaction; used here and by nav.js for the file being read */
  async function run(store, mode, fn) {
    const d = await openDb();
    try {
      return await new Promise((ok, no) => { const t = d.transaction(store, mode); let out; const r = fn(t.objectStore(store)); if (r) r.onsuccess = () => { out = r.result; }; t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error); });
    } finally { d.close(); }
  }
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const hasWork = () => !D.sample && !!(P().walls.length || D.flow?.corners?.length || D.items.length || D.floors.length || D.photo || ["client", "house", "expert", "notes"].some(k => String(D.info[k] || "").trim()));
  const nameOf = () => String(D.info.client || D.info.house || "").trim() || "Client of " + new Date().toLocaleDateString();

  /* The open job as the text of a drawing file. It is taken at once (not after a wait), so it is what was on the screen. */
  function take() {
    if (!hasWork() || photosBlocked || !photosTrusted) return null;
    const id = D.info.jobId || newId(), saved = Date.now(); /* stays with this client until a new drawing is started; taking it changes nothing on screen */
    return { id, name: nameOf(), saved, base: D.info.jobSaved || 0, file: JSON.stringify({ drawing: { ...D, info: { ...D.info, jobId: id, jobSaved: saved } }, photos }) };
  }
  const list = async () => (await run("jobs", "readonly", s => s.getAll()) || []).sort((a, b) => b.saved - a.saved);
  const put = job => run("jobs", "readwrite", s => { s.put(job); });
  const remove = id => run("jobs", "readwrite", s => { s.delete(id); });
  /* Puts one job into the list. An older drawing file of the same client (opened from outside and then saved) is kept beside
     the newer saved job, never over it. */
  async function store(job) {
    const { base: from, ...entry } = job;
    try {
      const there = await run("jobs", "readonly", s => s.get(entry.id));
      if (there && there.saved > from) {
        const data = JSON.parse(entry.file); entry.id = newId(); data.drawing.info.jobId = entry.id; entry.file = JSON.stringify(data);
      }
      await put(entry); jobCount += 1; return entry;
    } catch { return null; }
  }
  async function keep() {
    const job = take(); if (!job) return false;
    const kept = await store(job);
    if (!kept) { toast("This phone could not keep the job in My clients. Please download your drawing."); return false; }
    if (!readOnly) transactNow("This change", () => { D.info.jobId = kept.id; D.info.jobSaved = kept.saved; });
    return true;
  }

  const box = document.createElement("div"); box.id = "clientsBox"; box.hidden = true; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "My clients"); document.body.appendChild(box);
  async function show(note) {
    let jobs = [];
    try { jobs = await list(); } catch { note = "The saved jobs could not be read on this phone."; }
    box.innerHTML = `<h2>My clients</h2><p>Kept on this phone only. Clearing the browser's data removes them, so download a drawing you must not lose.</p>
      ${note ? `<p role="status"><b>${esc(note)}</b></p>` : ""}
      <p><button class="primary" data-job="save">Save the job on screen</button> <button data-job="close">Close</button></p>
      ${jobs.length ? jobs.map(j => `<div class="job" data-id="${esc(j.id)}"><b>${esc(j.name)}</b> <small>${esc(new Date(j.saved).toLocaleString())}</small><p><button data-job="open">Open</button> <button data-job="copy">Copy</button> <button data-job="delete">Delete</button></p></div>`).join("") : "<p>No job is saved yet.</p>"}`;
    box.hidden = false;
  }

  box.addEventListener("click", async e => {
    const t = e.target.closest("[data-job]"); if (!t) return;
    e.stopPropagation();
    const what = t.dataset.job, id = t.closest("[data-id]")?.dataset.id;
    if (what === "close") { box.hidden = true; return; }
    if (what === "save") { const had = hasWork(); const ok = await keep(); return show(ok ? "Saved." : had ? "This job could not be saved. Please download your drawing." : "There is nothing to save yet."); }
    const job = (await list()).find(j => j.id === id); if (!job) return show();
    if (what === "delete") { if (!confirm(`Delete "${job.name}" from My clients? This cannot be undone.`)) return; await remove(id); if (D.info.jobId === id && !readOnly) transactNow("This change", () => { delete D.info.jobId; }); return show("Deleted."); }
    if (what === "copy") {
      const data = JSON.parse(job.file), copy = newId(), now = Date.now(); data.drawing.info = { ...data.drawing.info, jobId: copy, jobSaved: now };
      await put({ id: copy, name: job.name + " (copy)", saved: now, file: JSON.stringify(data) }); jobCount += 1; return show("Copied.");
    }
    await keep(); /* the job on screen is kept before another one replaces it */
    box.hidden = true;
    try { await openFile({ text: async () => job.file }); } catch (err) { toast(err.userMessage || "This saved job could not be opened."); }
  });

  /* The button sits under the choices on the first step and on the Report step, and only when there is a job to keep or to open,
     so it takes no room from the drawing or the top bar. */
  let jobCount = 0;
  const base = chrome_;
  chrome_ = function (r, c) {
    base(r, c);
    const side = document.querySelector("#side");
    if (!(stepNo === 0 || stepNo === 9) || editing || !(jobCount || hasWork()) || side.querySelector("#clientsBtn")) return;
    const p = document.createElement("p"), button = document.createElement("button");
    button.id = "clientsBtn"; button.type = "button"; button.textContent = "My clients"; button.onclick = () => show();
    p.appendChild(button); side.appendChild(p);
  };
  list().then(all => { jobCount = all.length; if (jobCount) draw(); }).catch(() => {});

  window.Clients = { run, list, keep, show, hasWork, take, store };
})();

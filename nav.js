/* Vastu Draw: Back and reload keep your place.
   Project VDRW. Plan item VD-04 (new work). Change CHG-VDRW-20261231-VD04. Date 2026-12-31.
   Why: the phone's Back button left the app, and a reload went back to step 1 and dropped the file being read.
   How: each step is added to the browser's history, so Back goes one step (or closes the open sheet); the step is remembered
   for a reload; the file chosen for "Read a plan" is kept on this phone until the reader is closed. Loaded after guide.js. */
(function () {
  const STEP = "vastudraw.step", BOXES = ["sheet", "reader", "compare", "syncBox", "aboutBox", "clientsBox"];
  const openBox = () => BOXES.map(id => document.getElementById(id)).find(b => b && !b.hidden);
  const at = () => (history.state && typeof history.state.vd === "number" ? history.state.vd : null);
  const keepStep = () => { try { sessionStorage.setItem(STEP, String(stepNo)); } catch {} };
  let goingBack = false;

  const baseGo = go;
  go = n => { baseGo(n); keepStep(); if (!goingBack && at() !== stepNo) history.pushState({ vd: stepNo }, ""); };
  if (at() === null) history.replaceState({ vd: stepNo }, "");

  /* a sheet that opens gets its own history entry, so Back closes the sheet and stays in the app */
  new MutationObserver(records => {
    if (records.some(r => BOXES.includes(r.target.id) && !r.target.hidden) && !(history.state && history.state.box)) history.pushState({ vd: stepNo, box: 1 }, "");
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["hidden"] });

  addEventListener("popstate", () => {
    const box = openBox();
    if (box) {
      const step = box.id === "reader" && box.querySelector('[data-r^="back"]');
      if (step) { step.click(); history.pushState({ vd: stepNo, box: 1 }, ""); return; } /* inside the reader: one reader screen back */
      const close = box.querySelector('[data-r="cancel"],[data-close],[data-job="close"]');
      if (close) close.click(); else box.hidden = true;
      return;
    }
    const n = at();
    if (n === null) return;
    /* tracing a floor has several screens inside step 1: Back goes one of them, as its own Back button does */
    if (tracing() && D.flow.at !== "corners") { Flow.back(); history.pushState({ vd: stepNo }, ""); return; }
    if (n === stepNo) { history.back(); return; } /* an entry left behind by a sheet already closed */
    goingBack = true; try { baseGo(n); keepStep(); } finally { goingBack = false; }
  });

  /* ---- the file being read ---- */
  const upload = (mode, fn) => Clients.run("upload", mode, fn).catch(() => undefined);
  /* noted at once, so a reload straight after Cancel does not bring the file back while the store is still deleting it */
  const OPEN = "vastudraw.reading";
  const note = on => { try { on ? sessionStorage.setItem(OPEN, "1") : sessionStorage.removeItem(OPEN); } catch {} };
  const wanted = () => { try { return sessionStorage.getItem(OPEN) === "1"; } catch { return false; } };
  const keepFile = (file, tries) => note(true) || upload("readwrite", s => { s.put({ file, tries: tries || 0 }, "file"); });
  const forget = () => note(false) || upload("readwrite", s => { s.delete("file"); });
  const baseOpen = PlanReader.open;
  PlanReader.open = file => { if (file) keepFile(file); baseOpen(file); };
  const reader = document.getElementById("reader");
  if (reader) {
    reader.addEventListener("change", e => { const t = e.target; if (t.type === "file" && t.files && t.files[0]) keepFile(t.files[0]); }, true);
    new MutationObserver(() => { if (reader.hidden) forget(); }).observe(reader, { attributes: true, attributeFilter: ["hidden"] });
  }

  addEventListener("load", async () => {
    if (navType !== "reload") { forget(); return; }
    const reading = wanted();
    let saved = 0; try { saved = +sessionStorage.getItem(STEP) || 0; } catch {}
    if (saved > 0 && Clients.hasWork()) { goingBack = true; try { baseGo(saved); } finally { goingBack = false; } history.replaceState({ vd: stepNo }, ""); }
    const kept = await upload("readonly", s => s.get("file"));
    if (!kept) return;
    if (!reading) { forget(); return; }
    if (kept.tries >= 2) { forget(); return; } /* a file that keeps failing is not opened for ever */
    await keepFile(kept.file, kept.tries + 1);
    baseOpen(kept.file);
    toast("Your file is open again. The reader starts from its first screen.");
  });
})();

/* Vastu Draw: "About this plan" (client name, property, date, astrologer) for the report header.
   Project VDRW. Version 1.1.0. Change CHG-VDRW-20261214-001. Date 14 Dec 2026.
   Purpose: there was no place to type the client's name after "Draw it yourself" (it jumped straight to step 2).
   This form is one function, used in the Details step and in the sheet that opens from the "About" button, after
   "Draw it yourself", and from the Report step. The details are saved inside the drawing (D.info) on this device only.
   The fields reuse the ones that already exist: client, house (house or flat number), type (property type), expert
   (astrologer). Only the date is new (D.info.date). Loaded after compare.js. */

/* ---- the date: editable, today when nothing was typed ---- */
const todayISO = () => { const d = new Date(), z = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
/* a real calendar day written as YYYY-MM-DD (so 2026-02-31 is refused) */
function validISO(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); if (!m) return false;
  const y = +m[1], mo = +m[2], da = +m[3], t = new Date(y, mo - 1, da);
  return t.getFullYear() === y && t.getMonth() === mo - 1 && t.getDate() === da;
}
/* old drawings have no date: they show today, as the report always did */
const aboutDateValue = () => validISO(D.info.date) ? D.info.date : todayISO();
const aboutDateText = () => { const [y, m, d] = aboutDateValue().split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("en-IN"); };
const aboutDate = (pre = "p-") => `<label for="${pre}date">Date</label><input id="${pre}date" data-info="date" type="date" value="${esc(aboutDateValue())}">`;

/* ---- the form (typing is saved at once by the "input" handler in app.js, which writes D.info) ---- */
const aboutForm = () => field("client", "Client name", "ab-") + field("house", "House / flat number", "ab-") +
  `<label for="ab-type">Property type</label><select id="ab-type" data-info="type">${opt(["House", "Flat", "Plot", "Factory", "Office", "Shop"], D.info.type)}</select>` +
  aboutDate("ab-") + field("expert", "Astrologer / Vastu expert", "ab-");

const aboutBox = document.querySelector("#aboutBox");
let aboutOpenerId = "", aboutOpener = null; /* where the focus goes back to when the sheet closes */
function openAbout(first) {
  if (!aboutBox) return;
  aboutOpener = document.activeElement; aboutOpenerId = aboutOpener?.id || "";
  aboutBox.innerHTML = `<div role="dialog" aria-modal="true" aria-label="About this plan"><h3>About this plan</h3>
    <p>${first ? "Before you draw: " : ""}these details go at the top of the report. They stay on this device and are not sent anywhere.</p>
    ${aboutForm()}<div class="row"><button class="primary" data-about="save">Save</button><button data-about="skip">Close</button></div></div>`;
  aboutBox.hidden = false;
  if (photoBusy) lockFields(true); /* the photos are being changed: the boxes are off until that is done */
  aboutBox.querySelector("input")?.focus();
}
/* round 29: every box in the About sheet is compared with the drawing (date and property type included). The result is explicit:
   "refused" when a typed value was taken back, "saverefused" when the save itself was refused, "unchanged" when the drawing already holds exactly what is shown, "saved" when a save really happened.
   Only "saved" and "unchanged" may say the details are kept; a refusal is said once, by the save itself. */
function aboutResult(){
  const shown = [...aboutBox.querySelectorAll('[data-info]')].every(x => (x.value || "") === (x.dataset.info === "date" ? aboutDateValue() : String(D.info[x.dataset.info] ?? "")));
  if (!shown) return "refused";
  let disk = null; try { disk = localStorage.getItem(KEY); } catch {}
  if (disk !== null && disk === JSON.stringify(D)) return "unchanged";
  return transactNow("These details", () => {}) ? "saved" : "saverefused";   /* transactNow has already said why it was refused */
}
function aboutSave(){
  const r = aboutResult();
  if (r === "refused") toast("Some details were not kept, because the drawing could not be saved. Type them again.");
  else if (r === "saverefused") { /* the save has said so already */ }
  else if (r === "unchanged") toast("These details are already kept.");
  else toast("Details saved");   /* the date is stored only if one was typed; otherwise the report shows the day it is opened */
  return r;
}
function closeAbout(save_) {
  if (save_ && readOnly) { toast(RO_MSG); return; }
  if (save_ && photoBusy) { toast("One moment: the photos are being changed. Press Save again in a moment."); return; } /* nothing is claimed as saved while the lock is held */
  if (save_) aboutSave();
  aboutBox.hidden = true; draw();
  /* back to the button that opened it; if the panel was rebuilt, find it again, else the always-there About button */
  const back = (aboutOpener && aboutOpener.isConnected && aboutOpener) || (aboutOpenerId && document.getElementById(aboutOpenerId)) || document.querySelector("#side [data-about=open]") || document.querySelector("#aboutBtn");
  back?.focus();
  /* a redraw queued by the click that opened the sheet can rebuild the panel a moment later: if focus fell to the page, put it back */
  setTimeout(() => { if (aboutBox.hidden && (!document.activeElement || document.activeElement === document.body)) (document.querySelector("#side [data-about=open]") || document.querySelector("#aboutBtn"))?.focus(); }, 80);
  aboutOpener = null; aboutOpenerId = "";
}
/* on the Report step: remind when the header would be empty */
function aboutBanner() {
  const missing = [!String(D.info.client || "").trim() && "client name", !String(D.info.expert || "").trim() && "astrologer name"].filter(Boolean);
  return missing.length ? `<p class="warn">The report header has no ${missing.join(" and no ")}. <button data-about="open">About this plan</button></p>` : "";
}

document.addEventListener("click", e => {
  const t = e.target.closest("button,[data-about]"); if (!t || t.dataset.about === undefined) return;
  const a = t.dataset.about;
  if (a === "open") openAbout(false); else if (a === "save") closeAbout(true); else if (a === "skip") closeAbout(false);
});
/* Escape closes the sheet like Skip (what was typed is already kept, because typing saves at once) */
addEventListener("keydown", e => { if (e.key === "Escape" && aboutBox && !aboutBox.hidden) closeAbout(false); });
/* keyboard focus stays inside the open sheet (Tab and Shift+Tab go round it) */
addEventListener("keydown", e => {
  if (e.key !== "Tab" || !aboutBox || aboutBox.hidden) return;
  const f = [...aboutBox.querySelectorAll("input,select,button")].filter(x => !x.disabled);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (!aboutBox.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});

/* What the phone screen and the laptop screen share: which screen to use, one room at a time,
   an object list that can be searched, and labels that never sit on top of each other.
   phone.js and laptop.js hold what differs. Loaded after app.js. */
const Screen = { mode: "", room: null, find: "", build: {}, after: {} };

const isPhone = () => matchMedia("(max-width:760px), (pointer:coarse) and (max-height:600px)").matches;
/* steps where choosing one room helps */
const ROOM_STEPS = [2, 3, 8];
function focusRoom(i) {
  const r = rooms(), f = i === null ? null : r[i];
  Screen.room = f ? i : null;
  if (stepNo === 8 && f) openRoom = i;
  sel = null;
  if (!f) { fit(); return; }
  const xs = f.pts.map(p => p.x), ys = f.pts.map(p => p.y), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
  const asp = svg.clientWidth / svg.clientHeight, w = Math.max(b - a, (d - c) * asp, 60) * 1.15;
  view = { x: (a + b) / 2 - w / 2, y: (c + d) / 2 - w / asp / 2, w };
  draw();
}

/* step 4: the objects of the chosen room, or all of them */
function objectRows() {
  const r = rooms(), f = Screen.room === null ? null : r[Screen.room], q = Screen.find.trim().toLowerCase(), c = centre(r);
  const list = D.items.filter(it => (!f || roomAt(it, r) === f) && (!q || `o${it.no} ${it.name}`.toLowerCase().includes(q)));
  if (!list.length) return "<p>No objects here.</p>";
  return `<table><tr><th>No.</th><th>Object</th><th>${c && ready() ? "Zone" : ""}</th></tr>${list.map(it =>
    `<tr data-obj="${+it.id}" tabindex="0"><td>O${+it.no}</td><td>${esc(it.name)}</td><td>${c && ready() ? dirAt(c, it) : ""}</td></tr>`).join("")}</table>`;
}
function objectList() {
  if (Screen.mode === "phone" && Screen.room === null && D.items.length > 12)
    return `<p><b>${D.items.length} objects.</b> Choose a room above to see and edit its objects.</p>`;
  return `<input id="find" placeholder="Search: bed, O12" value="${esc(Screen.find)}" aria-label="Search objects"><div id="objects">${objectRows()}</div>`;
}
function pickObject(id) {
  const it = D.items.find(x => x.id === id);
  if (!it) return;
  sel = { t: "item", id };
  const h = view.w * svg.clientHeight / svg.clientWidth;
  if (it.x < view.x || it.x > view.x + view.w || it.y < view.y || it.y > view.y + h) { view.x = it.x - view.w / 2; view.y = it.y - h / 2; }
  draw();
  document.querySelector("#side").scrollTop = 0;
}
document.addEventListener("click", e => { const row = e.target.closest("[data-obj]"); if (row) pickObject(+row.dataset.obj); });
document.addEventListener("input", e => { if (e.target.id === "find") { Screen.find = e.target.value; document.querySelector("#objects").innerHTML = objectRows(); } });

/* hide a label that would cover a more important one; zooming in brings it back */
/* VDRW 1.3.1: on the chakra the plan is turned, so its words are turned back upright and moved apart. None is hidden.
   Worked out in drawing units, so it is the same on every screen size. */
function uprightLabels() {
  const g = svg.querySelector('[data-layer="plan"]');
  const m = g && /rotate\(([-\d.]+) ([-\d.]+) ([-\d.]+)\)/.exec(g.getAttribute("transform"));
  if (!m) return;
  const [, deg, cx, cy] = m.map(Number), cos = Math.cos(deg * Math.PI / 180), sin = Math.sin(deg * Math.PI / 180);
  g.querySelectorAll("text").forEach(e => e.setAttribute("transform", `rotate(${-deg} ${e.getAttribute("x")} ${e.getAttribute("y")})`));
  const rank = t => /^R\d+/.test(t) ? 0 : /main$/.test(t) ? 1 : /^D\d|^WN\d/.test(t) ? 2 : 3, taken = [];
  [...g.querySelectorAll(":scope > text")].sort((p, q) => rank(p.textContent) - rank(q.textContent)).forEach(e => {
    const x = +e.getAttribute("x") - cx, y = +e.getAttribute("y") - cy, size = +e.getAttribute("font-size"), w = e.textContent.length * size * .62;
    const mx = cx + x * cos - y * sin, my = cy + x * sin + y * cos;
    const boxAt = dy => [mx - w / 2, my + dy - size * .6, mx + w / 2, my + dy + size * .6];
    const free = b => !taken.some(t => b[0] < t[2] && t[0] < b[2] && b[1] < t[3] && t[1] < b[3]);
    const dy = [0, -1.3, 1.3, -2.6, 2.6, -3.9, 3.9, -5.2, 5.2].map(n => n * size).find(d => free(boxAt(d))) || 0;
    if (dy) e.setAttribute("y", +e.getAttribute("y") + dy);
    /* the turn stays about the first place, so the move is straight up or down on the screen */
    taken.push(boxAt(dy));
  });
}
function tidyLabels() {
  if (stepNo === 7) return;
  if (stepNo === 5 && !editing) uprightLabels();
  /* on the chakra the drawing is turned and small: many object numbers only hide the directions */
  if (stepNo === 5) { if (D.items.length > 30) svg.querySelectorAll("text").forEach(e => { if (/^(O|WN|D|W)\d+$/.test(e.textContent)) e.setAttribute("display", "none"); }); return; }
  const k = 1 / scale(), chosen = sel?.t === "item" && D.items.find(x => x.id === sel.id);
  const rank = t => (chosen && t === "O" + chosen.no) ? 0 : /^D\d+ main$/.test(t) || t === "Centre" ? 1 : /^R\d+/.test(t) ? 2 : /^D\d|^WN\d/.test(t) ? 3 : /^W\d|^C\d/.test(t) ? 4 : 5;
  const labels = [...svg.querySelectorAll("text")].filter(e => !/^-?\d+$/.test(e.textContent)).map(e => ({ e, rank: rank(e.textContent) })).sort((a, b) => a.rank - b.rank);
  const taken = [];
  for (const { e, rank: n } of labels) {
    const size = +e.getAttribute("font-size"), w = e.textContent.length * size * .62, x = +e.getAttribute("x") - w / 2, y = +e.getAttribute("y") - size * .6;
    const boxAt = dy => [x - k, y + dy, x + w + k, y + dy + size * 1.2];
    const free = b => !taken.some(t => b[0] < t[2] && t[0] < b[2] && b[1] < t[3] && t[1] < b[3]);
    /* VDRW 1.3.1: a room name that would cover "Centre" or the main door is moved down or up a little, not hidden */
    const dy = (n === 2 ? [0, -1.4, 1.4, -2.8, 2.8] : [0]).map(m => m * size).find(d => !n || free(boxAt(d)));
    if (dy === undefined) e.setAttribute("display", "none");
    else { if (dy) e.setAttribute("y", +e.getAttribute("y") + dy); taken.push(boxAt(dy)); }
  }
}

const baseChrome = chrome_;
let chromeStep = -1;
chrome_ = function (r, c) {
  if (chromeStep !== stepNo) { chromeStep = stepNo; if (!ROOM_STEPS.includes(stepNo)) Screen.room = null; Screen.find = ""; }
  if (stepNo === 8 && Screen.room !== null) openRoom = Screen.room;
  tidyLabels();
  baseChrome(r, c);
  if (!held) Screen.after[Screen.mode]?.(r);
};
/* one drawing, two screens: switch when the window or phone turns */
function useScreen() {
  /* VDRW 1.2.1 (CHG-VDRW-20261223-001, owner rule V1): the app is for phones only, so laptop.js is not loaded and there is no
     laptop screen to build. Then the phone screen is used at every width (at 1000 px and more the app is hidden by app.css). */
  const mode = isPhone() || !Screen.build.laptop ? "phone" : "laptop";
  if (mode === Screen.mode) return;
  Screen.mode = mode;
  document.body.classList.toggle("phone", mode === "phone");
  document.body.classList.toggle("laptop", mode === "laptop");
  Screen.build[mode]();
  draw(); fit();
}
/* a second window on the same computer follows at once */
addEventListener("storage", e => {
  if (!(e.key === KEY || e.key === KEY + ".by") || !e.newValue || readOnly) return; /* round 24: the mark is listened to as well as the text */
  if (isOwnWrite()) return; /* this page itself, or (right after a reload) the page before it */
  /* ANOTHER window saved the drawing (the browser sends this event only to the other windows). This window does not adopt it and does not write over it:
     it goes read-only with a Reload button (when it is busy with photos it remembers and does so as soon as it is free). */
  if (photoBusy) { pendingForeign = true; return; }
  goReadOnly();
});
/* photos changed in another window (IndexedDB sends no event, so every photo change also bumps this key): read the photos again */
addEventListener("storage", e => {
  if (e.key !== "vastudraw.photosRev" || !e.newValue || e.newValue.startsWith(NONCE + ":")) return;
  loadPhotos().then(() => { try { draw(); } catch { /* nothing */ } });
});

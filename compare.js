/* Before, Suggested, After. Walls and rooms stay; objects and colours (and the photos) belong to a stage.
   The open stage lives in D.items and D.marks, the others in D.other. The app suggests nothing: the
   astrologer makes the changes. Loaded after app.js, before sync.js. */
const STAGES = [["before", "Before"], ["suggested", "Suggested"], ["after", "After"]];
const stageName = k => STAGES.find(s => s[0] === k)[1];
const stageData = k => (k === (D.stage || "before") ? { items: D.items, marks: D.marks } : (D.other || {})[k]);
const hasStage = k => !!stageData(k);
let unlocked = false;
/* Before is the house as found: once there is a Suggested copy, its objects do not move by a slip of the finger */
const locked = () => (D.stage || "before") === "before" && !!(D.other || {}).suggested && !unlocked;

function switchStage(name) {
  if (readOnly) return toast(RO_MSG);
  if (photoBusy) return toast(BUSY_MSG);
  if (dragging()) return toast("Finish the move you are making first.");
  const now = D.stage || "before";
  if (name === now) return;
  const copy = v => JSON.parse(JSON.stringify(v));
  const from = stageData(name) || (name === "after" && stageData("suggested")) || stageData(now);
  const fresh_ = !stageData(name), next = { items: copy(from.items), marks: copy(from.marks) };
  /* round 27: the stage change is one transactNow: if the save is refused, the stage, its objects and the Undo lists go back, and no success is shown */
  const saved = transactNow("This change", () => {
    D.other = { ...D.other, [now]: { items: D.items, marks: D.marks } };
    delete D.other[name];
    forgetDrag(); D.items = next.items; D.marks = next.marks; D.stage = name;
    past = []; future = []; sel = placing = null; unlocked = false;
  });
  draw();
  if (saved && fresh_) toast(`${stageName(name)} starts as a copy. Move objects (step ${stepNum(3)}) and change colours (step ${stepNum(8)}).`);
}
/* run something as if another stage were open */
function withStage(name, work) {
  const keep = D, data = stageData(name), picked = sel;
  D = { ...keep, items: data.items, marks: data.marks, stage: name, other: keep.other }; sel = null;
  try { return work(); } finally { D = keep; sel = picked; }
}
function stageBar() {
  if (D.wallsSuggested || stepNo < 3 || !D.items.length && !Object.keys(D.marks).length && !(D.other || {}).suggested) return "";
  const now = D.stage || "before";
  return `<div class="row stages">${STAGES.map(([k, n]) => `<button data-stage="${k}" class="${k === now ? "sel" : ""}">${hasStage(k) ? "" : "+ "}${n}</button>`).join("")}${hasStage("suggested") ? '<button data-compare>⇄ Compare</button>' : ""}</div>
    ${now === "before" && (D.other || {}).suggested && stepNo === 3 ? `<p class="warn">Before is ${unlocked ? "open to changes" : "protected"}. <button data-unlock>${unlocked ? "Protect" : "Allow changes"}</button></p>` : ""}`;
}

/* ---- what changed from one stage to another ---- */
function changesBetween(a, b) {
  const r = rooms(), c = centre(r), out = [], A = stageData(a), B = stageData(b);
  const zoneOf = q => (c && ready() ? dirAt(c, q) : "");
  const roomOf = q => { const f = roomAt(q, r); return f ? esc(roomName(f, r.indexOf(f))) : "outside"; }; /* VDR-13: a typed room name goes into the change table as text, never as page code */
  const place = it => [roomOf(it), zoneOf(it)].filter(Boolean).join(", ");
  const colourName = (hex, name) => name || Object.keys(COLOURS).find(n => COLOURS[n] === hex) || hex || "not set";
  const swatch = hex => (hex ? `<span class="chip" style="background:${esc(hex)}"></span> ` : "");
  const was = new Map(A.items.map(i => [i.id, i])), now = new Map(B.items.map(i => [i.id, i]));
  for (const it of B.items) {
    const old = was.get(it.id), who = `O${+it.no} ${esc(it.name)}`;
    if (!old) { out.push([who, `added in ${place(it)}`]); continue; }
    if (E.dist(old, it) > D.perFt * .25) out.push([who, `moved: ${place(old)} → ${place(it)} (${ft(E.dist(old, it))})`]);
    if (old.rot !== it.rot || old.face !== it.face) out.push([who, `turned${it.face != null && old.face !== it.face ? `: now faces ${sideName(it.face)}` : ""}`]);
    if (old.l !== it.l || old.w !== it.w || old.h !== it.h) out.push([who, `size ${old.l} x ${old.w} → ${it.l} x ${it.w} ft`]);
    if (old.colour !== it.colour) out.push([who, `colour ${swatch(old.colour)}→ ${swatch(it.colour)}`]);
  }
  for (const it of A.items) if (!now.has(it.id)) out.push([`O${+it.no} ${esc(it.name)}`, `removed from ${place(it)}`]);
  const names = new Map(placeGroups().flatMap(g => g.places.map(p => [p.key, `${g.title} · ${p.name}`])));
  for (const key of new Set([...Object.keys(A.marks), ...Object.keys(B.marks)])) {
    const m = A.marks[key] || {}, n = B.marks[key] || {}, who = esc(names.get(key) || spotName(key.replace(/[LR]$/, "")));
    if ((m.hex || "") !== (n.hex || "")) out.push([who, `colour ${swatch(m.hex)}${esc(colourName(m.hex, m.colour))} → ${swatch(n.hex)}${esc(colourName(n.hex, n.colour))}`]);
    if ((m.note || "") !== (n.note || "")) out.push([who, `comment: ${esc(n.note) || "removed"}`]);
  }
  return out;
}
const changeTable = (a, b) => { const list = changesBetween(a, b); return list.length ? `<table><tr><th>What</th><th>${stageName(a)} → ${stageName(b)}</th></tr>${list.map(x => `<tr><td>${x[0]}</td><td>${x[1]}</td></tr>`).join("")}</table>` : `<p>No change from ${stageName(a)} to ${stageName(b)}.</p>`; };

/* the plan of one stage; "from" adds a dashed mark where a moved object stood and a line to where it is now */
function stagePlan(name, from) {
  const r = rooms(), xs = P().nodes.map(n => n.x), ys = P().nodes.map(n => n.y), m = 2 * D.perFt;
  const box = [Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) - Math.min(...xs) + 2 * m, Math.max(...ys) - Math.min(...ys) + 2 * m], k = box[2] / 500;
  let body = withStage(name, () => planSvg(r, k, { wallNo: true, paint: true }));
  if (from) {
    const now = new Map(stageData(name).items.map(i => [i.id, i]));
    for (const old of stageData(from).items) {
      const it = now.get(old.id);
      if (it && E.dist(old, it) <= D.perFt * .25) continue;
      const w = old.l * D.perFt, h = old.w * D.perFt;
      body += `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" transform="translate(${old.x} ${old.y}) rotate(${+old.rot})" fill="none" stroke="#d11f1f" stroke-width="${2 * k}" stroke-dasharray="${6 * k} ${4 * k}"/>`;
      body += it ? line(old, it, "#d11f1f", 2 * k) + `<circle cx="${it.x}" cy="${it.y}" r="${4 * k}" fill="#d11f1f"/>` : text(old.x, old.y, "removed", 10, "#d11f1f", 700, k);
    }
  }
  return `<svg viewBox="${box.join(" ")}">${body}</svg>`;
}

const cmp = document.createElement("div");
cmp.id = "compare"; cmp.hidden = true; document.body.append(cmp);
let shown = "suggested";
function openCompare() {
  if (!P().walls.length) return toast("Draw the walls first");
  const there = STAGES.map(s => s[0]).filter(hasStage);
  if (!there.includes(shown)) shown = there[there.length - 1];
  const earlier = k => (k === "before" ? null : there[there.indexOf(k) - 1]);
  const figure = k => `<figure><figcaption>${stageName(k)}</figcaption>${stagePlan(k, earlier(k))}</figure>`;
  const pairs = there.slice(1).map((k, i) => `<h4>${stageName(there[i])} → ${stageName(k)}</h4>${changeTable(there[i], k)}`).join("");
  cmp.innerHTML = `<div class="row"><button data-endcompare class="primary">Close</button>${Screen.mode === "phone" ? there.map(k => `<button data-see="${k}" class="${k === shown ? "sel" : ""}">${stageName(k)}</button>`).join("") : ""}</div>
    <div class="plans">${Screen.mode === "phone" ? figure(shown) : there.map(figure).join("")}</div><p>Dashed red: where it stood before.</p>${pairs}`;
  cmp.hidden = false;
}

document.addEventListener("click", e => {
  const t = e.target.closest("button");
  if (!t) return;
  if (t.dataset.stage) switchStage(t.dataset.stage);
  else if ("compare" in t.dataset) openCompare();
  else if ("endcompare" in t.dataset) cmp.hidden = true;
  else if (t.dataset.see) { shown = t.dataset.see; openCompare(); }
  else if ("unlock" in t.dataset) { unlocked = !unlocked; draw(); }
});

/* the report shows the house as found, then the stages side by side with what changed */
const plainReport = report;
report = function () {
  withStage("before", plainReport);
  if (document.querySelector("#sheet").hidden || !hasStage("suggested")) return;
  const there = STAGES.map(s => s[0]).filter(hasStage);
  const html = `<h3 class="page">${there.map(stageName).join(", ")}</h3>${there.map((k, i) => `<figure><figcaption>${stageName(k)}</figcaption>${stagePlan(k, i ? there[i - 1] : null)}</figure>`).join("")}${there.slice(1).map((k, i) => `<h4>${stageName(there[i])} → ${stageName(k)}</h4>${changeTable(there[i], k)}`).join("")}${there.includes("after") ? withStage("after", photoReport).replace("Photos, colours and comments", "After: photos, colours and comments") : ""}`;
  const heads = [...document.querySelectorAll("#sheet h3")], notes = heads.find(h => h.textContent === "Astrologer's notes");
  notes.insertAdjacentHTML("beforebegin", html);
};

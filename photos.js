/* Step 9: room by room. Every wall, door, window and object of a room has one photo, one colour and one comment.
   A wall has two faces, so a wall, door or window is kept with the side the room is on ("w12L", "o5R").
   Uses the globals of app.js. */
const COLOURS = { White: "#ffffff", "Off white": "#f7f3e8", Cream: "#fff1c9", Beige: "#e6d3ae", Yellow: "#f4d21f", Orange: "#ee8a1f", Red: "#cc2b22", Maroon: "#7a1f2b", Pink: "#f2a0b8", Purple: "#7b4fa3", "Light blue": "#a9d4f0", Blue: "#2563b0", "Light green": "#b8dfa5", Green: "#2f7d3a", Brown: "#7a4f2c", Wood: "#a8854f", Grey: "#8d9299", Black: "#1b1b1b", Silver: "#c6cbd1", Gold: "#c9a227" };

/* which side of a wall the point q is on */
function sideOf(w, q) {
  const a = E.node(P(), w.a), b = E.node(P(), w.b);
  return (b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x) > 0 ? "R" : "L";
}
/* every place of one room: [{key, name}] */
function roomPlaces(f, r) {
  const q = pointIn(f, r), walls = P().walls.filter(w => {
    const a = E.node(P(), w.a), b = E.node(P(), w.b);
    return onOutline({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, [f]);
  });
  const list = walls.map(w => ({ key: "w" + w.id + sideOf(w, q), name: wallNo(w.id) + " wall" }));
  for (const type of ["door", "window"]) for (const o of D.openings) {
    const w = o.type === type && walls.find(w => w.id === o.wall);
    if (w) list.push({ key: "o" + o.id + sideOf(w, q), name: label(o) + (type === "door" ? " door" : o.gate ? " gate" : " window") });
  }
  for (const it of D.items) if (roomAt(it, r) === f) list.push({ key: "i" + it.id, name: `O${it.no} ${it.name}` });
  return list;
}
/* all rooms with their places; objects outside every room come last */
function placeGroups() {
  const r = rooms(), groups = r.map((f, i) => ({ title: roomName(f, i), face: f, places: roomPlaces(f, r) }));
  const outside = D.items.filter(it => !roomAt(it, r)).map(it => ({ key: "i" + it.id, name: `O${it.no} ${it.name}` }));
  const used = new Set(groups.flatMap(g => g.places.map(p => p.key)).concat(outside.map(p => p.key)));
  /* photos taken in an earlier version, or on a place since removed from a room */
  const other = stagePhotos().filter(p => !used.has(p.at)).map(p => ({ key: p.at, name: spotName(p.at.replace(/[LR]$/, "")) }));
  const rest = outside.concat(other.filter((p, i) => other.findIndex(x => x.key === p.key) === i));
  if (rest.length) groups.push({ title: "Outside the rooms", face: null, places: rest });
  return groups;
}
/* each stage has its own photos */
const stagePhotos = () => floorPhotos().filter(p => (p.stage || "before") === (D.stage || "before"));
const photoOf = key => stagePhotos().filter(p => p.at === key).pop();
/* a thin line of the chosen colour on the room's side of a wall, door or window */
function paintSvg(k) {
  let s = "";
  for (const [key, m] of Object.entries(D.marks)) {
    const hit = key.match(/^([wo])(\d+)([LR])$/);
    if (!hit || !m.hex) continue;
    const opening = hit[1] === "o" && D.openings.find(o => o.id === +hit[2]), w = P().walls.find(x => x.id === (opening ? opening.wall : +hit[2]));
    if (!w) continue;
    const a = E.node(P(), w.a), b = E.node(P(), w.b), L = E.dist(a, b) || 1, side = hit[3] === "R" ? 1 : -1;
    const n = { x: -(b.y - a.y) / L * side * 6 * k, y: (b.x - a.x) / L * side * 6 * k };
    let from = a, to = b;
    if (opening) {
      const q = E.openingPoint(P(), opening), half = Math.min(opening.width * D.perFt, L) / 2, u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
      from = { x: q.x - u.x * half, y: q.y - u.y * half }; to = { x: q.x + u.x * half, y: q.y + u.y * half };
    }
    const A = { x: from.x + n.x, y: from.y + n.y }, B = { x: to.x + n.x, y: to.y + n.y };
    s += line(A, B, "#555", 6 * k) + line(A, B, esc(m.hex), 4.5 * k);
  }
  return s;
}
const markOf = key => D.marks[key] || {};
let openRoom = 0;

function placeRow(p) {
  const photo = photoOf(p.key), m = markOf(p.key), k = esc(p.key), known = COLOURS[m.colour] ? m.colour : "";
  const file = (text, extra) => `<label class="btn">${text}<input data-addphoto="${k}" type="file" accept="image/*" ${extra} hidden></label>`;
  return `<div class="place"><b>${esc(p.name)}</b>
    ${photo ? `<div class="shot"><img src="${imgSrc(photo.src)}" alt=""><button data-delphoto="${esc(photo.id)}">Remove</button></div>` : ""}
    <div class="row">${file(ICON("camera") + " Take photo", 'capture="environment"')}${file("Upload", "")}</div>
    <div class="row colour"><select data-colour="${k}" aria-label="Colour"><option value="">Colour…</option>${opt(Object.keys(COLOURS), known)}${m.hex && !known ? `<option value="*" selected>From palette</option>` : ""}</select>
      <input data-palette="${k}" type="color" value="${esc(m.hex || "#ffffff")}" title="Pick from palette"></div>
    <input data-comment="${k}" lang="en" maxlength="300" placeholder="Comment" value="${esc(m.note)}"></div>`;
}
function photoPanel() {
  const groups = placeGroups();
  if (!groups.length) return `<p>Close the walls of a room (step 2) to add photos.</p>`;
  if (openRoom >= groups.length) openRoom = 0;
  const g = groups[openRoom], done = g.places.filter(p => photoOf(p.key)).length;
  return `<div class="row">${groups.map((x, i) => `<button data-photoroom="${i}" class="${i === openRoom ? "sel" : ""}">${esc(x.title)}</button>`).join("")}</div>
    <p><b>${esc(g.title)}</b> · ${done} of ${g.places.length} photos</p>${g.places.map(placeRow).join("")}`;
}
/* a tap on the drawing opens that room */
function openRoomAt(q) {
  const r = rooms(), f = roomAt(q, r);
  if (f) openRoom = r.indexOf(f);
}
function setColour(key, name, hex) {
  const m = { ...markOf(key), colour: name, hex };
  if (!hex) { delete m.colour; delete m.hex; }
  change(() => { D.marks = { ...D.marks, [key]: m }; });
}
async function addPhoto(key, file) {
  if (readOnly) return toast(RO_MSG);
  if (photoBusy) return toast(BUSY_MSG);
  const tok = busyOn(); /* taken before the picture is shrunk, so nothing else changes meanwhile */
  const target = { fid: D.fid, stage: D.stage || "before" }; /* the place it was asked for, noted now */
  try {
    const small = await shrink(file, 1200);
    /* the list of old photos at this place is worked out INSIDE the queued step, from the list as it is then (after a re-read if needed):
       the old photo goes and the new one comes in ONE database step, so a failure cannot lose the old one or leave two */
    await photoStore.apply(() => {
      if (D.fid !== target.fid || (D.stage || "before") !== target.stage) throw Object.assign(new Error("moved"), { userMessage: "The floor or stage changed while the picture was being added, so it was not added." });
      return [...stagePhotos().filter(p => p.at === key).map(p => ({ op: "delete", id: p.id })),
        { op: "put", row: { id: Date.now() + "-" + Math.random().toString(36).slice(2, 7), floor: target.fid, stage: target.stage, at: key, src: small.src } }];
    });
    draw();
  } catch (e) { toast(e.userMessage || "This photo could not be added"); }
  finally { busyOff(tok); }
}
/* the report: room by room, only places that have a photo, colour or comment */
function photoReport() {
  const parts = placeGroups().map(g => {
    const rows = g.places.map(p => ({ ...p, photo: photoOf(p.key), m: markOf(p.key) })).filter(p => p.photo || p.m.hex || p.m.note);
    if (!rows.length) return "";
    return `<h4>${esc(g.title)}</h4><table class="marks"><tr><th>Place</th><th>Colour</th><th>Comment</th><th>Photo</th></tr>${rows.map(p =>
      `<tr><td>${esc(p.name)}</td><td>${p.m.hex ? `<span class="chip" style="background:${esc(p.m.hex)}"></span> ${esc(p.m.colour || p.m.hex)}` : ""}</td><td>${esc(p.m.note)}</td><td>${p.photo ? `<img src="${imgSrc(p.photo.src)}" alt="">` : ""}</td></tr>`).join("")}</table>`;
  }).join("");
  return parts ? `<h3 class="page">Photos, colours and comments</h3>${parts}` : "";
}

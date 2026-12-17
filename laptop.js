/* Laptop screen: steps and rooms down the left, drawing in the middle, details on the right, keyboard.
   Project VDRW. Version 1.1.0. Change CHG-VDRW-20261214-001 (14 Dec 2026): with Edit plan on, the keys work on every step and on
   a selected wall or door/window; keys are ignored while the About sheet is open. */
(() => {
  const rail = document.createElement("div");
  rail.id = "rail";
  rail.innerHTML = '<div id="roomList"></div><p class="keys">Arrows move · R rotate<br>Del delete · Ctrl+Z undo<br>Esc cancel</p>';
  const nav = document.querySelector("#steps"), list = rail.querySelector("#roomList");
  list.onclick = e => { const b = e.target.closest("[data-focus]"); if (b) focusRoom(b.dataset.focus === "" ? null : +b.dataset.focus); };

  Screen.build.laptop = () => {
    Screen.leavePhone();
    rail.prepend(nav);
    document.querySelector("main").prepend(rail);
  };
  Screen.after.laptop = r => {
    const html = r.length > 1 ? `<h4>Rooms</h4><button data-focus="" class="${Screen.room === null ? "sel" : ""}">Whole plan</button>${r.map((f, i) =>
      `<button data-focus="${i}" class="${Screen.room === i ? "sel" : ""}">${esc(roomName(f, i))}</button>`).join("")}` : "";
    if (list.innerHTML !== html) list.innerHTML = html;
  };
  /* back to the phone screen: the steps leave the rail first */
  const phoneBuild = Screen.build.phone;
  Screen.build.phone = () => { document.querySelector("header").after(nav); phoneBuild(); };

  addEventListener("keydown", e => {
    if (Screen.mode !== "laptop" || e.target.matches("input,textarea,select") || !document.querySelector("#sheet").hidden || document.querySelector("#reader:not([hidden]),#compare:not([hidden]),#syncBox:not([hidden]),#aboutBox:not([hidden])")) return;
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (key === "z" || key === "y")) { e.preventDefault(); if (key === "y" || e.shiftKey) travel(future, past); else travel(past, future); return; }
    /* VDRW 1.1.0: with Edit plan on, the keys work on every step, and on a selected wall or door/window too */
    const it = (stepNo === 3 || editing) && sel?.t === "item" && D.items.find(x => x.id === sel.id);
    if (editing && (sel?.t === "wall" || sel?.t === "op" || sel?.t === "node") && !e.ctrlKey && !e.metaKey) {
      const dir = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
      if (dir) { e.preventDefault(); editNudge(dir, e.shiftKey); return; }
      if (key === "delete" || key === "backspace") { e.preventDefault(); editDelete(); return; }
    }
    if (!it || e.ctrlKey || e.metaKey) return;
    if (locked() && /^(arrow|r$|delete|backspace)/.test(key)) { e.preventDefault(); toast("Before is protected. Choose Suggested."); return; }
    const move = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (move) { e.preventDefault(); const by = D.perFt * (e.shiftKey ? 1 : .25); change(() => { it.x += move[0] * by; it.y += move[1] * by; }); }
    else if (key === "r") change(() => { it.rot = (it.rot + 45) % 360; });
    else if (key === "delete" || key === "backspace") { e.preventDefault(); change(() => { D.items = D.items.filter(x => x !== it); sel = null; }); }
  });
})();

matchMedia("(max-width:760px), (pointer:coarse) and (max-height:600px)").addEventListener("change", useScreen);
useScreen();

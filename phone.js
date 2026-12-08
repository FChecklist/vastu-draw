/* Phone screen: one step picked from a list, rooms in one row, drawing large,
   and a panel that can be made taller or hidden. */
(() => {
  const el = (tag, id) => { const e = document.createElement(tag); e.id = id; return e; };
  const steps = el("select", "stepPick"), roomBar = el("div", "roomBar"), handle = el("button", "handle");
  steps.setAttribute("aria-label", "Step");
  steps.innerHTML = STEPS.map((s, i) => `<option value="${i}">Step ${i + 1} of 10 · ${s}</option>`).join("");
  steps.onchange = () => { steps.blur(); go(+steps.value); };
  const SIZES = [["", "▲ Bigger panel"], ["tall", "▼ Hide panel"], ["gone", "▲ Show panel"]];
  let size = 0;
  const resize = n => {
    size = n; handle.textContent = SIZES[n][1];
    document.body.classList.remove("tall", "gone");
    if (SIZES[n][0]) document.body.classList.add(SIZES[n][0]);
    draw();
  };
  handle.onclick = () => resize((size + 1) % 3);
  handle.textContent = SIZES[0][1];
  roomBar.onclick = e => { const b = e.target.closest("[data-focus]"); if (b) focusRoom(b.dataset.focus === "" ? null : +b.dataset.focus); };

  Screen.build.phone = () => {
    document.querySelector("#rail")?.remove();
    document.querySelector("header").insertBefore(steps, document.querySelector("header a"));
    const main = document.querySelector("main");
    main.before(roomBar);
    main.insertBefore(handle, document.querySelector("#side"));
  };
  Screen.after.phone = r => {
    steps.value = stepNo;
    const show = ROOM_STEPS.includes(stepNo) && r.length > 1;
    const html = show ? `<button data-focus="" class="${Screen.room === null ? "sel" : ""}">Whole plan</button>${r.map((f, i) =>
      `<button data-focus="${i}" class="${Screen.room === i ? "sel" : ""}">${esc(roomName(f, i))}</button>`).join("")}` : "";
    if (roomBar.innerHTML !== html) {
      const x = roomBar.scrollLeft;
      roomBar.innerHTML = html; roomBar.scrollLeft = x;
      roomBar.querySelector(".sel")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    roomBar.hidden = !show;
  };
  /* choosing a room on step 9 from the panel zooms to it as well */
  document.addEventListener("click", e => { const b = e.target.closest("[data-photoroom]"); if (b && rooms()[+b.dataset.photoroom]) focusRoom(+b.dataset.photoroom); });
  Screen.leavePhone = () => { steps.remove(); roomBar.remove(); handle.remove(); size = 0; handle.textContent = SIZES[0][1]; document.body.classList.remove("tall", "gone"); };
})();

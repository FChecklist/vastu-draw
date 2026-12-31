/* Project VDRW. Version 1.4.0. Change CHG-VDRW-20261226-001. Date 2026-12-26.
   Purpose: the guided screen. All ten steps are always shown, one plain sentence says what to do now, and Next stays
   switched off, with the reason, until the step is complete. It also loads the practice (sample) drawing.
   It reads the drawing to decide these things; it does not change how anything is worked out. Loaded last. */
(() => {
  "use strict";
  const NAMES = ["Upload the drawing", "Confirm the walls", "Rooms and doors", "Place items", "Confirm the centre",
    "Set North", "Check entrances", "Area chart", "Add photos", "Get the report"];
  /* CHG-VDRW-20261231-002: one "Don't do" line for each of the ten steps, under its "Do now" line */
  const DONT = ["don't mix two floors.", "don't draw two rooms as one.", "don't draw two rooms as one.", "nothing here is required.", "don't move the dot unless it is wrong.",
    "don't guess.", "don't miss the main door.", "don't read it before North is confirmed.", "photos are optional.", "don't skip your notes if you have any."];
  const sampleTag = () => D.sample ? ' <span class="sampletag">SAMPLE, not yours</span>' : "";
  const lines = (title, now, dont) => `<h1>${title}${sampleTag()}</h1><p class="do"><b>Do now:</b> ${esc(now)}</p><p class="no"><b>Don't do:</b> ${esc(dont)}</p>`;
  /* steps that must be finished by an action of the user; the others can be passed */
  const MUST = [0, 1, 2, 4, 5];
  let reached = 0;

  const hasDrawing = () => !!(D.plan.walls.length || D.photo || D.floors.length);

  /* why step n is not finished yet ("" when it is) */
  function blocked(n) {
    if (n === 0) return hasDrawing() ? "" : "Next opens after you add a drawing.";
    if (D.wallsSuggested) return n === 1 ? "Next opens after you press “These walls are right”." : "Next opens after you confirm the walls in step 2.";
    if (n === 1) return rooms().length ? "" : "Next opens when your walls close a room.";
    /* a traced upper floor or basement may have no door at all */
    if (n === 2) return doors().length || D.flow && D.info.floor !== "Ground" ? "" : "Next opens after you add a door.";
    if ((n === 4 || n === 5) && !rooms().length) return "Next opens when your walls close a room.";
    if (n === 4) return D.confirmed ? "" : "Next opens after you press “Confirm centre”.";
    if (n === 5) return D.mapped ? "" : "Next opens after you press “Confirm North”.";
    return "";
  }
  const firstUnfinished = () => { let n = 0; while (n < 9 && !blocked(n)) n++; return n; };

  /* one plain sentence for the state the step is in. Kept short, so it fits in two lines and the drawing keeps its size */
  function todo() {
    if (editing) return "Drag a part to move it, or tap it and press Delete.";
    if (D.wallsSuggested && stepNo > 1) return "Go back to step 2 and confirm your walls.";
    if ((stepNo === 4 || stepNo === 5) && !rooms().length) return "First close your walls into a room in step 2.";
    switch (stepNo) {
      case 0: return hasDrawing() ? "Your drawing is added. Press Next." : "Pick one floor, then add its plan.";
      case 1:
        if (D.wallsSuggested) return "Fix wrong walls, then press “These walls are right”.";
        if (rooms().length) return "Your walls are ready. Press Next.";
        return "Press “Draw wall”, then tap each corner in turn.";
      case 2:
        if (tool === "door") return "Tap the wall that has the door. Main door first.";
        if (tool === "window") return "Tap the wall that has the window.";
        if (tool === "length") return "Tap a wall you have measured, then type it.";
        return doors().length ? "Name rooms, add doors and windows, then Next." : "Press “Add door”, then tap your main door wall.";
      case 3: return "Pick an item, tap the plan. You may skip this.";
      case 4: return D.confirmed ? "Centre confirmed. Press Next." : "Check the Centre dot, press “Confirm centre”.";
      case 5: return D.mapped ? "North is confirmed. Press Next." : "Say how you know North, then confirm it.";
      case 6: return "Check each door's direction, then press Next.";
      case 7: return "See the floor share by direction. Press Next.";
      case 8: return "Tap a room to add photos. You may skip this.";
      default: return "Fill in the details, then press “Open report”.";
    }
  }

  const put = (el, html) => { if (el.innerHTML !== html) el.innerHTML = html; };

  function guide() {
    reached = Math.max(hasDrawing() ? reached : 0, stepNo);
    const stop = firstUnfinished();
    let done = true;
    put($("#steps"), NAMES.map((name, i) => {
      done = done && !blocked(i);
      const tick = done && i !== stepNo && (MUST.includes(i) || i < reached), locked = i > Math.max(stop, stepNo);
      return `<button data-go="${i}" class="${i === stepNo ? "sel" : tick ? "done" : locked ? "locked" : ""}"${i === stepNo ? ' aria-current="step"' : ""} aria-label="Step ${stepNum(i)} - ${name}${tick ? ", done" : ""}"><i>${tick ? ICON("tick") : stepNum(i)}</i>${STEPS[i]}</button>`;
    }).join(""));
    const flow = typeof Flow !== "undefined" && Flow.on(), h = flow && Flow.hint();
    document.body.classList.toggle("flow", flow);
    put($("#hint"), flow ? lines(h.title, h.do, h.no) : lines(`Step ${stepNum(stepNo)}: ${NAMES[stepNo]}`, todo(), DONT[stepNo]));
    const reason = flow ? Flow.reason() : stepNo < 9 && !editing ? blocked(stepNo) : "";
    put($("#why"), reason ? `<span>${esc(reason)}</span>` : "");
    $("#next").disabled = stepNo === 9 || !!reason;
    if (flow) $("#undo").disabled = !Flow.canUndo();
    /* one button, always in the same place: on the sample it leads back to the user's own drawing */
    const again = $("#startAgain");
    again.hidden = nothingYet() && !D.sample;
    put(again, sampleOnly() ? "Use my drawing" : "Start again");
    /* the report step has a long form and no drawing to touch, so its panel takes the whole middle of the screen */
    document.body.classList.toggle("full", stepNo === 9 && !editing);
    /* steps 5 to 9 have only "Edit plan" above the drawing: it moves down beside the panel button, giving its row to the panel */
    const lean = stepNo >= 4 && stepNo <= 8 && !editing, tools = $("#tools");
    document.body.classList.toggle("lean", lean);
    if (lean && tools.parentElement !== $("main")) $("main").insertBefore(tools, $("#why"));
    else if (!lean && tools.parentElement === $("main")) $("#hint").after(tools);
    /* 3: on the Walls and Rooms steps every tool is on the screen, none slid off the side */
    document.body.classList.toggle("fit", (stepNo === 1 || stepNo === 2) && !editing && !flow);
    document.body.classList.toggle("again", !again.hidden);
  }

  /* the reason line lives in the row under the drawing, beside the panel button */
  $("main").insertBefore($("#why"), $("#handle"));

  const base = chrome_;
  chrome_ = function (r, c) {
    base(r, c);
    if (!held && !(drag && press && press.moved)) guide();
  };

  /* a later step in the list opens only when the ones before it are finished: the reason is said instead */
  $("#steps").addEventListener("click", e => {
    const b = e.target.closest("[data-go]");
    if (!b) return;
    const n = +b.dataset.go, stop = firstUnfinished();
    if (n <= Math.max(stop, stepNo)) return;
    e.stopPropagation();
    toast(`First finish step ${stepNum(stop)}: ${NAMES[stop]}.`);
  });

  /* ---- the practice drawing: a simple made-up house, 30 ft by 24 ft ---- */
  function sample() {
    const d = fresh(), at = (x, y) => ({ x: x * d.perFt, y: y * d.perFt });
    d.info = { ...D.info }; /* what the user has already typed is not blanked by the sample */
    /* the corners of the made-up house in feet, then the walls as pairs of corner numbers (counted from 1) */
    d.plan.nodes = [[0, 0], [18, 0], [30, 0], [30, 10], [30, 24], [18, 24], [0, 24], [0, 12], [18, 12], [18, 10]]
      .map(([x, y], i) => ({ id: i + 1, ...at(x, y) }));
    d.plan.walls = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 1], [2, 10], [10, 9], [9, 6], [8, 9], [10, 4]]
      .map(([a, b], i) => ({ id: 101 + i, a, b }));
    d.plan.next = 200;
    d.plan.names = [["Living room", 9, 18], ["Bedroom", 9, 6], ["Kitchen", 24, 5], ["Bathroom", 24, 17]]
      .map(([name, x, y]) => ({ ...at(x, y), name }));
    [[9, 24, true], [9, 12], [18, 5], [18, 17]].forEach(([x, y, main]) => {
      const hit = E.nearestWall(d.plan, at(x, y));
      d.openings.push({ id: d.plan.next++, type: "door", no: d.nextNo.d++, wall: hit.wall.id, t: hit.t, width: 3, height: 7, main: !!main });
    });
    d.measured = true;
    d.wallsSuggested = true;
    d.sample = true;
    return d;
  }
  document.addEventListener("click", e => { if (e.target.closest("[data-sample]") && nothingYet()) loadDrawing(sample()); });

  draw();
  fit();
})();

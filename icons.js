/* Project VDRW. Version 1.4.0. Change CHG-VDRW-20261226-001. Date 2026-12-26.
   Purpose: small drawn icons (inline SVG) for the buttons, so no emoji and no extra download are needed.
   Loaded before app.js, which builds buttons with them. */
const ICON = (() => {
  const P = {
    camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
    pdf: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
    image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 8.5h.01",
    sample: "M4 4h16v16H4zM12 4v10M4 12h8M12 14h8",
    pencil: "M5 19l1-4L16 5l3 3L9 18zM14 7l3 3",
    move: "M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3",
    bin: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13",
    hand: "M9 11V5a1.5 1.5 0 0 1 3 0v5-2a1.5 1.5 0 0 1 3 0v3a1.5 1.5 0 0 1 3 0v4c0 4-2 6-5 6s-4-1-7-7c1-2 3 0 3 1z",
    tag: "M4 4h8l8 8-8 8-8-8zM8.5 8.5h.01",
    door: "M6 21V3h11v18M4 21h16M14 12h.01",
    window: "M4 5h16v14H4zM12 5v14M4 12h16",
    ruler: "M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2",
    tick: "M4 12l5 5L20 6"
  };
  return name => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[name]}"/></svg>`;
})();

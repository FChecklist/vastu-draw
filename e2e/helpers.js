// Project VDRW. Version 1.1.0. Change CHG-VDRW-20261214-001. Date 2026-12-14.
// Purpose: small helpers shared by the 1.1.0 browser tests (Edit plan, touch, About, golden master).
// Not a test file (its name does not end in .spec.js).
const fs = require('fs'), path = require('path');
const fixture = name => fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8');

// Open the saved plan e2e/fixtures/golden-plan.draw the same way the app opens a .draw file (openFile).
async function loadGolden(page) {
  await page.goto('/index.html', { waitUntil: 'load' });
  // wait until every script the app needs is defined and the app says it is loaded (no race with openFile)
  await page.waitForFunction(() => document.readyState === 'complete' && typeof normalize === 'function' && typeof openFile === 'function' && typeof pageLoaded === 'function' && pageLoaded());
  await page.evaluate(async txt => { await openFile({ text: async () => txt }); }, fixture('golden-plan.draw'));
}
// Where a point of the plan is on the screen (page coordinates), so the mouse can press on it.
const screenOf = (page, p) => page.evaluate(q => {
  const r = svg.getBoundingClientRect();
  return { x: r.left + (q.x - view.x) * scale(), y: r.top + (q.y - view.y) * scale() };
}, p);
// A finger (or mouse) drag made of real pointer events, because Playwright has no finger drag.
// kind is "touch" or "mouse". Moves in small steps, like a hand does.
function pointerDrag(page, kind, from, to, steps = 8) {
  return page.evaluate(([kind, from, to, steps]) => {
    const fire = (type, x, y) => svg.dispatchEvent(new PointerEvent(type, { pointerId: kind === 'touch' ? 41 : 1, pointerType: kind, isPrimary: true, clientX: x, clientY: y, bubbles: true, buttons: type === 'pointerup' ? 0 : 1 }));
    fire('pointerdown', from.x, from.y);
    for (let i = 1; i <= steps; i++) fire('pointermove', from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps);
    fire('pointerup', to.x, to.y);
  }, [kind, from, to, steps]);
}
module.exports = { loadGolden, screenOf, pointerDrag, fixture };

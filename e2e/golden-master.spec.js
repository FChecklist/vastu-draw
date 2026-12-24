// Project VDRW. Version 1.1.0. Change CHG-VDRW-20261214-001. Date 2026-12-14.
// Purpose: a plan saved by 1.0.8 gives the same centre, zone shares, levels, door/item/room tables and report in 1.1.0.
// The expected values (e2e/fixtures/golden-1.0.8.json) were recorded from the unchanged 1.0.8 app on the made-up plan
// e2e/fixtures/golden-plan.draw. Only the report's header paragraph is left out of the comparison (it now has the astrologer
// line and the date from the About form); everything else in the report text must be identical (the check also covers the centre, the 16 zone shares and levels, and the door, item and room tables).
const { test, expect } = require('@playwright/test');
const { loadGolden, fixture } = require('./helpers');

test('same centre, zone shares, tables and report as 1.0.8 for the same saved plan', async ({ page }) => {
  const golden = JSON.parse(fixture('golden-1.0.8.json'));
  await loadGolden(page);
  const now = await page.evaluate(() => {
    const r = rooms(), c = centre(r), z = zoneShares(r, c), v = floorView();
    report();
    return { c, a: z.a, level: z.level, doors: doorTable(v), items: itemTable(v), rooms: roomTable(r, c), sheet: document.querySelector('#sheet').innerHTML };
  });
  expect(now.c).toEqual(golden.c);
  expect(now.a).toEqual(golden.a);
  expect(now.level).toEqual(golden.level);
  expect(now.doors).toBe(golden.doors); expect(now.items).toBe(golden.items); expect(now.rooms).toBe(golden.rooms);
  /* 1.3.0: the chakra picture is drawn in new layers (and the 12 signs are on by default), so it is left out on both sides; every number and table stays */
  const same = html => html.replace(/<p>Client:[\s\S]*?<\/p>/, '').replace(/<h3>Plan on the chakra<\/h3>[\s\S]*?(?=<p>Top of drawing)/, '');
  expect(same(now.sheet)).toBe(same(golden.sheet));
  /* the chakra picture: the plan is turned by North about the same centre, walls and objects sit where they did, and the centre dot is unchanged */
  const chakraFacts = html => page.evaluate(h => {
    const doc = new DOMParser().parseFromString(h, 'text/html');
    const title = [...doc.querySelectorAll('h3')].find(e => e.textContent === 'Plan on the chakra');
    const pic = title.nextElementSibling, turned = pic.querySelector('g[transform^="rotate("]');
    const dot = [...pic.querySelectorAll('circle[fill="#c8650a"]')].pop();
    return {
      turn: turned.getAttribute('transform'),
      walls: [...turned.querySelectorAll('line[stroke="#1c2b3a"]')].map(l => ['x1', 'y1', 'x2', 'y2'].map(k => l.getAttribute(k)).join()),
      objects: [...turned.querySelectorAll('g[transform^="translate("]')].map(g => g.getAttribute('transform')),
      dot: ['cx', 'cy', 'r'].map(k => dot.getAttribute(k)),
    };
  }, html);
  const before = await chakraFacts(golden.sheet), after = await chakraFacts(now.sheet);
  expect(before.turn).toBe(`rotate(37 ${golden.c.x} ${golden.c.y})`);
  expect(before.walls.length).toBeGreaterThan(0);
  expect(after).toEqual(before);
});

test('the file still opens: format 2 is kept and the old keys are all there', async ({ page }) => {
  await loadGolden(page);
  const keys = await page.evaluate(() => ({ v: D.v, walls: P().walls.length, doors: D.openings.length, items: D.items.length, confirmed: D.confirmed, mapped: D.mapped, north: D.north }));
  expect(keys).toEqual({ v: 2, walls: 9, doors: 2, items: 2, confirmed: true, mapped: true, north: 37 });
});

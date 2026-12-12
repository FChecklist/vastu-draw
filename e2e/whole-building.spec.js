// Project VDRW. Version 1.0.6 (test only). Change: checklist 044, regression test for the 0.13.1 fix
// "the whole-building view shows every floor at the same stage" (the function that shows another floor).
// How: a second floor has a Before copy (1 object) and a Suggested copy (3 objects). The open stage is
// Suggested: the other floor must show its 3 Suggested objects. With the open stage Before it must show 1.
// Covers the floor-stage rule (onFloor in floors.js) only. The screen itself is not tested here.
// 044 stays NO until all seven have tests.
const { test, expect } = require('@playwright/test');

test('another floor is shown at the stage that is open now', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto('/index.html');
  const counts = await page.evaluate(() => {
    const obj = n => Array.from({ length: n }, (_, i) => ({ id: 900 + i, no: i + 1, name: Object.keys(SPEC)[0], x: 0, y: 0, l: 1, w: 1, h: 3, rot: 0, face: null, colour: '', note: '' }));
    const f = { fid: 'f2', floor: '1st', items: obj(1), marks: {}, stage: 'before', other: { suggested: { items: obj(3), marks: {} } } };
    D.stage = 'suggested';
    const suggested = onFloor(f, () => D.items.length);
    D.stage = 'before';
    const before = onFloor(f, () => D.items.length);
    return { suggested, before };
  });
  expect(counts.suggested, 'other floor shows its Suggested objects when Suggested is open').toBe(3);
  expect(counts.before, 'other floor shows its Before objects when Before is open').toBe(1);
  expect(pageErrors, 'no page errors').toEqual([]);
});

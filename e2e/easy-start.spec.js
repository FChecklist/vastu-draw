// Project VDRW. Version 1.3.0. Change CHG-VDRW-20261224-001. Date 2026-12-24.
// Purpose: the whole journey at a phone size, by finger-sized controls: first screen, upload a picture of a made-up plan,
// straighten, suggested walls, confirm, centre (dragged), North, the two chakras, client details at the report, report.
const { test, expect } = require('@playwright/test');
const { loadGolden, screenOf, pointerDrag } = require('./helpers');
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

/* a made-up house: thick outer walls and one inner wall, well inside the paper */
const planPng = page => page.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 1000; c.height = 800;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1000, 800);
  g.fillStyle = '#000';
  /* each wall is two thin lines a wall-width apart, as on a printed plan */
  for (const [x, y, w, h] of [[190, 150, 622, 2], [190, 648, 622, 2], [190, 150, 2, 500], [810, 150, 2, 500], [204, 164, 594, 2], [204, 634, 594, 2], [204, 164, 2, 472], [796, 164, 2, 472], [494, 164, 2, 472], [506, 164, 2, 472]]) g.fillRect(x, y, w, h);
  return c.toDataURL('image/png').split(',')[1];
});

test('the first screen: three large buttons, small links, no client boxes', async ({ page }) => {
  await page.goto('/index.html');
  const big = page.locator('#side button.bigpick');
  await expect(big).toHaveText([/Option 1 - Take a photo of the drawing/, /Option 2 - Upload a PDF of the drawing/, /Option 3 - Upload an image of the drawing/]);
  for (let i = 0; i < 3; i++) {
    const b = await big.nth(i).boundingBox();
    expect(b.height).toBeGreaterThanOrEqual(70);
    expect(b.y + b.height, 'on the first screen without scrolling').toBeLessThan(844);
  }
  for (const name of ['Draw it myself', 'Open saved drawing', 'DXF file']) await expect(page.locator('#side button.link', { hasText: name })).toBeVisible();
  await expect(page.locator('#side [data-info="client"]')).toHaveCount(0);
  await expect(page.locator('#side input[capture="environment"]')).toHaveCount(1);
});

test('full journey: picture, straighten, suggested walls, confirm, centre, North, chakras, report', async ({ page }) => {
  test.setTimeout(240000);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/index.html');
  const png = await planPng(page);
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#side button.bigpick', { hasText: 'Upload an image' }).tap();
  await (await chooser).setFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.locator('#reader [data-r="upright"]').tap();
  await expect(page.locator('#reader')).toContainText('Drag the 4 dots');
  await expect(page.locator('#reader [data-r="straight"]')).toBeVisible();
  await page.locator('#reader [data-r="no-straight"]').tap();
  await page.locator('#reader [data-r="whole"]').tap();
  await page.locator('#reader [data-r="text-ok"]').tap({ timeout: 180000 });
  await expect(page.locator('#reader [data-r="use-walls"]')).toBeChecked();
  await page.locator('#reader [data-r="finish"]').tap();
  await page.locator('#reader [data-r="apply"]').tap();

  /* a picture is now traced step by step (e2e/flow.spec.js); the walls found by the software can still be used */
  await expect(page.locator('#hint h1')).toHaveText('Step 2: Mark the corners of the outer wall');
  await page.locator('#side button[data-flow="leave"]').tap();

  await expect(page.locator('#side')).toContainText('suggestions');
  expect(await page.locator('#board line[data-suggested]').count()).toBeGreaterThanOrEqual(4);
  expect(await page.evaluate(() => rooms().length), 'no room from walls that are only suggestions').toBe(0);
  for (const step of ['2', '4', '5', '7']) {
    await page.evaluate(n => go(n), +step);
    await expect(page.locator('#side'), 'step ' + step).toContainText('First confirm your walls');
    await expect(page.locator('#side table'), 'no table on step ' + step).toHaveCount(0);
  }
  await page.evaluate(() => go(9));
  await page.locator('#side button[data-report]').tap();
  await expect(page.locator('#toast')).toContainText('First confirm your walls');
  await expect(page.locator('#sheet')).toBeHidden();
  await page.locator('#side button[data-go="1"]').tap();
  await page.locator('#side button[data-wallsok]').tap();
  expect(await page.evaluate(() => rooms().length), 'the confirmed walls close at least one room').toBeGreaterThan(0);
  await expect(page.locator('#board line[data-suggested]')).toHaveCount(0);

  await page.evaluate(() => go(4));
  const c = await page.evaluate(() => centre(rooms()));
  const from = await screenOf(page, c);
  await pointerDrag(page, 'touch', from, { x: from.x + 30, y: from.y });
  const moved = await page.evaluate(() => centre(rooms()));
  expect(moved.x).toBeGreaterThan(c.x);
  expect(moved.area, 'the counted area does not change').toBeCloseTo(c.area, 6);
  await page.locator('#side button[data-autocentre]').tap();
  expect(await page.evaluate(() => centre(rooms()).x)).toBeCloseTo(c.x, 6);
  await page.locator('#side button[data-confirm]').tap();

  await page.evaluate(() => go(5));
  await page.locator('#side input[data-northfrom="hand"]').tap();
  await page.locator('#side button[data-mapped]').tap();
  await expect(page.locator('#side input[data-zones16]')).toBeChecked();
  await expect(page.locator('#side input[data-astro-on]')).toBeChecked();
  const layers = () => page.evaluate(() => [...svg.querySelectorAll('[data-layer], line[data-astro-spoke]')].map(e => e.dataset.layer || 'spoke').filter((v, i, a) => a.indexOf(v) === i));
  expect(await layers(), 'the photo is hidden unless ticked').toEqual(['z16', 'spoke', 'plan']);
  await page.locator('#side input[data-chakraphoto]').tap();
  await expect(page.locator('#board [data-layer="photo"] image')).toHaveCount(1);
  expect(await layers()).toEqual(['photo', 'z16', 'spoke', 'plan']);

  await page.evaluate(() => go(9));
  await page.locator('#side input[data-info="client"]').fill('Asha Test');
  await page.locator('#side button[data-report]').tap();
  await expect(page.locator('#sheet')).toContainText('Asha Test');
  await expect(page.locator('#sheet')).toContainText('Floor share by direction');
  expect(errors, 'no page errors').toEqual([]);
});

test('a drawing saved by an older version opens with solid (confirmed) walls and the automatic centre', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(1));
  await expect(page.locator('#board line[data-suggested]')).toHaveCount(0);
  expect(await page.evaluate(() => [D.wallsSuggested, D.centreAt])).toEqual([undefined, undefined]);
});

test('a centre placed by hand stays through a wall edit, and counts in "Whole building"', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => change(() => { D.anchor = P().nodes[0].id; })); /* the common point two floors need */
  const building = () => page.evaluate(() => { const c = buildingView().c; return { x: c.x, y: c.y, area: c.area }; });
  const auto = await building();
  await page.evaluate(() => { const c = centre(rooms()); change(() => dragCentre({ x: c.x + 40, y: c.y })); });
  const placed = await page.evaluate(() => D.centreAt);
  const moved = await building();
  expect(moved.x).toBeCloseTo(auto.x + 40, 6);
  expect(moved.y).toBeCloseTo(auto.y, 6);
  expect(moved.area).toBeCloseTo(auto.area, 6);
  await page.evaluate(() => change(() => addWall({ x: 900, y: 0 }, { x: 900, y: 100 })));
  expect(await page.evaluate(() => D.centreAt), 'an unrelated wall does not move it').toEqual(placed);
  await page.evaluate(() => go(4));
  await expect(page.locator('#side')).toContainText('You placed the centre by hand');
  /* a second floor without a hand-placed centre does not borrow the first floor's */
  await page.evaluate(() => addFloor(true));
  await page.evaluate(() => change(() => { delete D.centreAt; }));
  const two = await building();
  expect(two.x).toBeCloseTo(auto.x + 20, 0);
});

test('Straighten with untouched dots keeps the whole picture', async ({ page }) => {
  await page.goto('/index.html');
  const png = await planPng(page);
  await page.locator('#side input[data-upload]').nth(2).setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.locator('#reader [data-r="upright"]').tap();
  await page.locator('#reader [data-r="straight"]').tap();
  await expect(page.locator('#reader')).toContainText('Drag a box around one floor');
  expect(await page.evaluate(() => [PlanReader.state().page.width, PlanReader.state().page.height])).toEqual([1000, 800]);
});

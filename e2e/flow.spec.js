// Project VDRW. Change CHG-VDRW-20261231-002. Date 2026-12-31.
// Purpose: the step by step tracing of one floor (flow.js), on a phone with finger-sized controls: floor choice, corners,
// tracing the outer wall with doors, windows and gates, open areas, stairs, lift, rooms one at a time, and that the centre
// comes out as before. Pictures of each new screen are saved in screenshots/ for a person to look at.
const { test, expect } = require('@playwright/test');
const { loadGolden, screenOf, pointerDrag } = require('./helpers');

const HOUSE = [[0, 0], [300, 0], [300, 200], [0, 200]].map(([x, y]) => ({ x, y }));
const P = (x, y) => ({ x, y });

const shot = async (page, name) => {
  await page.evaluate(() => { document.querySelector('#toast').hidden = true; return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); });
  await page.screenshot({ path: `screenshots/${page.viewportSize().width}-flow-${name}.png` });
};
/* show a known part of the plan, so that every point used below is on the screen */
const look = (page, x = -90, y = -90, w = 480) => page.evaluate(v => { view = v; draw(); }, { x, y, w });
const tapAt = async (page, p) => { const s = await screenOf(page, p); await page.mouse.click(s.x, s.y); };
const slide = async (page, ...points) => {
  const screen = [];
  for (const p of points) screen.push(await screenOf(page, p));
  await page.evaluate(path => {
    const fire = (type, q) => svg.dispatchEvent(new PointerEvent(type, { pointerId: 41, pointerType: 'touch', isPrimary: true, clientX: q.x, clientY: q.y, bubbles: true }));
    fire('pointerdown', path[0]);
    for (let i = 1; i < path.length; i++) for (let n = 1; n <= 8; n++) fire('pointermove', { x: path[i - 1].x + (path[i].x - path[i - 1].x) * n / 8, y: path[i - 1].y + (path[i].y - path[i - 1].y) * n / 8 });
    fire('pointerup', path[path.length - 1]);
  }, screen);
};
const flow = page => page.evaluate(() => D.flow && D.flow.at);
const centreNow = page => page.evaluate(() => { const c = centre(rooms()); return { x: c.x, y: c.y, area: c.area }; });
const title = page => page.locator('#hint h1');
/* every control of the screen is at least 44 px high and wide */
const small = page => page.evaluate(() => [...document.querySelectorAll('#side button, #side label.check, #side input[type=text], #side input[list], footer button')]
  .filter(e => e.checkVisibility()).filter(e => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map(e => e.textContent || e.id));
const bothLines = async page => {
  await expect(page.locator('#hint p.do')).toContainText('Do now:');
  await expect(page.locator('#hint p.no')).toContainText("Don't do:");
  expect(await small(page), 'controls under 44 px').toEqual([]);
};
/* the page is opened once per test: a second visit to the page could read its own last save as another window's */
const startByHand = async (page, opened) => {
  if (!opened) await page.goto('/index.html');
  await page.locator('#side button[data-manual]').tap();
  await expect(title(page)).toHaveText('Step 2: Mark the corners of the outer wall');
  await look(page);
};
const markHouse = async page => {
  for (const c of HOUSE) await tapAt(page, c);
  await page.locator('#side button[data-flow="next"]').tap();
  await expect(title(page)).toHaveText('Step 3: Trace the outer wall with your finger');
};
const traceHouse = async page => {
  for (let i = 0; i < 4; i++) {
    await look(page);
    await slide(page, HOUSE[i], HOUSE[(i + 1) % 4]);
  }
  await look(page);
};

for (const viewport of [{ width: 360, height: 740 }, { width: 390, height: 844 }]) {
  test.describe(`trace a floor at ${viewport.width} x ${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('floor, corners, outer wall, open area, stairs, lift, rooms, then items; the centre does not move', async ({ page }) => {
      test.setTimeout(180000);
      const errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      await page.goto('/index.html');
      await expect(page.locator('#side .floorpick label')).toHaveText(['Ground floor', 'First floor', 'Second floor', 'Basement']);
      await expect(page.locator('#side input[data-floorpick="Ground"]')).toBeChecked();
      await shot(page, '01-floor');

      await startByHand(page, true);
      await bothLines(page);
      await expect(page.locator('#hint p.no')).toContainText('no verandah, balcony, field or any open area without a ceiling');
      await expect(page.locator('#next')).toBeDisabled();
      /* any number of corners, and Undo takes the last one back */
      for (const c of HOUSE) await tapAt(page, c);
      await tapAt(page, P(150, 120));
      expect(await page.evaluate(() => D.flow.corners.length)).toBe(5);
      await page.locator('#side button[data-flow="undo"]').tap();
      expect(await page.evaluate(() => D.flow.corners.length)).toBe(4);
      await shot(page, '02-corners');
      await page.locator('#side button[data-flow="next"]').tap();

      expect(await page.evaluate(() => [D.plan.walls.length, rooms().length])).toEqual([4, 1]);
      const whole = await centreNow(page);
      await bothLines(page);
      /* the confirmation waits until every side is traced */
      await expect(page.locator('#side input[data-flowok]')).toBeDisabled();
      /* the small picture of the whole wall is in sight without scrolling */
      const map = await page.locator('#flowMap').boundingBox(), side = await page.locator('#side').boundingBox();
      expect(map.y).toBeGreaterThanOrEqual(side.y);
      expect(map.y + map.height).toBeLessThanOrEqual(side.y + side.height + .5);
      await expect(page.locator('#next')).toBeDisabled();
      await look(page);
      await slide(page, HOUSE[0], P(150, 0));
      await expect(page.locator('#board [data-traced]')).not.toHaveCount(0);
      await expect(page.locator('#why')).toContainText('0 of 4');
      await traceHouse(page);
      await expect(page.locator('#board [data-traced="side"]')).toHaveCount(4);

      await page.locator('#side input[data-flowtool="door"]').tap();
      await look(page);
      await slide(page, P(90, 200), P(150, 200));
      await page.locator('#side input[data-flowtool="window"]').tap();
      await look(page);
      await slide(page, P(300, 60), P(300, 140));
      await page.locator('#side input[data-flowtool="gate"]').tap();
      await look(page);
      await slide(page, P(60, 0), P(160, 0));
      expect(await page.evaluate(() => D.openings.map(o => label(o)))).toEqual(['D1', 'WN1', 'G1']);
      expect(await page.evaluate(() => doors().length), 'a gate is not an entrance').toBe(1);
      await expect(page.locator('#board [data-opening]')).toHaveCount(3);
      expect(await page.locator('#board [data-opening] text').allTextContents()).toEqual(['D', 'W', 'G']);
      await expect(page.locator('#side input[data-flowmain]')).toBeChecked();
      await expect(page.locator('#next')).toBeDisabled();
      await page.locator('#side input[data-flowok]').tap();
      await expect(page.locator('#next')).toBeEnabled();
      await shot(page, '03-outer-wall');
      await page.locator('#next').tap();

      /* open area: a verandah in front, outside the roof; it is not counted */
      await expect(title(page)).toHaveText('Step 4: Open areas outside the roof');
      await bothLines(page);
      await look(page);
      await slide(page, P(0, 200), P(200, 200), P(200, 260), P(0, 260), P(0, 200));
      await expect(page.locator('#board [data-pending]')).toHaveCount(1);
      await shot(page, '04-open-area');
      await page.locator('#side button[data-flow="next"]').tap();
      await expect(title(page)).toHaveText('Step 5: Stairs');
      expect(await page.evaluate(() => rooms().map(f => f.name).sort())).toEqual(['', 'Verandah']);
      const open = await centreNow(page);
      expect([open.x, open.y, open.area].map(Math.round), 'an open area is not counted').toEqual([whole.x, whole.y, whole.area].map(Math.round));

      await bothLines(page);
      await look(page);
      await slide(page, P(220, 0), P(300, 80));
      await shot(page, '05-stairs');
      await page.locator('#side button[data-flow="next"]').tap();
      await expect(title(page)).toHaveText('Step 6: Lift');
      await bothLines(page);
      await page.locator('#side button[data-flow="skip"]').tap();

      await expect(title(page)).toHaveText('Step 7: Rooms, one at a time');
      await bothLines(page);
      await look(page);
      /* one room by sliding round it */
      await slide(page, P(0, 0), P(120, 0), P(120, 100), P(0, 100), P(0, 0));
      await page.locator('#flowName').fill('Bedroom');
      await page.locator('#side button[data-flow="add"]').tap();
      await expect(title(page)).toHaveText('Step 8: Rooms, one at a time');
      /* one room by tapping its corners */
      await look(page);
      for (const c of [P(0, 100), P(120, 100), P(120, 200), P(0, 200), P(0, 100)]) await tapAt(page, c);
      await page.locator('#flowName').fill('Kitchen');
      await shot(page, '06-rooms');
      await page.locator('#side button[data-flow="add"]').tap();
      expect(await page.evaluate(() => rooms().map(f => f.name).filter(Boolean).sort())).toEqual(['Bedroom', 'Kitchen', 'Stairs', 'Verandah']);
      const after = await centreNow(page);
      expect(after.x).toBeCloseTo(whole.x, 6);
      expect(after.y).toBeCloseTo(whole.y, 6);
      expect(after.area).toBeCloseTo(whole.area, 4);

      await expect(page.locator('#next')).toBeDisabled();
      await page.locator('#side input[data-flowdone]').tap();
      await page.locator('#next').tap();
      expect(await flow(page)).toBe('done');
      await expect(title(page)).toHaveText('Step 10: Place items');
      await expect(page.locator('#steps button').nth(4)).toHaveAttribute('aria-label', /^Step 11 /);
      await bothLines(page);
      await expect(page.locator('#steps')).toBeVisible();

      /* what was traced is still there after a reload */
      await page.reload();
      expect(await page.evaluate(() => [D.flow.at, D.openings.length, rooms().length])).toEqual(['done', 3, 5]);
      expect(errors, 'no page errors').toEqual([]);
    });
  });
}

test.describe('tracing: other cases', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test('a shape cannot change the outer wall: rooms stay inside, open areas stay outside', async ({ page }) => {
    await startByHand(page);
    await markHouse(page);
    await page.evaluate(() => { D.flow.at = 'rooms'; draw(); });
    const walls = () => page.evaluate(() => D.plan.walls.length);
    await look(page);
    await slide(page, P(200, 50), P(390, 50), P(390, 150), P(200, 150), P(200, 50));
    await expect(page.locator('#toast')).toContainText('Stay inside the outer wall');
    await expect(page.locator('#board [data-pending]')).toHaveCount(0);
    expect(await walls()).toBe(4);
  });

  test('a picture: corners are marked on it, the inside is blurred, and the walls found can still be used', async ({ page }) => {
    await page.goto('/index.html');
    await page.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 600; c.height = 400;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 400); g.lineWidth = 6; g.strokeRect(100, 80, 400, 240);
      const d = fresh(); d.photo = { src: c.toDataURL('image/jpeg'), w: 600, h: 400 }; Flow.start(d); loadDrawing(d);
    });
    await expect(title(page)).toHaveText('Step 2: Mark the corners of the outer wall');
    await look(page, 0, 0, 600);
    await tapAt(page, P(100, 80));
    await tapAt(page, P(500, 80));
    await expect(page.locator('#board [data-blur]')).toHaveCount(0);
    await tapAt(page, P(500, 320));
    await tapAt(page, P(100, 320));
    await expect(page.locator('#board [data-blur]')).toHaveCount(1);
    await shot(page, '07-corners-on-picture');
    await page.locator('#side button[data-flow="next"]').tap();
    await expect(page.locator('#board [data-blur]')).toHaveCount(1);
    await shot(page, '08-trace-on-picture');
  });

  test('an older saved drawing opens on the usual screens, not in the tracing steps', async ({ page }) => {
    await loadGolden(page);
    await page.evaluate(() => go(1));
    expect(await page.evaluate(() => [D.flow, Flow.on()])).toEqual([undefined, false]);
    await expect(page.locator('#tools button[data-tool="wall"]')).toBeVisible();
    await expect(page.locator('#steps')).toBeVisible();
  });

  test('another floor is chosen on step 1 and worked on its own; one tap never adds a floor', async ({ page }) => {
    await startByHand(page);
    await markHouse(page);
    await page.evaluate(() => go(0));
    page.once('dialog', d => d.dismiss());
    await page.locator('#side input[data-floorpick="1st"]').tap();
    expect(await page.evaluate(() => [D.info.floor, D.floors.length])).toEqual(['Ground', 0]);
    await expect(page.locator('#side input[data-floorpick="Ground"]')).toBeChecked();
    page.once('dialog', d => d.accept());
    await page.locator('#side input[data-floorpick="1st"]').tap();
    expect(await page.evaluate(() => [D.info.floor, D.plan.walls.length, D.floors.length])).toEqual(['1st', 0, 1]);
    await page.locator('#side button[data-manual]').tap();
    await expect(title(page)).toHaveText('Step 2: Mark the corners of the outer wall');
    await page.evaluate(() => go(0));
    await page.locator('#side input[data-floorpick="Ground"]').tap();
    expect(await page.evaluate(() => D.floors.length), 'the empty floor is not left behind').toBe(0);
    await page.evaluate(() => go(1));
    await expect(title(page)).toHaveText('Step 3: Trace the outer wall with your finger');
    expect(await page.evaluate(() => D.plan.walls.length)).toBe(4);
  });

  test('after a reload, Undo still takes away a corner, and a door can still be deleted', async ({ page }) => {
    await startByHand(page);
    for (const c of HOUSE) await tapAt(page, c);
    await page.reload();
    await page.evaluate(() => go(1));
    await page.locator('#side button[data-flow="undo"]').tap();
    expect(await page.evaluate(() => D.flow.corners.length)).toBe(3);
    await look(page);
    await tapAt(page, HOUSE[3]);
    await page.locator('#side button[data-flow="next"]').tap();
    await page.locator('#side input[data-flowtool="door"]').tap();
    await look(page);
    await tapAt(page, P(100, 200));
    await tapAt(page, P(100, 200));
    expect(await page.evaluate(() => doors().length), 'a second tap does not add a second door').toBe(1);
    await page.reload();
    await page.evaluate(() => go(1));
    await page.locator('#side button[data-flow="del"]').tap();
    expect(await page.evaluate(() => D.openings.length)).toBe(0);
  });

  test('a picture with inner walls stays readable after the outer wall: no blur on open areas, stairs, lift and rooms', async ({ page }) => {
    await page.goto('/index.html');
    await page.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 600; c.height = 400;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 400); g.lineWidth = 5; g.strokeRect(100, 80, 400, 240);
      g.strokeRect(100, 80, 180, 120); g.strokeRect(380, 200, 120, 120); g.fillStyle = '#000'; g.font = '24px sans-serif'; g.fillText('Bedroom', 140, 145);
      const d = fresh(); d.photo = { src: c.toDataURL('image/jpeg'), w: 600, h: 400 }; d.plan.names = [{ x: 190, y: 140, name: 'Bedroom' }]; Flow.start(d); loadDrawing(d);
    });
    await look(page, 0, 0, 600);
    for (const c of [P(100, 80), P(500, 80), P(500, 320), P(100, 320)]) await tapAt(page, c);
    await page.locator('#side button[data-flow="next"]').tap();
    await expect(page.locator('#board [data-blur]')).toHaveCount(1);
    for (const at of ['open', 'stairs', 'lift', 'rooms']) {
      await page.evaluate(stage => { D.flow.at = stage; draw(); }, at);
      await expect(page.locator('#board image')).toHaveCount(1);
      await expect(page.locator('#board [data-blur]')).toHaveCount(0);
    }
    await look(page, 0, 0, 600);
    await shot(page, '09-rooms-on-picture');
    await slide(page, P(100, 80), P(280, 80), P(280, 200), P(100, 200), P(100, 80));
    await expect(page.locator('#flowName')).toHaveValue('Bedroom');
  });

  test('an upper floor with no door is not locked at the rooms step', async ({ page }) => {
    await startByHand(page);
    await markHouse(page);
    await page.evaluate(() => { change(() => { D.info.floor = '1st'; D.flow.at = 'done'; }); go(3); });
    await expect(page.locator('#steps button').nth(4)).not.toHaveClass('locked');
    await page.locator('#steps button').nth(4).click();
    await expect(title(page)).toHaveText('Step 11: Confirm the centre');
  });
});

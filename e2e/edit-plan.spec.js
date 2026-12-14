// Project VDRW. Version 1.1.0. Change CHG-VDRW-20261214-001. Date 2026-12-14.
// Purpose: "Edit plan" on every step (owner design DEC-PORT-021, Phase 1). Mouse on a laptop (1366 by 700).
//   - the Edit plan switch is on every one of the ten steps
//   - dragging a wall, a door and an item moves it; one drag is one undo step; Undo puts it back
//   - a door slides along its wall and stops inside the ends; a 5 pixel wiggle is a tap, not a drag
//   - walls and doors are protected when Before is protected
//   - "Centre moved, re-confirm?" shows only when the centre really moved, with Undo; renaming alone does not clear it
const { test, expect } = require('@playwright/test');
const { loadGolden, screenOf, pointerDrag } = require('./helpers');
test.use({ viewport: { width: 1366, height: 700 } });

test('the Edit plan switch is on every step and turns on and off', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await loadGolden(page);
  for (let n = 0; n < 10; n++) {
    await page.evaluate(s => go(s), n);
    const sw = page.locator('#tools button[data-edit]');
    await expect(sw, `step ${n + 1} has the switch`).toBeVisible();
    await sw.click();
    expect(await page.evaluate(() => editing), `step ${n + 1} switch on`).toBe(true);
    await expect(page.locator('#tools button[data-etool="wall"]')).toBeVisible();
    await page.locator('#tools button[data-edit]').click();
    expect(await page.evaluate(() => editing), `step ${n + 1} switch off`).toBe(false);
  }
  expect(errors).toEqual([]);
});

test('dragging a wall moves it, is one undo step, and Undo puts it back', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { go(3); });
  await page.locator('#tools button[data-edit]').click();
  // the long straight top wall (grabbed a quarter along, away from its door): sideways only (a level wall moves up or down, never along itself)
  const info = await page.evaluate(() => { const w = P().walls[0], a = E.node(P(), w.a), b = E.node(P(), w.b); return { id: w.id, mid: { x: a.x + (b.x - a.x) * .25, y: a.y + (b.y - a.y) * .25 }, ay: a.y, ax: a.x, by: b.y }; });
  const from = await screenOf(page, info.mid);
  const pastBefore = await page.evaluate(() => past.length);
  await pointerDrag(page, 'mouse', from, { x: from.x + 30, y: from.y + 40 });
  const after = await page.evaluate(id => { const w = P().walls.find(x => x.id === id), a = E.node(P(), w.a); return { y: a.y, x: a.x, past: past.length }; }, info.id);
  expect(after.y, 'the wall moved down').toBeGreaterThan(info.ay + 5);
  expect(after.x, 'a level wall does not slide along itself').toBe(info.ax);
  expect(after.past, 'one drag is one undo step').toBe(pastBefore + 1);
  await page.locator('#undo').click();
  const back = await page.evaluate(id => E.node(P(), P().walls.find(x => x.id === id).a).y, info.id);
  expect(back).toBe(info.ay);
});

test('a door slides along its wall, stays inside its ends, and a small wiggle is only a tap', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(0));
  await page.locator('#tools button[data-edit]').click(); // Edit plan works on the Details step too
  const door = await page.evaluate(() => { const o = D.openings.find(x => x.type === 'door'), q = E.openingPoint(P(), o); return { id: o.id, wall: o.wall, t: o.t, q }; });
  const from = await screenOf(page, door.q);
  // 5 pixels is below the 8 pixel threshold: nothing moves, the door is selected
  await pointerDrag(page, 'mouse', from, { x: from.x + 5, y: from.y });
  let now = await page.evaluate(id => ({ t: D.openings.find(o => o.id === id).t, sel }), door.id);
  expect(now.t).toBe(door.t);
  expect(now.sel).toEqual({ t: 'op', id: door.id });
  // a real drag to the right slides it along the same wall
  await pointerDrag(page, 'mouse', from, { x: from.x + 60, y: from.y });
  now = await page.evaluate(id => { const o = D.openings.find(x => x.id === id); return { t: o.t, wall: o.wall }; }, door.id);
  expect(now.wall).toBe(door.wall);
  expect(now.t).toBeGreaterThan(door.t);
  // far past the end: kept inside the wall (2 % to 98 %)
  const end = await page.evaluate(id => { const o = D.openings.find(x => x.id === id), w = P().walls.find(x => x.id === o.wall), b = E.node(P(), w.b); return { x: b.x + 400, y: b.y }; }, door.id);
  const start = await page.evaluate(id => E.openingPoint(P(), D.openings.find(o => o.id === id)), door.id);
  await pointerDrag(page, 'mouse', await screenOf(page, start), await screenOf(page, end), 12);
  const last = await page.evaluate(id => D.openings.find(o => o.id === id).t, door.id);
  expect(last).toBeLessThanOrEqual(0.98); expect(last).toBeGreaterThanOrEqual(0.02);
});

test('an item can be moved on step 2 (Trace walls) with Edit plan on, and deleted with the Delete button', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(1));
  await page.locator('#tools button[data-edit]').click();
  const it = await page.evaluate(() => { const i = D.items[0]; return { id: i.id, x: i.x, y: i.y, n: D.items.length }; });
  const from = await screenOf(page, it);
  await pointerDrag(page, 'mouse', from, { x: from.x + 40, y: from.y + 25 });
  const moved = await page.evaluate(id => { const i = D.items.find(x => x.id === id); return { x: i.x, y: i.y }; }, it.id);
  expect(moved.x).toBeGreaterThan(it.x + 5); expect(moved.y).toBeGreaterThan(it.y + 5);
  await page.locator('#tools button[data-edel]').click();
  expect(await page.evaluate(() => D.items.length)).toBe(it.n - 1);
});

test('Edit plan can add a wall (tap, tap), a window and an item', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => go(5)); // the chakra step: Edit plan shows the flat plan there
  await page.locator('#tools button[data-edit]').click();
  const box = await page.locator('#board').boundingBox();
  await page.locator('#tools button[data-etool="wall"]').click();
  await page.mouse.click(box.x + box.width * .3, box.y + box.height * .4);
  await page.mouse.click(box.x + box.width * .6, box.y + box.height * .4);
  expect(await page.evaluate(() => P().walls.length)).toBe(1);
  await page.locator('#tools button[data-etool="window"]').click();
  await page.mouse.click(box.x + box.width * .45, box.y + box.height * .4);
  expect(await page.evaluate(() => D.openings.filter(o => o.type === 'window').length)).toBe(1);
  await page.locator('#tools select[data-eadd]').selectOption('Bed');
  await page.mouse.click(box.x + box.width * .5, box.y + box.height * .7);
  expect(await page.evaluate(() => D.items.filter(i => i.name === 'Bed').length)).toBe(1);
});

test('when Before is protected, walls, doors and items do not move, and the toast says why', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { switchStage('suggested'); switchStage('before'); }); // a Suggested copy now exists
  expect(await page.evaluate(() => locked())).toBe(true);
  await page.evaluate(() => go(3));
  await page.locator('#tools button[data-edit]').click();
  const w = await page.evaluate(() => { const w = P().walls[0], a = E.node(P(), w.a), b = E.node(P(), w.b); return { mid: { x: a.x + (b.x - a.x) * .25, y: a.y + (b.y - a.y) * .25 }, snap: JSON.stringify(P()) }; });
  const from = await screenOf(page, w.mid);
  await pointerDrag(page, 'mouse', from, { x: from.x + 30, y: from.y + 40 });
  expect(await page.evaluate(() => JSON.stringify(P()))).toBe(w.snap);
  await expect(page.locator('#toast')).toContainText('Before is protected');
  const door = await page.evaluate(() => { const o = D.openings[0]; return { t: o.t, q: E.openingPoint(P(), o) }; });
  await pointerDrag(page, 'mouse', await screenOf(page, door.q), { x: (await screenOf(page, door.q)).x + 50, y: (await screenOf(page, door.q)).y });
  expect(await page.evaluate(() => D.openings[0].t)).toBe(door.t);
  // the old step 2 tools are protected too
  await page.evaluate(() => go(2)); await page.evaluate(() => { tool = 'door'; });
  const n = await page.evaluate(() => D.openings.length);
  const onWall = await screenOf(page, await page.evaluate(() => { const w = P().walls[1], a = E.node(P(), w.a), b = E.node(P(), w.b); return { x: a.x + (b.x - a.x) * .8, y: a.y + (b.y - a.y) * .8 }; }));
  await page.mouse.click(onWall.x, onWall.y); // a point really on a wall, so only the lock can stop it
  expect(await page.evaluate(() => D.openings.length)).toBe(n);
  await expect(page.locator('#toast')).toContainText('Before is protected');
});

test('"Centre moved, re-confirm?" shows when a wall really moves the centre; Undo brings the confirmation back', async ({ page }) => {
  await loadGolden(page);
  expect(await page.evaluate(() => D.confirmed)).toBe(true);
  await page.evaluate(() => go(3));
  await page.locator('#tools button[data-edit]').click();
  const mid = await page.evaluate(() => { const w = P().walls[0], a = E.node(P(), w.a), b = E.node(P(), w.b); return { x: a.x + (b.x - a.x) * .25, y: a.y + (b.y - a.y) * .25 }; });
  const from = await screenOf(page, mid);
  await pointerDrag(page, 'mouse', from, { x: from.x, y: from.y + 60 });
  expect(await page.evaluate(() => D.confirmed)).toBe(false);
  await expect(page.locator('#centreNote')).toBeVisible();
  await expect(page.locator('#centreNote')).toContainText(/Centre moved.*re-confirm\?/);
  await page.locator('#centreNote button[data-cn="undo"]').click();
  expect(await page.evaluate(() => D.confirmed)).toBe(true);
  await expect(page.locator('#centreNote')).toBeHidden();
  // again, and this time re-confirm
  await pointerDrag(page, 'mouse', from, { x: from.x, y: from.y + 60 });
  await page.locator('#centreNote button[data-cn="confirm"]').click();
  expect(await page.evaluate(() => D.confirmed)).toBe(true);
  await expect(page.locator('#centreNote')).toBeHidden();
});

test('renaming a room clears "centre confirmed" only when the name really moves the centre', async ({ page }) => {
  await loadGolden(page);
  // "Study" counts like any room: the centre does not move
  await page.evaluate(() => change(() => E.setName(P(), rooms()[0], 'Study')));
  expect(await page.evaluate(() => D.confirmed), 'a plain rename keeps the confirmation').toBe(true);
  await expect(page.locator('#centreNote')).toBeHidden();
  // "Balcony" is left out of the centre, so naming a room that makes the centre move clears it
  await page.evaluate(() => change(() => E.setName(P(), rooms()[0], 'Balcony')));
  expect(await page.evaluate(() => D.confirmed), 'a rename that moves the centre clears it').toBe(false);
  await expect(page.locator('#centreNote')).toBeVisible();
});

// ---- added after the audit of PR 52 ----
const wallPoint = (page, i, f) => page.evaluate(([i, f]) => { const w = P().walls[i], a = E.node(P(), w.a), b = E.node(P(), w.b); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }; }, [i, f]);
const lockIt = page => page.evaluate(() => { switchStage('suggested'); switchStage('before'); });

test('under Before protection a mouse drag with the Wall tool adds no wall, and the main-door switch does nothing', async ({ page }) => {
  await loadGolden(page); await lockIt(page);
  await page.evaluate(() => go(1));
  const n = await page.evaluate(() => P().walls.length);
  const box = await page.locator('#board').boundingBox();
  await pointerDrag(page, 'mouse', { x: box.x + 40, y: box.y + 40 }, { x: box.x + 200, y: box.y + 40 });
  expect(await page.evaluate(() => P().walls.length)).toBe(n);
  expect(await page.evaluate(() => start)).toBeNull();
  await page.evaluate(() => { go(2); const d = D.openings.find(x => x.type === 'door'); sel = { t: 'op', id: d.id }; draw(); });
  const mains = await page.evaluate(() => JSON.stringify(D.openings.map(o => o.main)));
  await page.evaluate(() => { const o = D.openings.find(x => x.type === 'window'); o.main = false; });
  await page.locator('#side button[data-main]').click();
  expect(await page.evaluate(() => JSON.stringify(D.openings.map(o => o.main)))).toBe(mains);
});

test('without protection a mouse drag with the Wall tool still draws (the only guard is the lock)', async ({ page }) => {
  await page.goto('/index.html'); await page.evaluate(() => go(1));
  const box = await page.locator('#board').boundingBox();
  await pointerDrag(page, 'mouse', { x: box.x + 40, y: box.y + 40 }, { x: box.x + 200, y: box.y + 40 });
  expect(await page.evaluate(() => P().walls.length)).toBe(1);
});

test('on a locked plan a press with the corner tool says nothing; only a real corner drag does', async ({ page }) => {
  await loadGolden(page); await lockIt(page);
  await page.evaluate(() => { go(1); tool = 'move'; });
  const c = await screenOf(page, await page.evaluate(() => P().nodes[0]));
  await pointerDrag(page, 'mouse', { x: c.x, y: c.y }, { x: c.x + 3, y: c.y }, 2); // under 8 px: a tap
  await expect(page.locator('#toast')).toBeHidden();
  await pointerDrag(page, 'mouse', { x: c.x, y: c.y }, { x: c.x + 40, y: c.y }, 4);
  await expect(page.locator('#toast')).toContainText('Before is protected');
});

test('a moved wall changes the centre: the note shows the distance, and a wall edit always clears the confirmation', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const from = await screenOf(page, await wallPoint(page, 0, .25));
  await pointerDrag(page, 'mouse', from, { x: from.x, y: from.y + 60 });
  await expect(page.locator('#centreNote')).toContainText(/Centre moved by \d+'/);
  await page.locator('#centreNote button[data-cn="confirm"]').click();
  expect(await page.evaluate(() => D.confirmed)).toBe(true);
  await page.evaluate(() => change(() => { P().nodes[0].x += 0.001; })); // a tiny wall edit still clears (old rule kept)
  expect(await page.evaluate(() => D.confirmed)).toBe(false);
});

test('Escape cancels a drag in progress and the plan is back as it was', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const snap = await page.evaluate(() => JSON.stringify(P()));
  const from = await screenOf(page, await wallPoint(page, 0, .25));
  await page.evaluate(([x, y]) => {
    const f = (t, a, b) => svg.dispatchEvent(new PointerEvent(t, { pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: a, clientY: b, bubbles: true }));
    f('pointerdown', x, y); f('pointermove', x, y + 30); f('pointermove', x, y + 60);
  }, [from.x, from.y]);
  await page.waitForFunction(() => true);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => JSON.stringify(P()))).toBe(snap);
});

test('deleting a wall removes its doors; Undo and Redo bring it back and take it away again', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const w0 = await page.evaluate(() => ({ walls: P().walls.length, ops: D.openings.length, id: D.openings.find(o => o.type === 'door').wall }));
  await page.evaluate(id => { sel = { t: 'wall', id }; draw(); }, w0.id);
  await page.locator('#tools button[data-edel]').click();
  expect(await page.evaluate(() => [P().walls.length, D.openings.length])).toEqual([w0.walls - 1, w0.ops - 1]);
  await page.locator('#undo').click();
  expect(await page.evaluate(() => [P().walls.length, D.openings.length])).toEqual([w0.walls, w0.ops]);
  await page.locator('#redo').click();
  expect(await page.evaluate(() => [P().walls.length, D.openings.length])).toEqual([w0.walls - 1, w0.ops - 1]);
});

test('edits stay after Back and Next; the flat plan can be edited on the Area chart step (8)', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(7)); await page.locator('#tools button[data-edit]').click();
  const it = await page.evaluate(() => ({ x: D.items[0].x, y: D.items[0].y, id: D.items[0].id }));
  const from = await screenOf(page, it);
  await pointerDrag(page, 'mouse', from, { x: from.x + 40, y: from.y + 20 });
  const moved = await page.evaluate(id => D.items.find(i => i.id === id).x, it.id);
  expect(moved).toBeGreaterThan(it.x + 5);
  await page.locator('#next').click(); await page.locator('#back').click();
  expect(await page.evaluate(id => D.items.find(i => i.id === id).x, it.id)).toBe(moved);
});

test('a moved corner that now makes walls cross says so', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => { addWall({ x: 0, y: 0 }, { x: 400, y: 0 }); addWall({ x: 0, y: 100 }, { x: 400, y: 100 }); go(1); tool = 'move'; });
  const from = await screenOf(page, { x: 400, y: 100 }), to = await screenOf(page, { x: 400, y: -100 });
  await pointerDrag(page, 'mouse', from, to);
  await expect(page.locator('#toast')).toContainText('cross');
});

test('an item is locked under Before protection (drag and Delete button)', async ({ page }) => {
  await loadGolden(page); await lockIt(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const it = await page.evaluate(() => ({ x: D.items[0].x, y: D.items[0].y, id: D.items[0].id, n: D.items.length }));
  const from = await screenOf(page, it);
  await pointerDrag(page, 'mouse', from, { x: from.x + 40, y: from.y });
  expect(await page.evaluate(id => D.items.find(i => i.id === id).x, it.id)).toBe(it.x);
  await page.evaluate(id => { sel = { t: 'item', id }; draw(); }, it.id);
  await page.locator('#tools button[data-edel]').click();
  expect(await page.evaluate(() => D.items.length)).toBe(it.n);
});

test('saving the About form without a date does not store one', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => openAbout(false));
  await page.locator('#aboutBox input[data-info="client"]').fill('Asha Test');
  await page.locator('#aboutBox button[data-about="save"]').click();
  expect(await page.evaluate(() => D.info.date || '')).toBe('');
});

// Project VDRW. Version 1.1.0. Change CHG-VDRW-20261214-001. Date 2026-12-14.
// Purpose: "Edit plan" on every step (owner design DEC-PORT-021, Phase 1). Mouse on a laptop (1366 by 700).
//   - the Edit plan switch is on every one of the ten steps
//   - dragging a wall, a door and an item moves it; one drag is one undo step; Undo puts it back
//   - a door slides along its wall and stops inside the ends; a 5 pixel wiggle is a tap, not a drag
//   - walls and doors are protected when Before is protected
//   - "Centre moved, re-confirm?" shows only when the centre really moved, with Undo; renaming alone does not clear it
const { test, expect } = require('@playwright/test');
const { loadGolden, screenOf, pointerDrag } = require('./helpers');
test.use({ viewport: { width: 390, height: 844 } });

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
  expect(last).toBe(0.98); // exactly at the end limit
  const startAgain = await page.evaluate(id => E.openingPoint(P(), D.openings.find(o => o.id === id)), door.id);
  const far = await page.evaluate(id => { const o = D.openings.find(x => x.id === id), w = P().walls.find(x => x.id === o.wall), a = E.node(P(), w.a); return { x: a.x - 400, y: a.y }; }, door.id);
  await pointerDrag(page, 'mouse', await screenOf(page, startAgain), await screenOf(page, far), 12);
  expect(await page.evaluate(id => D.openings.find(o => o.id === id).t, door.id)).toBe(0.02); // and the other end
});

test('an item can be moved on step 2 (Trace walls) with Edit plan on, and deleted with the Delete button', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(1));
  await page.locator('#tools button[data-edit]').click();
  const it = await page.evaluate(() => { const i = D.items[0]; return { id: i.id, x: i.x, y: i.y, n: D.items.length }; });
  expect(await page.evaluate(() => document.querySelector('#board').innerHTML.includes('>O1<')), 'the item is drawn on step 2 while editing').toBe(true);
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
  await loadGolden(page);
  await page.evaluate(() => { D.openings.forEach(o => { o.main = false; }); }); // the fixture door starts as main; make it not main so the test can see a change
  await lockIt(page);
  await page.evaluate(() => go(1));
  const n = await page.evaluate(() => P().walls.length);
  const box = await page.locator('#board').boundingBox();
  await pointerDrag(page, 'mouse', { x: box.x + 40, y: box.y + 40 }, { x: box.x + 200, y: box.y + 40 });
  expect(await page.evaluate(() => P().walls.length)).toBe(n);
  expect(await page.evaluate(() => start)).toBeNull();
  await page.evaluate(() => { go(2); const d = D.openings.find(x => x.type === 'door'); sel = { t: 'op', id: d.id }; draw(); });
  expect(await page.evaluate(() => D.openings.some(o => o.main))).toBe(false);
  await page.locator('#side button[data-main]').click();
  expect(await page.evaluate(() => D.openings.some(o => o.main)), 'the main-door switch did nothing').toBe(false);
  await expect(page.locator('#toast')).toContainText('Before is protected');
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
  await expect(page.locator('#centreNote'), 'no note when the centre did not really move').toBeHidden();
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
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); // let the throttled redraw run
  expect(await page.evaluate(() => JSON.stringify(P())), 'the wall moved mid-drag').not.toBe(snap);
  await page.keyboard.press('Escape');
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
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

// ---- added after the second audit of PR 52 ----
const raf2 = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const rawDrag = (page, pts, end) => page.evaluate(([pts, end]) => {
  const f = (t, p) => svg.dispatchEvent(new PointerEvent(t, { pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: p.x, clientY: p.y, bubbles: true }));
  f('pointerdown', pts[0]); pts.slice(1).forEach(p => f('pointermove', p)); if (end) f(end, pts[pts.length - 1]);
}, [pts, end]);

test('Done ends a wall chain: tap, Done, tap does not draw a wall; Finish wall does the same', async ({ page }) => {
  await page.goto('/index.html'); await page.evaluate(() => go(3));
  await page.locator('#tools button[data-edit]').click(); await page.locator('#tools button[data-etool="wall"]').click();
  const box = await page.locator('#board').boundingBox();
  const a = { x: box.x + box.width * .3, y: box.y + box.height * .4 }, b = { x: box.x + box.width * .6, y: box.y + box.height * .4 };
  await page.mouse.click(a.x, a.y);
  expect(await page.evaluate(() => !!start)).toBe(true);
  await page.locator('#side button[data-done]').click();
  expect(await page.evaluate(() => start)).toBeNull();
  await page.mouse.click(b.x, b.y);
  expect(await page.evaluate(() => P().walls.length), 'the second tap starts a new wall, it does not finish the old one').toBe(0);
  await page.locator('#side button[data-finish]').click();
  expect(await page.evaluate(() => start)).toBeNull();
});

// 1.2.1 (CHG-VDRW-20261223-001, owner rule V1: phones only): the keys belong to the laptop screen (laptop.js), which is no longer loaded.
// The test is kept, skipped, for the day the laptop screen comes back.
test.skip('laptop keys on a selected wall and door: arrows move, Shift moves more, Delete removes [skipped since 1.2.1: laptop keys, laptop.js is not loaded (owner rule V1, phones only)]', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const w = await page.evaluate(() => { const w = P().walls[0]; return { id: w.id, y: E.node(P(), w.a).y }; });
  await page.evaluate(id => { sel = { t: 'wall', id }; draw(); }, w.id);
  await page.keyboard.press('ArrowDown');
  const y1 = await page.evaluate(id => E.node(P(), P().walls.find(x => x.id === id).a).y, w.id);
  expect(y1).toBeCloseTo(w.y + 5, 5); // 0.25 ft at 20 per ft
  await page.keyboard.press('Shift+ArrowDown');
  expect(await page.evaluate(id => E.node(P(), P().walls.find(x => x.id === id).a).y, w.id)).toBeCloseTo(w.y + 25, 5);
  const d = await page.evaluate(() => { const o = D.openings.find(x => x.type === 'door'); sel = { t: 'op', id: o.id }; draw(); return { id: o.id, t: o.t }; });
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(id => D.openings.find(o => o.id === id).t, d.id)).toBeCloseTo(d.t + 0.01, 5);
  await page.keyboard.press('Delete');
  expect(await page.evaluate(id => D.openings.some(o => o.id === id), d.id)).toBe(false);
  await page.evaluate(id => { sel = { t: 'wall', id }; draw(); }, w.id);
  await page.keyboard.press('Delete');
  expect(await page.evaluate(id => P().walls.some(x => x.id === id), w.id)).toBe(false);
});

test('the 8 pixel threshold: 7 px does not move an item, 9 px does', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const it = await page.evaluate(() => ({ x: D.items[0].x, id: D.items[0].id, y: D.items[0].y }));
  const from = await screenOf(page, it);
  await pointerDrag(page, 'mouse', from, { x: from.x + 7, y: from.y }, 1);
  expect(await page.evaluate(id => D.items.find(i => i.id === id).x, it.id)).toBe(it.x);
  await pointerDrag(page, 'mouse', from, { x: from.x + 9, y: from.y }, 1);
  expect(await page.evaluate(id => D.items.find(i => i.id === id).x, it.id)).toBeGreaterThan(it.x);
});

test('an upright wall moves only left or right', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const w = await page.evaluate(() => { const w = P().walls.find(x => { const a = E.node(P(), x.a), b = E.node(P(), x.b); return a.x === b.x && !D.openings.some(o => o.wall === x.id); }); const a = E.node(P(), w.a), b = E.node(P(), w.b); return { id: w.id, ax: a.x, ay: a.y, p: { x: a.x, y: (a.y + b.y) / 2 } }; });
  const from = await screenOf(page, w.p);
  await pointerDrag(page, 'mouse', from, { x: from.x + 30, y: from.y + 40 });
  const now = await page.evaluate(id => { const a = E.node(P(), P().walls.find(x => x.id === id).a); return { x: a.x, y: a.y }; }, w.id);
  expect(now.y).toBe(w.ay); expect(now.x).toBeGreaterThan(w.ax);
});

test('pointercancel puts the plan back; Escape during a door drag puts the door back', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const snap = await page.evaluate(() => JSON.stringify(P()));
  const from = await screenOf(page, await wallPoint(page, 0, .25));
  await rawDrag(page, [from, { x: from.x, y: from.y + 30 }, { x: from.x, y: from.y + 60 }]);
  await raf2(page);
  expect(await page.evaluate(() => JSON.stringify(P())), 'the wall moved mid-drag').not.toBe(snap);
  await page.evaluate(() => svg.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, pointerType: 'mouse', isPrimary: true, bubbles: true })));
  await raf2(page);
  expect(await page.evaluate(() => JSON.stringify(P()))).toBe(snap);
  const d = await page.evaluate(() => { const o = D.openings.find(x => x.type === 'door'); return { id: o.id, t: o.t, q: E.openingPoint(P(), o) }; });
  const q = await screenOf(page, d.q);
  await rawDrag(page, [q, { x: q.x + 20, y: q.y }, { x: q.x + 50, y: q.y }]);
  await raf2(page);
  expect(await page.evaluate(id => D.openings.find(o => o.id === id).t, d.id)).not.toBe(d.t); // moved mid-drag
  await page.keyboard.press('Escape'); await raf2(page);
  expect(await page.evaluate(id => D.openings.find(o => o.id === id).t, d.id)).toBe(d.t);
});

test('the Undo button in the edit bar undoes an edit; deleting a window and a door works', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const n = await page.evaluate(() => D.openings.length);
  await page.evaluate(() => { const o = D.openings.find(x => x.type === 'window'); sel = { t: 'op', id: o.id }; draw(); });
  await page.locator('#tools button[data-edel]').click();
  expect(await page.evaluate(() => D.openings.filter(o => o.type === 'window').length)).toBe(0);
  await page.locator('#tools button[data-eundo]').click();
  expect(await page.evaluate(() => D.openings.length)).toBe(n);
  await page.evaluate(() => { const o = D.openings.find(x => x.type === 'door'); sel = { t: 'op', id: o.id }; draw(); });
  await page.locator('#tools button[data-edel]').click();
  expect(await page.evaluate(() => D.openings.filter(o => o.type === 'door').length)).toBe(0);
});

test('the real Download button writes a file that opens again with the same plan and About details', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { D.info.date = '2026-03-15'; go(9); });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#side button[data-download]').click()]);
  const text = require('fs').readFileSync(await dl.path(), 'utf8');
  const back = await page.evaluate(async t => { const before = JSON.stringify(P()); D = fresh(); await openFile({ text: async () => t }); return { same: JSON.stringify(P()) === before, date: D.info.date, client: D.info.client }; }, text);
  expect(back).toEqual({ same: true, date: '2026-03-15', client: 'Test Client' });
});

// ---- third audit of PR 52 ----
test('a wall shorter than the touch reach is not deleted by a drop (its own ends never join)', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => { const p = P(); p.nodes.push({ id: 1, x: 0, y: 0 }, { id: 2, x: 4, y: 0 }); p.walls.push({ id: 3, a: 1, b: 2 }); p.next = 4; });
  const walls = await page.evaluate(() => { editDrop({ edit: 'wall', wall: 3, na: 1, nb: 2 }); return P().walls.length; });
  expect(walls).toBe(1);
});

test('with Edit plan off, a wall chain can be ended by a Finish wall button on step 2', async ({ page }) => {
  await page.goto('/index.html'); await page.evaluate(() => go(1));
  expect(await page.evaluate(() => editing)).toBe(false);
  const box = await page.locator('#board').boundingBox();
  await page.mouse.click(box.x + box.width * .3, box.y + box.height * .4);
  await expect(page.locator('#side button[data-finish]')).toBeVisible();
  await page.locator('#side button[data-finish]').click();
  expect(await page.evaluate(() => start)).toBeNull();
  await expect(page.locator('#side button[data-finish]')).toHaveCount(0);
});

test('the page saves when it is hidden or closed', async ({ page }) => {
  await page.goto('/index.html');
  for (const ev of ['visibilitychange', 'pagehide']) {
    await page.evaluate(([ev]) => {
      localStorage.removeItem(KEY); D.info.client = 'Saved by ' + ev; // changed in memory only, not saved
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      dispatchEvent(new Event(ev === 'pagehide' ? 'pagehide' : 'visibilitychange'));
      document.dispatchEvent(new Event('visibilitychange'));
    }, [ev]);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem(KEY)).info.client)).toBe('Saved by ' + ev);
  }
});

// 1.2.1 (CHG-VDRW-20261223-001, owner rule V1: phones only): the keys belong to the laptop screen (laptop.js), which is no longer loaded.
// The test is kept, skipped, for the day the laptop screen comes back.
test.skip('keys do nothing to a wall or door while Before is protected, and say why [skipped since 1.2.1: laptop keys, laptop.js is not loaded (owner rule V1, phones only)]', async ({ page }) => {
  await loadGolden(page); await lockIt(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const snap = await page.evaluate(() => JSON.stringify([P(), D.openings]));
  await page.evaluate(() => { sel = { t: 'wall', id: P().walls[0].id }; draw(); });
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Delete');
  await page.evaluate(() => { sel = { t: 'op', id: D.openings[0].id }; draw(); });
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Delete');
  expect(await page.evaluate(() => JSON.stringify([P(), D.openings]))).toBe(snap);
  await expect(page.locator('#toast')).toContainText('Before is protected');
});

test('opening a plan does not show "Centre moved, re-confirm?"', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { const d = JSON.parse(JSON.stringify(D)); d.plan.nodes.forEach(n => { n.x += 300; }); loadDrawing(d); });
  await expect(page.locator('#centreNote')).toBeHidden();
});

// ---- fourth audit of PR 52 ----
const strip = (page) => page.evaluate(() => { // four corners, a short neighbour wall with a door
  const p = P(); p.nodes.length = 0; p.walls.length = 0; D.openings.length = 0;
  p.nodes.push({ id: 1, x: 0, y: 0 }, { id: 2, x: 30, y: 0 }, { id: 3, x: 30, y: 200 }, { id: 4, x: 0, y: 200 });
  p.walls.push({ id: 5, a: 1, b: 2 }, { id: 6, a: 2, b: 3 }, { id: 7, a: 3, b: 4 }, { id: 8, a: 4, b: 1 }); p.next = 10;
  D.openings.push({ id: 11, type: 'door', no: 1, wall: 5, t: .5, width: 3, height: 7, main: false });
});

test('a corner dropped next to a neighbour corner never deletes the wall between them or its door', async ({ page }) => {
  await page.goto('/index.html'); await strip(page); await page.evaluate(() => { go(1); tool = 'move'; fit(); });
  const from = await screenOf(page, { x: 0, y: 0 }), to = await screenOf(page, { x: 28, y: 0 });
  await pointerDrag(page, 'mouse', from, to);
  expect(await page.evaluate(() => [P().walls.length, D.openings.length])).toEqual([4, 1]);
  await expect(page.locator('#toast')).toContainText('too close to join');
  // zoomed far out, where the touch reach is hundreds of plan units, the same drop is still safe
  await page.evaluate(() => { view.w = 8000; draw(); const a = E.node(P(), 1); a.x = 28; safeMerge(1); });
  expect(await page.evaluate(() => [P().walls.length, D.openings.length])).toEqual([4, 1]);
});

test('a dragged wall dropped near a neighbouring corner does not delete other walls or doors', async ({ page }) => {
  await page.goto('/index.html'); await strip(page); await page.evaluate(() => { go(3); fit(); });
  await page.locator('#tools button[data-edit]').click();
  const r = await page.evaluate(() => { const p = P(); E.node(p, 3).x = 28; E.node(p, 4).x = -2; editDrop({ edit: 'wall', wall: 7, na: 3, nb: 4 }); return [p.walls.length, D.openings.length]; });
  expect(r).toEqual([4, 1]);
});

test('the corner nearest to the press is grabbed, and zoomed far out a press far from any corner pans', async ({ page }) => {
  await page.goto('/index.html'); await strip(page);
  await page.evaluate(() => { P().nodes.push({ id: 20, x: 10, y: 0 }); P().walls.push({ id: 21, a: 2, b: 20 }); go(1); tool = 'move'; fit(); });
  const from = await screenOf(page, { x: 9, y: 0 });
  await pointerDrag(page, 'mouse', from, { x: from.x, y: from.y + 40 });
  expect(await page.evaluate(() => [E.node(P(), 20).y > 5, E.node(P(), 1).y])).toEqual([true, 0]);
  await page.evaluate(() => { view = { x: -2000, y: -2000, w: 8000 }; draw(); });
  const far = await screenOf(page, { x: 200, y: 0 }); // 170 plan units from the nearest corner: beyond 3 ft (60)
  const before = await page.evaluate(() => JSON.stringify(P()));
  await pointerDrag(page, 'mouse', far, { x: far.x + 20, y: far.y + 20 });
  expect(await page.evaluate(() => JSON.stringify(P()))).toBe(before);
});

test('deleting a wall with doors says so; the note stays while unconfirmed; Back and Next switch Edit plan off', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const from = await screenOf(page, await wallPoint(page, 0, .25));
  await pointerDrag(page, 'mouse', from, { x: from.x, y: from.y + 60 });
  await expect(page.locator('#centreNote')).toBeVisible();
  const from2 = await screenOf(page, await wallPoint(page, 0, .25));
  await pointerDrag(page, 'mouse', from2, { x: from2.x, y: from2.y + 30 });
  await expect(page.locator('#centreNote'), 'still shown after another edit').toBeVisible();
  await page.evaluate(() => { sel = { t: 'wall', id: D.openings.find(o => o.type === 'door').wall }; draw(); });
  await page.locator('#tools button[data-edel]').click();
  await expect(page.locator('#toast')).toContainText('Undo brings them back');
  await page.locator('#next').click();
  expect(await page.evaluate(() => editing)).toBe(false);
  await page.locator('#tools button[data-edit]').click(); await page.locator('#back').click();
  expect(await page.evaluate(() => editing)).toBe(false);
});

test('hiding the page in the middle of a drag keeps the plan as it was before the drag', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const snap = await page.evaluate(() => JSON.stringify(P()));
  const from = await screenOf(page, await wallPoint(page, 0, .25));
  await rawDrag(page, [from, { x: from.x, y: from.y + 30 }, { x: from.x, y: from.y + 60 }]);
  await raf2(page);
  const saved = await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); return JSON.stringify(JSON.parse(localStorage.getItem(KEY)).plan); });
  expect(saved).toBe(snap);
});

// ---- owner-confirmed items (coordinator recommendations O3, O6, O8, and the Edit bar tools) ----
test('corner dots show on step 3 (Rooms and openings) without Edit plan, as the design asks', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(2));
  expect(await page.evaluate(() => editing)).toBe(false);
  const dots = await page.evaluate(() => (document.querySelector('#board').innerHTML.match(/fill="#0e7c6e"/g) || []).length);
  expect(dots).toBeGreaterThanOrEqual(await page.evaluate(() => P().nodes.length));
});

// 1.2.1 (CHG-VDRW-20261223-001, owner rule V1: phones only): the keys belong to the laptop screen (laptop.js), which is no longer loaded.
// The test is kept, skipped, for the day the laptop screen comes back.
test.skip('a corner can be selected by a tap and nudged with the arrow keys; Delete leaves it; protected under Before [skipped since 1.2.1: laptop keys, laptop.js is not loaded (owner rule V1, phones only)]', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const n = await page.evaluate(() => ({ id: P().nodes[0].id, x: P().nodes[0].x, y: P().nodes[0].y }));
  const at = await screenOf(page, n);
  await page.mouse.click(at.x, at.y);
  expect(await page.evaluate(() => sel)).toEqual({ t: 'node', id: n.id });
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(id => E.node(P(), id).x, n.id)).toBeCloseTo(n.x + 5, 5);
  const count = await page.evaluate(() => P().nodes.length);
  await page.keyboard.press('Delete');
  expect(await page.evaluate(() => P().nodes.length)).toBe(count);
  await lockIt(page);
  await page.evaluate(id => { sel = { t: 'node', id }; draw(); }, n.id);
  const x1 = await page.evaluate(id => E.node(P(), id).x, n.id);
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(id => E.node(P(), id).x, n.id)).toBe(x1);
});

// 1.2.1: the phone part of the skipped test above: a corner is selected by a tap in Edit plan.
test('a corner can be selected by a tap in Edit plan, and the panel says to drag it (no arrow keys)', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const n = await page.evaluate(() => ({ id: P().nodes[0].id, x: P().nodes[0].x, y: P().nodes[0].y }));
  const at = await screenOf(page, n);
  await page.mouse.click(at.x, at.y);
  expect(await page.evaluate(() => sel)).toEqual({ t: 'node', id: n.id });
  // 1.2.1 audit round: the panel no longer mentions arrow keys (there are none on the phone screen)
  await expect(page.locator('#side')).toContainText('Drag it to move it.');
  await expect(page.locator('#side')).not.toContainText('arrow keys');
});

test('Upload stays in the tool bar on the Trace walls step while Edit plan is on', async ({ page }) => {
  await page.goto('/index.html'); await page.evaluate(() => go(1));
  await page.locator('#tools button[data-edit]').click();
  await expect(page.locator('#tools input[data-upload]')).toHaveCount(1);
});

test('a plan read from a picture does not replace a protected Before', async ({ page }) => {
  await loadGolden(page); await lockIt(page);
  const snap = await page.evaluate(() => JSON.stringify(P()));
  await page.evaluate(() => { const d = JSON.parse(JSON.stringify(D)); d.plan.nodes.forEach(n => { n.x += 300; }); loadDrawing(d); });
  expect(await page.evaluate(() => JSON.stringify(P()))).toBe(snap);
  await expect(page.locator('#toast')).toContainText('Before is protected');
});

// ---- fifth audit of PR 52 ----
const GOLDEN = require('path').join(__dirname, 'fixtures', 'golden-plan.draw');
const otherPlan = page => page.evaluate(() => { D = fresh(); addWall({ x: 0, y: 0 }, { x: 100, y: 0 }); return JSON.stringify(P()); });

test('opening a .draw file asks first, keeps one undo step, and Undo brings the old drawing back', async ({ page }) => {
  await page.goto('/index.html');
  const old = await otherPlan(page);
  let asked = 0; page.on('dialog', d => { asked++; d.accept(); });
  await page.evaluate(() => go(9));
  await page.locator('#side input[data-open]').setInputFiles(GOLDEN);
  await expect.poll(() => page.evaluate(() => D.info.client)).toBe('Test Client');
  expect(asked).toBe(1);
  expect(await page.evaluate(() => past.length)).toBe(1);
  await page.locator('#undo').click(); // Undo after an open always goes through the photo-aware path, so wait for it
  await expect.poll(() => page.evaluate(() => JSON.stringify(P()))).toBe(old);
});

test('declining the question leaves the drawing as it was', async ({ page }) => {
  await page.goto('/index.html');
  const old = await otherPlan(page);
  page.on('dialog', d => d.dismiss());
  await page.evaluate(() => go(9));
  await page.locator('#side input[data-open]').setInputFiles(GOLDEN);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => JSON.stringify(P()))).toBe(old);
});

test('under Before protection neither "Open a drawing" nor the Edit-bar Upload replaces the drawing', async ({ page }) => {
  await loadGolden(page); await lockIt(page);
  page.on('dialog', d => d.accept());
  const snap = await page.evaluate(() => JSON.stringify(P()));
  await page.evaluate(() => { D.info.client = 'Still me'; go(9); });
  await page.locator('#side input[data-open]').setInputFiles(GOLDEN);
  await expect(page.locator('#toast')).toContainText('Before is protected');
  expect(await page.evaluate(() => D.info.client)).toBe('Still me');
  await page.evaluate(() => go(1)); await page.locator('#tools button[data-edit]').click();
  await page.locator('#tools input[data-upload]').setInputFiles(GOLDEN);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => D.info.client)).toBe('Still me');
  expect(await page.evaluate(() => JSON.stringify(P()))).toBe(snap);
});

test('dragging a corner under Before protection in Edit plan is refused', async ({ page }) => {
  await loadGolden(page); await lockIt(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const snap = await page.evaluate(() => JSON.stringify(P()));
  const c = await screenOf(page, await page.evaluate(() => P().nodes[0]));
  await pointerDrag(page, 'mouse', c, { x: c.x + 40, y: c.y + 40 });
  expect(await page.evaluate(() => JSON.stringify(P()))).toBe(snap);
  await expect(page.locator('#toast')).toContainText('Before is protected');
});

test('the Hide photo button in the Edit bar hides and shows the traced picture', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => { D.photo = { src: 'data:image/png;base64,iVBORw0KGgo=', w: 100, h: 100 }; go(1); });
  await page.locator('#tools button[data-edit]').click();
  const hide = page.locator('#tools button[data-hidephoto]');
  await expect(hide).toHaveText('Hide photo');
  await hide.click();
  expect(await page.evaluate(() => showPhoto)).toBe(false);
  await expect(page.locator('#tools button[data-hidephoto]')).toHaveText('Show photo');
});

test('items are not drawn and cannot be moved on steps 1 and 2 when Edit plan is off', async ({ page }) => {
  await loadGolden(page);
  for (const n of [0, 1]) {
    await page.evaluate(s => go(s), n);
    expect(await page.evaluate(() => editing)).toBe(false);
    expect(await page.evaluate(() => document.querySelector('#board').innerHTML.includes('>O1<'))).toBe(false);
    const it = await page.evaluate(() => ({ x: D.items[0].x, y: D.items[0].y }));
    const from = await screenOf(page, it);
    await pointerDrag(page, 'mouse', from, { x: from.x + 40, y: from.y + 20 });
    expect(await page.evaluate(() => [D.items[0].x, D.items[0].y])).toEqual([it.x, it.y]);
  }
});

test('About sheet: modal, focus stays inside and comes back; the centre note is a live status; the Edit label does not repeat its state', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('#centreNote')).toHaveAttribute('aria-live', 'polite');
  await page.locator('#aboutBtn').focus();
  await page.locator('#aboutBtn').click();
  await expect(page.locator('#aboutBox [role=dialog]')).toHaveAttribute('aria-modal', 'true');
  for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => document.querySelector('#aboutBox').contains(document.activeElement)), 'focus inside after Tab ' + i).toBe(true); }
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.activeElement.id)).toBe('aboutBtn');
  await page.evaluate(() => go(1)); /* 1.3.0: the empty first screen shows no tool bar */
  await page.locator('#tools button[data-edit]').click();
  await expect(page.locator('#tools button[data-edit]')).toHaveText('✎ Edit plan');
  await expect(page.locator('#tools button[data-edit]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#aboutBtn').click();
  await expect(page.locator('#aboutBox button[data-about="skip"]')).toContainText('Close');
});

// ---- sixth audit of PR 52 ----
for (const [name, setup] of [
  ['another floor is drawn but this floor is empty', () => { D.floors = [{ fid: 'f2', plan: { next: 5, nodes: [{ id: 1, x: 0, y: 0 }, { id: 2, x: 9, y: 0 }], walls: [{ id: 3, a: 1, b: 2 }], names: [] }, floor: '1st' }]; }],
  ['only a traced picture is on the drawing', () => { D.photo = { src: 'data:image/png;base64,iVBORw0KGgo=', w: 10, h: 10 }; }],
  ['only the About details are filled in', () => { D.info.client = 'Only Me'; }],
  ['only stored photos exist', async () => { await photoStore.apply(replaceOps([{ id: 'p1', floor: 'f1', stage: 'before', at: 'w1', src: 'data:image/png;base64,iVBORw0KGgo=' }]), { recover: true }); }],
]) {
  test(`opening a .draw file asks first when ${name}`, async ({ page }) => {
    await page.goto('/index.html');
    await page.evaluate(setup);
    let asked = 0; page.on('dialog', d => { asked++; d.dismiss(); });
    const before = await page.evaluate(() => JSON.stringify({ f: D.floors, p: D.photo, i: D.info, n: photos.length }));
    await page.evaluate(() => go(9));
    await page.locator('#side input[data-open]').setInputFiles(GOLDEN);
    await expect.poll(() => asked).toBe(1);
    expect(await page.evaluate(() => JSON.stringify({ f: D.floors, p: D.photo, i: D.info, n: photos.length }))).toBe(before);
  });
}

test('a "Centre moved" note never comes back with an old distance after Confirm centre', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const from = await screenOf(page, await wallPoint(page, 0, .25));
  await pointerDrag(page, 'mouse', from, { x: from.x, y: from.y + 60 });
  await expect(page.locator('#centreNote')).toContainText(/by \d+'/);
  await page.evaluate(() => go(4));                    // step 5: Centre
  await page.locator('#side button[data-confirm]').click();
  expect(await page.evaluate(() => D.confirmed)).toBe(true);
  expect(await page.evaluate(() => centreNotice)).toBe(false);
  await page.evaluate(() => change(() => { P().nodes[0].x += 0.001; })); // clears "confirmed" but the centre did not really move
  expect(await page.evaluate(() => D.confirmed)).toBe(false);
  await expect(page.locator('#centreNote'), 'the old distance must not come back').toBeHidden();
});

test('focus returns to the Report-step About button after the sheet closes, even though the panel was rebuilt', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => { [[0, 0, 300, 0], [300, 0, 300, 300], [300, 300, 0, 300], [0, 300, 0, 0]].forEach(([a, b, c, d]) => addWall({ x: a, y: b }, { x: c, y: d })); go(9); });
  await page.locator('#side button[data-about="open"]').click();
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => !!document.activeElement.closest('[data-about="open"]') && !document.querySelector('#aboutBox').contains(document.activeElement))).toBe(true);
});

test('Upload (Details step, Trace walls step, Edit bar) is a real button: Enter and Space each open exactly ONE file chooser; focus stays on a bar control after it redraws', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => { // count every time a file chooser is asked for (the hidden input's click)
    window.__pickers = 0; const orig = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function () { if (this.type === 'file') window.__pickers++; return orig.apply(this, arguments); };
  });
  const press = async (locator, key) => { await page.evaluate(() => { window.__pickers = 0; }); await locator.focus(); await page.keyboard.press(key); return page.evaluate(() => window.__pickers); };
  await page.evaluate(() => go(0));
  for (const n of [0, 1, 2]) for (const key of ['Enter', 'Space']) expect(await press(page.locator('#side button.bigpick').nth(n), key), `Start screen button ${n + 1}, ${key}`).toBe(1);
  await page.evaluate(() => go(1));
  for (const key of ['Enter', 'Space']) expect(await press(page.locator('#tools button[data-pickfile]'), key), `Trace walls step, ${key}`).toBe(1);
  await page.locator('#tools button[data-edit]').click();
  for (const key of ['Enter', 'Space']) expect(await press(page.locator('#tools button[data-pickfile]'), key), `Edit bar, ${key}`).toBe(1);
  await page.locator('#tools button[data-etool="wall"]').focus();
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => document.activeElement.dataset.etool)).toBe('wall');
});

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const fileOf = (drawing, photos) => ({ name: 'x.draw', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ drawing, photos })) });
const goldenDrawing = () => JSON.parse(require('fs').readFileSync(GOLDEN, 'utf8')).drawing;
const putPhotos = (page, list) => page.evaluate(async l => { await photoStore.apply(replaceOps(l), { recover: true }); }, list);
const downloaded = async page => { const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#side button[data-download]').click()]); return JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8')); };

test('the open-a-drawing question mentions photos only when there are some, and says Undo brings them back', async ({ page }) => {
  await page.goto('/index.html');
  await otherPlan(page);
  const texts = []; page.on('dialog', d => { texts.push(d.message()); d.dismiss(); });
  await page.evaluate(() => go(9));
  await page.locator('#side input[data-open]').setInputFiles(GOLDEN);
  await expect.poll(() => texts.length).toBe(1);
  expect(texts[0]).not.toContain('photos');
  await putPhotos(page, [{ id: 'a1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  await page.locator('#side input[data-open]').setInputFiles({ name: 'second.draw', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ drawing: goldenDrawing(), photos: [] })) });
  await expect.poll(() => texts.length).toBe(2);
  expect(texts[1]).toContain('with its stored photos'); expect(texts[1]).toContain('Undo brings the previous drawing back with its photos');
});

test('open then Undo gives back the original drawing AND its photos (screen, database and downloaded file); Redo brings the opened ones', async ({ page }) => {
  await page.goto('/index.html');
  const old = await otherPlan(page);
  await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  await page.evaluate(() => go(9));
  const originalFile = await downloaded(page);
  page.on('dialog', d => d.accept());
  await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), [{ id: 'new1', floor: 'f1', stage: 'before', at: 'w2', src: PNG }, { id: 'new2', floor: 'f1', stage: 'before', at: 'w3', src: PNG }]));
  await expect.poll(() => page.evaluate(() => photos.map(p => p.id).join())).toBe('new1,new2');
  await page.locator('#undo').click();
  await expect.poll(() => page.evaluate(() => photos.map(p => p.id).join())).toBe('orig1');
  expect(await page.evaluate(() => JSON.stringify(P()))).toBe(old);
  const db = await page.evaluate(async () => (await store('readonly', s => s.getAll())).map(p => p.id).join());
  expect(db).toBe('orig1');
  const again = await downloaded(page);
  expect(again.photos).toEqual(originalFile.photos); expect(again.drawing.plan).toEqual(originalFile.drawing.plan);
  await page.locator('#redo').click();
  await expect.poll(() => page.evaluate(() => photos.map(p => p.id).join())).toBe('new1,new2');
});

test('a file with a bad photo entry changes nothing: drawing, photos and undo list stay, and an error is shown', async ({ page }) => {
  await page.goto('/index.html');
  const old = await otherPlan(page);
  await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  let asked = 0; page.on('dialog', d => { asked++; d.accept(); });
  const pastBefore = await page.evaluate(() => past.length);
  await page.evaluate(() => go(9));
  for (const bad of [[{ id: 'ok', src: PNG }, { src: PNG }], [{ id: 'x', src: 'not an image' }], ['text'], [null]]) {
    await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), bad));
    await expect(page.locator('#toast')).toContainText('not a Vastu Draw drawing');
    expect(await page.evaluate(() => JSON.stringify(P()))).toBe(old);
    expect(await page.evaluate(() => photos.map(p => p.id).join())).toBe('orig1');
    expect(await page.evaluate(async () => (await store('readonly', s => s.getAll())).map(p => p.id).join())).toBe('orig1');
    expect(await page.evaluate(() => past.length)).toBe(pastBefore);
    await page.evaluate(() => { document.querySelector('#toast').hidden = true; });
  }
  expect(asked, 'no question is asked for a file that cannot be opened').toBe(0);
});

test('swapping photos is one transaction: if one entry is refused by the database, the old photos stay', async ({ page }) => {
  await page.goto('/index.html');
  await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  const rejected = await page.evaluate(async png => { try { await photoStore.apply([{ op: 'put', row: { id: 'good', src: png } }, { op: 'put', row: { noId: true } }]); return 'accepted'; } catch (e) { return e.name; } }, PNG);
  expect(rejected, 'the database refused the entry that has no id').toBe('DataError');
  expect(await page.evaluate(async () => (await store('readonly', s => s.getAll())).map(p => p.id).join())).toBe('orig1');
});

test('About form boxes have accessible names (labels tied to the boxes), in the sheet and in the Details panel at the same time', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => go(9));
  await page.locator('#aboutBtn').click();
  for (const name of ['Client name', 'House / flat number', 'Property type', 'Date', 'Astrologer / Vastu expert']) {
    await expect(page.locator('#aboutBox').getByLabel(name), `sheet: ${name}`).toHaveCount(1);
    await expect(page.locator('#side').getByLabel(name === 'Property type' ? 'Property' : name, { exact: true }), `panel: ${name}`).toHaveCount(1);
  }
  const ids = await page.evaluate(() => [...document.querySelectorAll('[id]')].map(e => e.id)); expect(new Set(ids).size).toBe(ids.length);
});

test('the picture-import warning on its last screen is shown for a drawing that has only a traced picture', async ({ page }) => {
  await page.goto('/index.html');
  expect(await page.evaluate(() => PlanReader.replaceNote())).toBe('');
  await page.evaluate(() => { D.photo = { src: 'data:image/png;base64,iVBORw0KGgo=', w: 10, h: 10 }; });
  expect(await page.evaluate(() => PlanReader.replaceNote())).toContain('Your present drawing will be replaced');
});

// ---- eighth audit of PR 52 (owner: fix all three) ----
const failDb = (page, what) => page.evaluate(w => { // make the browser database refuse (as a full disk would)
  window.__orig = window.__orig || {};
  const proto = IDBObjectStore.prototype; window.__orig[w] = proto[w];
  proto[w] = function () { throw new DOMException('no room', 'QuotaExceededError'); };
}, what);
const fixDb = (page, what) => page.evaluate(w => { IDBObjectStore.prototype[w] = window.__orig[w]; }, what);
const state = page => page.evaluate(async () => JSON.stringify({ plan: P(), info: D.info, photos: photos.map(p => p.id), db: (await store('readonly', s => s.getAll())).map(p => p.id), past: past.length, future: future.length }));

test('a photo row that the app could not use is refused before anything changes (no place, svg picture, bad floor or stage)', async ({ page }) => {
  await page.goto('/index.html');
  await otherPlan(page); await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  page.on('dialog', d => d.accept());
  await page.evaluate(() => go(9));
  const before = await state(page);
  const ok = { id: 'n', floor: 'f1', stage: 'before', at: 'w1', src: PNG };
  const SVG = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=';
  const bad = [{ ...ok, at: undefined }, { ...ok, at: 5 }, { ...ok, src: SVG }, { ...ok, floor: '<b>' }, { ...ok, stage: 'during' }];
  for (const row of bad) {
    await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), [row]));
    await expect(page.locator('#toast')).toContainText('not a Vastu Draw drawing');
    expect(await state(page)).toBe(before);
    await page.evaluate(() => { document.querySelector('#toast').hidden = true; });
  }
});

test('a drawing that is not complete (no corners, a wall to a missing corner, an item without a place, a missing list) is refused and nothing changes', async ({ page }) => {
  await page.goto('/index.html');
  await otherPlan(page);
  page.on('dialog', d => d.accept());
  await page.evaluate(() => go(9));
  const before = await state(page);
  const mk = f => { const d = goldenDrawing(); f(d); return d; };
  const bad = [mk(d => { delete d.plan.nodes; }), mk(d => { d.plan.walls[0].a = 9999; }), mk(d => { delete d.items[0].x; }), mk(d => { d.openings = 'x'; }), mk(d => { d.floors = [{ plan: {} }]; }), mk(d => { d.info = []; }), mk(d => { d.info = { readings: 5 }; }), mk(d => { d.info.readingsOut = 'x'; }), mk(d => { d.plan.walls[0].b = d.plan.walls[0].a; }), mk(d => { d.openings[0].wall = 424242; }), mk(d => { d.openings[0].t = 2; }), mk(d => { d.perFt = 1e9; }), mk(d => { d.floors = [{ plan: d.plan, openings: [], items: [] }]; }), mk(d => { d.items[0].face = 9; }), mk(d => { d.items[0].face = 1.5; }), mk(d => { d.items[0].face = -1; }), mk(d => { d.info.readings = [true, false, true]; }), mk(d => { d.info.readingsOut = [null]; }), mk(d => { d.printed = 5; })];
  for (const d of bad) {
    await page.locator('#side input[data-open]').setInputFiles(fileOf(d, []));
    await expect(page.locator('#toast')).toContainText('not a Vastu Draw drawing');
    expect(await state(page)).toBe(before);
    await page.evaluate(() => { const t = document.querySelector('#toast'); t.hidden = true; t.textContent = ''; }); // clear it so an old message cannot satisfy the next check
  }
});

test('when the browser database refuses the photo swap while opening, the drawing is untouched and the real reason is shown', async ({ page }) => {
  await page.goto('/index.html');
  await otherPlan(page); await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  page.on('dialog', d => d.accept());
  await page.evaluate(() => go(9));
  const before = await state(page);
  await failDb(page, 'clear');
  await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), [{ id: 'n1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]));
  await expect(page.locator('#toast')).toContainText('no room left');
  await expect(page.locator('#toast')).not.toContainText('not a Vastu Draw drawing');
  expect(await state(page)).toBe(before);
  await fixDb(page, 'clear');
});

test('when reading the photos back fails after the swap, everything is put back', async ({ page }) => {
  await page.goto('/index.html');
  await otherPlan(page); await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  page.on('dialog', d => d.accept());
  await page.evaluate(() => go(9));
  const before = await state(page);
  await failDb(page, 'getAll');
  await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), [{ id: 'n1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]));
  await expect(page.locator('#toast')).toContainText('Nothing was changed');
  await fixDb(page, 'getAll');
  expect(await state(page)).toBe(before);
});

test('Undo across an opened drawing is all-or-nothing: if the photos cannot be restored, the drawing, lists and photos stay as they were', async ({ page }) => {
  await page.goto('/index.html');
  await otherPlan(page); await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  page.on('dialog', d => d.accept());
  await page.evaluate(() => go(9));
  await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), [{ id: 'n1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]));
  await expect.poll(() => page.evaluate(() => photos.map(p => p.id).join())).toBe('n1');
  const opened = await state(page), savedBefore = await page.evaluate(() => localStorage.getItem(KEY));
  await failDb(page, 'clear');
  await page.locator('#undo').click();
  await expect(page.locator('#toast')).toContainText('no room left');
  expect(await state(page)).toBe(opened);
  expect(await page.evaluate(() => localStorage.getItem(KEY))).toBe(savedBefore);
  await fixDb(page, 'clear');
  await page.locator('#undo').click();
  await expect.poll(() => page.evaluate(() => photos.map(p => p.id).join())).toBe('orig1');
});

test('New drawing forgets the photos kept for Undo', async ({ page }) => {
  await page.goto('/index.html');
  await otherPlan(page); await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  page.on('dialog', d => d.accept());
  await page.evaluate(() => go(9));
  await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), []));
  await expect.poll(() => page.evaluate(() => photoAt.size)).toBe(1);
  await page.locator('#side button[data-new]').click();
  await expect.poll(() => page.evaluate(() => photoAt.size)).toBe(0);
});

test('a file with an empty info block opens with the usual start values, and every step then shows without an error', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/index.html');
  const d = goldenDrawing(); d.info = {};
  await page.evaluate(() => go(9));
  await page.locator('#side input[data-open]').setInputFiles(fileOf(d, []));
  await expect.poll(() => page.evaluate(() => D.info.readings.length)).toBe(3);
  for (let n = 0; n < 10; n++) await page.evaluate(s => go(s), n);
  expect(errors).toEqual([]);
});

test('after a failed read of the stored photos at start-up, opening a drawing still sees them, warns, and Undo brings them back', async ({ page }) => {
  await page.addInitScript(() => {
    const o = IDBObjectStore.prototype.getAll;
    IDBObjectStore.prototype.getAll = function () { if (sessionStorage.getItem('failRead')) throw new DOMException('read failed', 'UnknownError'); return o.apply(this, arguments); };
  });
  await page.goto('/index.html');
  await otherPlan(page); await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  await page.evaluate(() => sessionStorage.setItem('failRead', '1'));
  await page.reload();
  await expect.poll(() => page.evaluate(() => photoReads >= 1 && photosTrusted === false)).toBe(true); // the start-up read has finished AND failed (photosTrusted alone starts false)
  await page.evaluate(() => sessionStorage.removeItem('failRead')); // the database works again, but memory was never filled
  expect(await page.evaluate(() => photos.length), 'memory shows none after the failed start-up read').toBe(0);
  let asked = ''; page.on('dialog', d => { asked = d.message(); d.accept(); });
  await page.evaluate(() => go(9));
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 150))))); // let the panel settle so the file box is not rebuilt under the file
  await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), []));
  try { await expect.poll(() => page.evaluate(() => D.info.client)).toBe('Test Client'); }
  catch (e) { console.log('TOAST AT FAILURE:', await page.locator('#toast').innerText().catch(() => '?'), '| trusted', await page.evaluate(() => [photosTrusted, photosBlocked, photoBusy])); throw e; }
  expect(asked, 'the question knows about the stored photos').toContain('with its stored photos');
  await page.locator('#undo').click();
  await expect.poll(() => page.evaluate(async () => (await store('readonly', s => s.getAll())).map(p => p.id).join())).toBe('orig1');
});

test('when every read of the photo database fails, opening a drawing changes nothing, not even the stored photos', async ({ page }) => {
  await page.goto('/index.html');
  await otherPlan(page); await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  page.on('dialog', d => d.accept());
  await page.evaluate(() => go(9));
  const before = await state(page);
  await failDb(page, 'getAll');
  await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), [{ id: 'n1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]));
  await expect(page.locator('#toast')).toContainText('Nothing was changed');
  await fixDb(page, 'getAll');
  expect(await state(page), 'drawing, memory, stored photos and lists are as they were').toBe(before);
});

// ---- eleventh audit of PR 52: photo writes are one transaction; a failed put-back is reported and blocks more writes ----
// a step after the photo swap fails once: save() is called inside that part of Open and of Undo, and by nothing stray in between
const boomOnce = page => page.evaluate(() => { const o = window.save; window.__boom = true; window.save = function () { if (window.__boom) { window.__boom = false; throw new Error('boom'); } return o.apply(this, arguments); }; });
const clearFailsAfter = (page, n) => page.evaluate(n => { const o = IDBObjectStore.prototype.clear; let calls = 0; IDBObjectStore.prototype.clear = function () { if (++calls > n) throw new DOMException('no room', 'QuotaExceededError'); return o.apply(this, arguments); }; }, n);
const seedTwo = async page => { await page.goto('/index.html'); const old = await otherPlan(page); await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]); page.on('dialog', d => d.accept()); await page.evaluate(() => go(9)); return old; };
const newFile = () => fileOf(goldenDrawing(), [{ id: 'n1', floor: 'f1', stage: 'before', at: 'w2', src: PNG }]);

test('after a failed read at start-up the photos are not trusted: no photo writes, no download without them, nothing deleted', async ({ page }) => {
  await page.addInitScript(() => {
    const o = IDBObjectStore.prototype.getAll;
    IDBObjectStore.prototype.getAll = function () { if (sessionStorage.getItem('failRead')) throw new DOMException('read failed', 'UnknownError'); return o.apply(this, arguments); };
  });
  await page.goto('/index.html');
  await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  await page.evaluate(() => sessionStorage.setItem('failRead', '1'));
  await page.reload();
  await expect.poll(() => page.evaluate(() => photoReads >= 1 && photosTrusted === false)).toBe(true);
  const refused = await page.evaluate(async () => { try { await photoStore.apply([{ op: 'clear' }]); return 'written'; } catch (e) { return e.userMessage; } });
  expect(refused).toContain('could not be read');
  await page.evaluate(() => go(9));
  await page.locator('#side button[data-download]').click(); // still cannot be read: no file without the photos
  await expect(page.locator('#toast')).toContainText('would be missing them');
  await page.evaluate(() => sessionStorage.removeItem('failRead'));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#side button[data-download]').click()]); // readable again: the file has the photos
  expect(JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8')).photos.map(p => p.id)).toEqual(['orig1']);
  expect(await page.evaluate(async () => (await store('readonly', s => s.getAll())).map(p => p.id).join())).toBe('orig1');
  expect(require('fs').readFileSync(require('path').join(__dirname, '..', 'sync.js'), 'utf8')).toContain('if (!photosSafe() || readOnly || pendingForeign || photoBusy) return "held";'); // and Sync.photosSafe() itself is tested below
});

test('a file without nextNo.o gets the start value and opens; every step then shows', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/index.html');
  const d = goldenDrawing(); delete d.nextNo.o;
  await page.evaluate(() => go(9));
  await page.locator('#side input[data-open]').setInputFiles(fileOf(d, []));
  await expect.poll(() => page.evaluate(() => D.info.client)).toBe('Test Client'); // the file really opened
  expect(await page.evaluate(() => D.nextNo.o)).toBe(1); // the golden plan has 3: this is the start value
  for (let n = 0; n < 10; n++) await page.evaluate(s => go(s), n);
  expect(errors).toEqual([]);
});

// ---- twelfth audit of PR 52: every photo write goes through photoStore.apply ----
const aFile = page => page.evaluate(async png => { const b = await (await fetch(png)).blob(); window.__file = new File([b], 'a.png', { type: 'image/png' }); }, PNG);
const dbIds = page => page.evaluate(async () => (await store('readonly', s => s.getAll())).map(p => p.id).join());
const failPut = page => page.evaluate(() => { const o = IDBObjectStore.prototype.put; window.__putO = o; IDBObjectStore.prototype.put = function () { throw new DOMException('no room', 'QuotaExceededError'); }; });
const fixPut = page => page.evaluate(() => { IDBObjectStore.prototype.put = window.__putO; });

test('adding a photo at a place that has one: if the new photo cannot be stored the old one stays (one transaction)', async ({ page }) => {
  await page.goto('/index.html'); await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  await aFile(page); await failPut(page);
  await page.evaluate(() => addPhoto('w1', window.__file));
  await expect(page.locator('#toast')).toContainText(/no room left|could not/);
  expect(await dbIds(page)).toBe('orig1');
  expect(await page.evaluate(() => photos.map(p => p.id).join())).toBe('orig1');
  await fixPut(page);
  await page.evaluate(() => addPhoto('w1', window.__file));
  await expect.poll(() => page.evaluate(async () => (await store('readonly', s => s.getAll())).length)).toBe(1); // replaced, not doubled
  expect(await dbIds(page)).not.toBe('orig1');
});

test('after a failed start-up read, adding a photo re-reads first and leaves exactly one photo at the place', async ({ page }) => {
  await page.addInitScript(() => { const o = IDBObjectStore.prototype.getAll; IDBObjectStore.prototype.getAll = function () { if (sessionStorage.getItem('failRead')) throw new DOMException('read failed', 'UnknownError'); return o.apply(this, arguments); }; });
  await page.goto('/index.html'); await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  await page.evaluate(() => sessionStorage.setItem('failRead', '1')); await page.reload();
  await expect.poll(() => page.evaluate(() => photoReads >= 1 && photosTrusted === false)).toBe(true);
  await page.evaluate(() => sessionStorage.removeItem('failRead')); await aFile(page);
  await page.evaluate(() => addPhoto('w1', window.__file));
  await expect.poll(() => dbIds(page)).not.toBe('orig1'); // the new photo is in
  expect(await page.evaluate(async () => (await store('readonly', s => s.getAll())).length)).toBe(1); // and the old one at that place is gone
});

test('while photo writes are blocked, adding, deleting and removing a floor are refused and say why; a reload still shows the warning', async ({ page }) => {
  await page.goto('/index.html'); await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  await page.evaluate(() => markOutOfStep());
  await aFile(page);
  await page.evaluate(() => addPhoto('w1', window.__file));
  await expect(page.locator('#toast')).toContainText('out of step');
  await page.evaluate(() => { go(8); });
  expect(await page.evaluate(async () => { try { await photoStore.apply([{ op: 'delete', id: 'orig1' }]); return 'deleted'; } catch (e) { return e.userMessage; } })).toContain('out of step');
  expect(await dbIds(page)).toBe('orig1');
  await page.evaluate(() => document.querySelector('#toast').hidden = true);
  await page.locator('#side button[data-download]').count(); // (download is on the Report step)
  await page.evaluate(() => go(9)); await page.locator('#side button[data-download]').click();
  await expect(page.locator('#toast')).toContainText('out of step');
  await page.reload();
  await expect(page.locator('#photoWarn')).toBeVisible();
  expect(await page.evaluate(() => photosBlocked)).toBe(true);
});

test('opening a drawing file from the warning puts things right: the warning goes and photo writes work again', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page);
  await page.evaluate(() => markOutOfStep()); await page.reload();
  await expect(page.locator('#photoWarn')).toBeVisible();
  page.on('dialog', d => d.accept());
  await page.locator('#photoWarn input[data-openwarn]').setInputFiles(newFile());
  await expect.poll(() => page.evaluate(() => photosBlocked)).toBe(false);
  await expect(page.locator('#photoWarn')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('vastudraw.photowarn'))).toBeNull();
  expect(await dbIds(page)).toBe('n1');
});

test('New drawing with a failing clear keeps the old drawing and saved copy and says so; a working New also clears the warning', async ({ page }) => {
  await page.goto('/index.html'); const old = await otherPlan(page);
  await page.evaluate(() => save());
  const savedBefore = await page.evaluate(() => localStorage.getItem(KEY));
  page.on('dialog', d => d.accept());
  await page.evaluate(() => go(9));
  await clearFailsAfter(page, 0);
  await page.locator('#side button[data-new]').click();
  await expect(page.locator('#toast')).toContainText(/no room left|could not/);
  expect(await page.evaluate(() => JSON.stringify(P()))).toBe(old);
  expect(await page.evaluate(() => localStorage.getItem(KEY))).toBe(savedBefore);
  await page.reload(); await page.evaluate(() => markOutOfStep()); await page.evaluate(() => go(9));
  await page.locator('#side button[data-new]').click();
  await expect.poll(() => page.evaluate(() => photosBlocked)).toBe(false);
  await expect(page.locator('#photoWarn')).toBeHidden();
});

test('removing a floor: if its photos cannot be deleted the floor stays', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page);
  await page.evaluate(() => { addFloor(false); });
  const fid = await page.evaluate(() => D.fid), floors = await page.evaluate(() => D.floors.length);
  await putPhotos(page, [{ id: 'fl1', floor: fid, stage: 'before', at: 'w1', src: PNG }]);
  page.on('dialog', d => d.accept());
  await page.evaluate(() => { const o = IDBObjectStore.prototype.delete; IDBObjectStore.prototype.delete = function () { throw new DOMException('no room', 'QuotaExceededError'); }; window.__delO = o; });
  await page.evaluate(() => removeFloor());
  await expect(page.locator('#toast')).toContainText(/no room left|could not/);
  expect(await page.evaluate(() => [D.fid, D.floors.length])).toEqual([fid, floors]);
  expect(await dbIds(page)).toBe('fl1');
});

test('the page must be fully loaded before a file is judged: a missing script is reported as such, not as a bad file', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => { window.__o = window.objectList; window.objectList = undefined; });
  page.on('dialog', d => d.accept());
  await page.evaluate(() => go(9));
  await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), []));
  await expect(page.locator('#toast')).toContainText('did not finish loading');
  await expect(page.locator('#toast')).not.toContainText('not a Vastu Draw drawing');
});

test('sync only compares photo lists when they were read and are in step', async ({ page }) => {
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => Sync.photosSafe())).toBe(true); // true once the first read of the photos has finished
  await page.evaluate(() => { photosTrusted = false; });
  expect(await page.evaluate(() => Sync.photosSafe())).toBe(false);
  await page.evaluate(() => { photosTrusted = true; photosBlocked = true; });
  expect(await page.evaluate(() => Sync.photosSafe())).toBe(false);
});

// ---- thirteenth audit of PR 52 ----
const failSave = page => page.evaluate(() => { const o = Storage.prototype.setItem; window.__setO = o; Storage.prototype.setItem = function (k, v) { if (k === 'vastudraw.app') throw new DOMException('full', 'QuotaExceededError'); return o.apply(this, arguments); }; });
const fixSave = page => page.evaluate(() => { Storage.prototype.setItem = window.__setO; });
const slowApply = (page, ms) => page.evaluate(ms => { const o = photoStore.apply; window.__applyO = o; photoStore.apply = function () { const a = arguments; return new Promise(r => setTimeout(r, ms)).then(() => o.apply(photoStore, a)); }; }, ms);

test('Undo after opening drawings that have no photos does not leave the new drawing\'s photo on the old one', async ({ page }) => {
  await page.goto('/index.html'); page.on('dialog', d => d.accept());
  await page.evaluate(() => go(9));
  await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), []));
  await expect.poll(() => page.evaluate(() => D.info.client)).toBe('Test Client');
  const b = goldenDrawing(); b.info.client = 'B Client';
  await page.locator('#side input[data-open]').setInputFiles({ name: 'b.draw', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ drawing: b, photos: [] })) });
  await expect.poll(() => page.evaluate(() => D.info.client)).toBe('B Client');
  await aFile(page); await page.evaluate(() => addPhoto('w1', window.__file));
  await expect.poll(() => dbIds(page)).not.toBe('');
  await page.locator('#undo').click();
  await expect.poll(() => page.evaluate(() => D.info.client)).toBe('Test Client');
  await expect.poll(() => dbIds(page)).toBe('');
  expect(await page.evaluate(() => photos.length)).toBe(0);
});

test('a drawing save that fails after the photos were committed puts the previous photos back and is not reported as done (Open, New)', async ({ page }) => {
  // VDRW 1.1.0 round 24: the photo change is undone when the drawing is not saved, so the photos match the saved drawing again.
  await page.goto('/index.html'); await otherPlan(page); page.on('dialog', d => d.accept());
  await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  await page.evaluate(() => go(9));
  await failSave(page);
  await page.locator('#side input[data-open]').setInputFiles(newFile());
  await expect(page.locator('#toast')).toContainText('could not be saved');
  await expect(page.locator('#toast')).not.toContainText('Drawing opened');
  expect(await dbIds(page)).toBe('orig1');
  expect(await page.evaluate(() => photosBlocked)).toBe(false);
  await fixSave(page);
  // New
  await failSave(page);
  await page.locator('#side button[data-new]').click();
  await expect(page.locator('#toast')).toContainText('could not be saved');
  expect(await dbIds(page)).toBe('orig1');
  expect(await page.evaluate(() => photosBlocked)).toBe(false);
  await fixSave(page);
});

test('edits made while a drawing is being opened are refused, not silently lost', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page); page.on('dialog', d => d.accept());
  await page.evaluate(() => go(9)); await slowApply(page, 600);
  await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), []));
  await expect.poll(() => page.evaluate(() => photoBusy)).toBe(true);
  const walls = await page.evaluate(() => P().walls.length);
  await page.evaluate(() => change(() => { D.info.client = 'LOST'; }));
  await expect(page.locator('#toast')).toContainText('One moment');
  await expect.poll(() => page.evaluate(() => D.info.client)).toBe('Test Client');
  expect(await page.evaluate(() => photoBusy)).toBe(false);
  expect(walls).toBe(1);
});

test('Photos, New and Open are refused while the photos are being changed', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page); page.on('dialog', d => d.accept());
  await aFile(page);
  await page.evaluate(() => { photoBusy = true; });
  await page.evaluate(() => addPhoto('w1', window.__file)); await expect(page.locator('#toast')).toContainText('One moment');
  await page.evaluate(() => go(9)); await page.locator('#side button[data-new]').click(); await expect(page.locator('#toast')).toContainText('One moment');
  expect(await page.evaluate(() => P().walls.length)).toBe(1);
  await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), []));
  await expect(page.locator('#toast')).toContainText('One moment');
  expect(await page.evaluate(() => D.info.client)).not.toBe('Test Client');
});

test('New stops sync only after the drawing has been replaced, and not at all when New fails', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page); page.on('dialog', d => d.accept());
  await page.evaluate(() => { window.__stops = []; Object.defineProperty(Sync, 'code', { get: () => 'FAKE', configurable: true }); Sync.stop = () => window.__stops.push(P().walls.length); });
  await page.evaluate(() => go(9));
  await clearFailsAfter(page, 0);
  await page.locator('#side button[data-new]').click();
  await expect(page.locator('#toast')).toContainText(/no room left|could not/);
  expect(await page.evaluate(() => window.__stops)).toEqual([]);
  await page.reload(); await otherPlan(page);
  await page.evaluate(() => { window.__stops = []; Object.defineProperty(Sync, 'code', { get: () => 'FAKE', configurable: true }); Sync.stop = () => window.__stops.push(P().walls.length); go(9); });
  await page.locator('#side button[data-new]').click();
  await expect.poll(() => page.evaluate(() => window.__stops)).toEqual([0]);
});

test('a missing edit or About script is reported as an unfinished page load, and the refusal text covers damaged or newer files', async ({ page }) => {
  await page.goto('/index.html'); page.on('dialog', d => d.accept());
  await page.evaluate(() => { window.editBar = undefined; go(9); });
  await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), []));
  await expect(page.locator('#toast')).toContainText('did not finish loading');
  await page.reload(); await page.evaluate(() => go(9));
  const d = goldenDrawing(); d.v = 3;
  await page.locator('#side input[data-open]').setInputFiles(fileOf(d, []));
  await expect(page.locator('#toast')).toContainText('damaged');
  await expect(page.locator('#toast')).toContainText('newer version');
});

// ---- fourteenth audit of PR 52 ----
const addFloorWithPhoto = async page => { await page.evaluate(() => { addFloor(false); }); const fid = await page.evaluate(() => D.fid); await putPhotos(page, [{ id: 'fl1', floor: fid, stage: 'before', at: 'w1', src: PNG }]); await page.evaluate(() => save()); return fid; };

test('removing a floor: a drawing save that fails after the photos went puts the photos back and says so', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page); page.on('dialog', d => d.accept());
  await addFloorWithPhoto(page);
  const before = await dbIds(page);
  expect(before).not.toBe('');
  await failSave(page);
  await page.evaluate(() => removeFloor());
  await expect(page.locator('#toast')).toContainText('could not be saved');
  expect(await dbIds(page)).toBe(before);
  expect(await page.evaluate(() => photosBlocked)).toBe(false);
  await fixSave(page);
});

test('removing a floor after a failed start-up read re-reads the photos first, so its photos really go', async ({ page }) => {
  await page.addInitScript(() => { const o = IDBObjectStore.prototype.getAll; IDBObjectStore.prototype.getAll = function () { if (sessionStorage.getItem('failRead')) throw new DOMException('read failed', 'UnknownError'); return o.apply(this, arguments); }; });
  await page.goto('/index.html'); await otherPlan(page); page.on('dialog', d => d.accept());
  await addFloorWithPhoto(page);
  await page.evaluate(() => sessionStorage.setItem('failRead', '1')); await page.reload();
  await expect.poll(() => page.evaluate(() => photoReads >= 1 && photosTrusted === false)).toBe(true);
  await page.evaluate(() => sessionStorage.removeItem('failRead'));
  await page.evaluate(() => removeFloor());
  await expect.poll(() => dbIds(page)).toBe('');
});

test('the out-of-step marker survives when localStorage cannot be written (session storage and a small database keep it, and memory too)', async ({ page }) => {
  await page.goto('/index.html'); page.on('dialog', d => d.accept());
  await page.evaluate(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (this === window.localStorage) throw new DOMException('full', 'QuotaExceededError'); return o.apply(this, arguments); }; });
  await page.evaluate(() => markOutOfStep());
  expect(await page.evaluate(() => photosBlocked)).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem('vastudraw.photowarn'))).toBeNull();
  await page.reload();
  await expect(page.locator('#photoWarn')).toBeVisible();
  expect(await page.evaluate(() => photosBlocked)).toBe(true);
  // and with sessionStorage gone as well (a new tab), the small database still remembers it
  await page.evaluate(() => sessionStorage.removeItem('vastudraw.photowarn'));
  await page.reload();
  await expect.poll(() => page.evaluate(() => photosBlocked)).toBe(true);
  await expect(page.locator('#photoWarn')).toBeVisible();
});

test('About: "Details saved" is not said when the drawing could not be saved', async ({ page }) => {
  await page.goto('/index.html'); await page.evaluate(() => openAbout(false));
  await failSave(page);
  await page.locator('#aboutBox input[data-info="client"]').fill('X');
  await page.locator('#aboutBox button[data-about="save"]').click();
  await expect(page.locator('#toast')).not.toContainText('Details saved');
  await expect(page.locator('#toast')).toContainText('could not be saved');
});

test('the out-of-step and download-refused texts tell what to do when Before is protected', async ({ page }) => {
  await page.goto('/index.html');
  const t = await page.evaluate(() => [OUT_OF_STEP, DOWNLOAD_REFUSED, document.querySelector('#photoWarn').textContent]);
  expect(t[0]).toContain('Before is protected'); expect(t[1]).toContain('Before is protected'); expect(t[2]).toContain('Open a drawing file');
});

test('a wrong kind of About detail or a door without a size is refused, and a bad photo says what is wrong', async ({ page }) => {
  await page.goto('/index.html'); page.on('dialog', d => d.accept());
  await page.evaluate(() => go(9));
  const mk = f => { const d = goldenDrawing(); f(d); return d; };
  for (const d of [mk(d => { d.info.client = 5; }), mk(d => { d.info.type = {}; }), mk(d => { delete d.openings[0].width; }), mk(d => { d.openings[0].type = 'gate'; })]) {
    await page.locator('#side input[data-open]').setInputFiles(fileOf(d, []));
    await expect(page.locator('#toast')).toContainText('not a Vastu Draw drawing');
    await page.evaluate(() => { const t = document.querySelector('#toast'); t.hidden = true; t.textContent = ''; });
  }
  await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), [{ id: 'x', at: 'w1', src: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' }]));
  await expect(page.locator('#toast')).toContainText('not a plain picture');
});

test('Undo is refused while photos are being changed, and a picture that finished shrinking while a swap is running is not added', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page);
  await page.evaluate(() => change(() => { D.info.client = 'one'; }));
  await page.evaluate(() => { photoBusy = true; });
  await page.locator('#undo').click();
  await expect(page.locator('#toast')).toContainText('One moment');
  expect(await page.evaluate(() => D.info.client)).toBe('one');
  await aFile(page);
  await page.evaluate(() => addPhoto('w1', window.__file));
  await expect(page.locator('#toast')).toContainText('One moment');
  expect(await dbIds(page)).toBe('');
});

test('Sync join is switched off: it changes nothing, not even the photos', async ({ page }) => {
  await page.goto('/index.html'); await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  await page.evaluate(() => Sync.join('ABCDEFGHJKMN'));
  await expect(page.locator('#toast')).toContainText('not available');
  expect(await dbIds(page)).toBe('orig1');
});

// ---- fifteenth audit of PR 52 ----
test('a drawing that cannot be used is refused with the real reason (same corner at both ends, door outside its wall or too big, bad scale, nameless floor)', async ({ page }) => {
  await page.goto('/index.html'); page.on('dialog', d => d.accept());
  await page.evaluate(() => go(9));
  const mk = f => { const d = goldenDrawing(); f(d); return d; };
  const cases = [
    [mk(d => { d.plan.walls[0].b = d.plan.walls[0].a; }), 'same corner at both ends'],
    [mk(d => { d.openings[0].wall = 424242; }), 'does not exist'],
    [mk(d => { d.openings[0].t = 2; }), 'outside its wall'],
    [mk(d => { d.openings[0].width = 0; }), 'at most 100 feet'],
    [mk(d => { d.openings[0].width = -3; }), 'at most 100 feet'],
    [mk(d => { d.openings[0].height = 1e9; }), 'at most 100 feet'],
    [mk(d => { d.perFt = 1e9; }), 'scale is out of range'],
    [mk(d => { d.floors = [{ floor: '', plan: d.plan, openings: [], items: [] }]; }), 'has no name'],
    [mk(d => { d.info.client = 5; }), 'not text'],
  ];
  for (const [d, why] of cases) {
    await page.locator('#side input[data-open]').setInputFiles(fileOf(d, []));
    await expect(page.locator('#toast')).toContainText('not a Vastu Draw drawing this version can open');
    await expect(page.locator('#toast')).toContainText(why);
    await expect(page.locator('#toast')).not.toContainText('could not be opened');
    await page.evaluate(() => { const t = document.querySelector('#toast'); t.hidden = true; t.textContent = ''; });
  }
  await page.locator('#side input[data-open]').setInputFiles({ name: 'junk.draw', mimeType: 'application/json', buffer: Buffer.from('{not json') });
  await expect(page.locator('#toast')).toContainText('damaged');
});

test('the photos are untrusted from the start until the first read has finished (checked in the source order)', async ({ page }) => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'app.js'), 'utf8');
  expect(src).toMatch(/let photosTrusted=false/);
  expect(src.indexOf('let photosTrusted=false')).toBeLessThan(src.indexOf('loadPhotos().then(draw)'));
});

test('New still completes (and clears the photos) when sync cannot be stopped', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page); page.on('dialog', d => d.accept());
  await putPhotos(page, [{ id: 'orig1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  await page.evaluate(() => { Object.defineProperty(Sync, 'code', { get: () => 'FAKE', configurable: true }); Sync.stop = () => { throw new Error('cannot stop'); }; go(9); });
  await page.locator('#side button[data-new]').click();
  await expect.poll(() => page.evaluate(() => P().walls.length)).toBe(0);
  expect(await dbIds(page)).toBe('');
  expect(await page.evaluate(() => photoBusy)).toBe(false);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem(KEY)).plan.walls.length)).toBe(0); // the saved copy matches: no photos cleared with the old drawing left behind
});

test('a drag that is still being released while photos change is dropped, not committed', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  const snap = await page.evaluate(() => JSON.stringify(P())), pastBefore = await page.evaluate(() => past.length);
  const from = await screenOf(page, await wallPoint(page, 0, .25));
  await page.evaluate(([x, y]) => {
    const f = (t, a, b) => svg.dispatchEvent(new PointerEvent(t, { pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: a, clientY: b, bubbles: true }));
    f('pointerdown', x, y); f('pointermove', x, y + 30); f('pointermove', x, y + 60); busyOn(); f('pointerup', x, y + 60);
  }, [from.x, from.y]);
  expect(await page.evaluate(() => JSON.stringify(P()))).toBe(snap);
  expect(await page.evaluate(() => past.length)).toBe(pastBefore);
  await expect(page.locator('#toast')).toContainText('was dropped');
  await page.evaluate(() => busyOff());
});

test('adding a photo holds the busy state through its whole swap (edits wait), and releases it afterwards', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page); await aFile(page);
  await slowApply(page, 600);
  await page.evaluate(() => { window.__p = addPhoto('w1', window.__file); });
  await expect.poll(() => page.evaluate(() => photoBusy)).toBe(true);
  await page.evaluate(() => change(() => { D.info.client = 'LOST'; }));
  await expect(page.locator('#toast')).toContainText('One moment');
  await page.evaluate(() => window.__p);
  expect(await page.evaluate(() => [photoBusy, D.info.client])).toEqual([false, '']);
  expect(await dbIds(page)).not.toBe('');
});

test('after set, clear, set, clear the out-of-step marker is gone, and after a final set it is there (the end state; this does not prove the writes were ordered)', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => { markOutOfStep(); clearOutOfStep(); markOutOfStep(); clearOutOfStep(); });
  await page.evaluate(() => metaQueue);
  expect(await page.evaluate(() => metaGet())).toBe(false);
  await page.evaluate(() => { markOutOfStep(); }); await page.evaluate(() => metaQueue);
  expect(await page.evaluate(() => metaGet())).toBe(true);
});

test('opening a file from the warning while Before is protected tells the user what to do', async ({ page }) => {
  await loadGolden(page); await lockIt(page);
  await page.evaluate(() => markOutOfStep()); await page.evaluate(() => { document.querySelector('#toast').hidden = true; });
  const snap = await page.evaluate(() => JSON.stringify(P()));
  await page.locator('#photoWarn input[data-openwarn]').setInputFiles(newFile());
  await expect(page.locator('#toast')).toContainText('cannot replace the drawing yet');
  expect(await page.evaluate(() => JSON.stringify(P()))).toBe(snap);
});

// ---- sixteenth audit of PR 52: one lock for every photo operation, no timer marker ----
const slowShrink = (page, ms) => page.evaluate(([ms, png]) => { window.shrink = () => new Promise(r => setTimeout(() => r({ src: png, w: 1, h: 1 }), ms)); }, [ms, PNG]);
for (const [what, act] of [
  ['switching the floor', "switchFloor(D.floors[0] ? D.floors[0].fid : 'f9')"],
  ['switching the stage', "switchStage('suggested')"],
  ['Undo', "travel(past, future)"],
]) {
  test(`${what} is refused while a picture is being shrunk and added, and the picture lands on the place it was asked for`, async ({ page }) => {
    await page.goto('/index.html'); await otherPlan(page);
    await page.evaluate(() => { addFloor(false); change(() => { D.info.client = 'edit'; }); });
    await aFile(page); await slowShrink(page, 700);
    const target = await page.evaluate(() => [D.fid, D.stage || 'before']);
    await page.evaluate(() => { window.__p = addPhoto('w1', window.__file); });
    expect(await page.evaluate(() => photoBusy), 'the lock is taken before the picture is shrunk').toBe(true);
    await page.evaluate(a => { new Function(a)(); }, act.includes('switchFloor') ? 'switchFloor(D.floors[0].fid)' : act);
    await expect(page.locator('#toast')).toContainText('One moment');
    expect(await page.evaluate(() => [D.fid, D.stage || 'before'])).toEqual(target);
    await page.evaluate(() => window.__p);
    const row = await page.evaluate(async () => (await store('readonly', s => s.getAll()))[0]);
    expect([row.floor, row.stage]).toEqual(target);
    expect(await page.evaluate(() => D.info.client)).toBe('edit'); // Undo did not run
  });
}

test('while removing a floor is pending, switching floors is refused, and the floor shown afterwards is the one noted before', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page); page.on('dialog', d => d.accept());
  await page.evaluate(() => { addFloor(false); });
  const lower = await page.evaluate(() => D.floors[0].fid), upper = await page.evaluate(() => D.fid);
  await slowApply(page, 700);
  await page.evaluate(() => { window.__r = removeFloor(); });
  await expect.poll(() => page.evaluate(() => photoBusy)).toBe(true);
  await page.evaluate(l => switchFloor(l), lower);
  await expect(page.locator('#toast')).toContainText('One moment');
  expect(await page.evaluate(() => D.fid)).toBe(upper);
  await page.evaluate(() => window.__r);
  expect(await page.evaluate(() => [D.fid, D.floors.length])).toEqual([lower, 0]);
});

test('a slow photo write gets a plain "still saving" notice only: no out-of-step marker, downloads stay possible, the lock is released at the end', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page); await aFile(page);
  await page.evaluate(() => { window.__busyMs = 250; });
  await slowApply(page, 900);
  await page.evaluate(() => { window.__p = addPhoto('w1', window.__file); });
  await expect(page.locator('#busyWarn')).toBeVisible(); // the plain notice (with a Reload button), not a marker
  expect(await page.evaluate(() => [photosBlocked, photoBusy])).toEqual([false, true]);
  await page.evaluate(() => window.__p);
  expect(await page.evaluate(() => [photosBlocked, photoBusy, localStorage.getItem('vastudraw.photowarn')])).toEqual([false, false, null]);
  await page.evaluate(() => go(9));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#side button[data-download]').click()]);
  expect(JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8')).photos.length).toBe(1);
});

test('a refused delete says nothing about doors, and a refused "re-confirm" keeps the centre note', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => go(3)); await page.locator('#tools button[data-edit]').click();
  await page.evaluate(() => { sel = { t: 'wall', id: D.openings.find(o => o.type === 'door').wall }; centreNotice = { plan: JSON.stringify(D.plan), d: 5 }; D.confirmed = false; photoBusy = true; });
  const n = await page.evaluate(() => P().walls.length);
  await page.evaluate(() => editDelete());
  await expect(page.locator('#toast')).toContainText('One moment');
  await expect(page.locator('#toast')).not.toContainText('Wall deleted');
  expect(await page.evaluate(() => P().walls.length)).toBe(n);
  await page.evaluate(() => { showCentreNote(); });
  await page.locator('#centreNote button[data-cn="confirm"]').click();
  expect(await page.evaluate(() => !!centreNotice)).toBe(true);
  await page.evaluate(() => { photoBusy = false; });
});

test('a door or window of exactly 100 feet opens; one over 100, or 0, is refused with words that match', async ({ page }) => {
  await page.goto('/index.html'); page.on('dialog', d => d.accept()); await page.evaluate(() => go(9));
  const mk = f => { const d = goldenDrawing(); f(d); return d; };
  await page.locator('#side input[data-open]').setInputFiles(fileOf(mk(d => { d.openings[0].width = 100; d.info.client = 'Hundred'; }), []));
  await expect.poll(() => page.evaluate(() => D.info.client)).toBe('Hundred');
  await page.locator('#side input[data-open]').setInputFiles(fileOf(mk(d => { d.openings[0].width = 100.5; }), []));
  await expect(page.locator('#toast')).toContainText('more than 0 and at most 100 feet');
  expect(await page.evaluate(() => D.info.client)).toBe('Hundred');
});

test('the photos are untrusted until the first read has finished (the database open is held back for a moment)', async ({ page }) => {
  await page.addInitScript(() => {
    const o = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...a) {
      const req = o.apply(this, a);
      if (a[0] === 'vastudraw') { let h; Object.defineProperty(req, 'onsuccess', { set(f) { h = f; }, get() { return h; } }); req.addEventListener('success', e => setTimeout(() => h && h.call(req, e), 1200)); }
      return req;
    };
  });
  await page.goto('/index.html');
  expect(await page.evaluate(() => [photosTrusted, photoReads, Sync.photosSafe()])).toEqual([false, 0, false]);
  await expect.poll(() => page.evaluate(() => photosTrusted), { timeout: 8000 }).toBe(true);
});

test('if the out-of-step marker cannot be cleared on the device, the user is told', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => { const o = IDBFactory.prototype.open; IDBFactory.prototype.open = function (...a) { if (a[0] === 'vastudraw-meta') throw new DOMException('no', 'UnknownError'); return o.apply(this, a); }; });
  await page.evaluate(() => { clearOutOfStep(); });
  await expect(page.locator('#toast')).toContainText('could not be cleared');
});

// ---- seventeenth audit of PR 52: a drag belongs to the drawing it began on; text boxes are off while the lock is held ----
const startItemDrag = async page => { // a finger/mouse is down on an item and has moved (a drag is in progress)
  await page.evaluate(() => go(3));
  const it = await page.evaluate(() => ({ x: D.items[0].x, y: D.items[0].y, id: D.items[0].id }));
  const from = await screenOf(page, it);
  await page.evaluate(([x, y]) => {
    const f = (t, a, b) => svg.dispatchEvent(new PointerEvent(t, { pointerId: 3, pointerType: 'touch', isPrimary: true, clientX: a, clientY: b, bubbles: true }));
    f('pointerdown', x, y); f('pointermove', x + 12, y + 12); f('pointermove', x + 30, y + 30); window.__f = f; window.__xy = [x + 30, y + 30];
  }, [from.x, from.y]);
  return it;
};

test('Undo, New and Open are refused while a drag is in progress', async ({ page }) => {
  await loadGolden(page); page.on('dialog', d => d.accept());
  await page.evaluate(() => change(() => { D.info.client = 'edited'; }));
  await startItemDrag(page);
  await page.evaluate(() => travel(past, future));
  await expect(page.locator('#toast')).toContainText('Finish the move');
  expect(await page.evaluate(() => D.info.client)).toBe('edited');
  await page.evaluate(() => { document.querySelector('#toast').hidden = true; document.querySelector('#toast').textContent = ''; });
  await page.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<button id="tmpNew" data-new>new</button>'); });
  await page.locator('#tmpNew').dispatchEvent('click');
  await expect(page.locator('#toast')).toContainText('Finish the move');
  expect(await page.evaluate(() => P().walls.length)).toBeGreaterThan(0);
  const msg = await page.evaluate(async () => { try { await openFile({ text: async () => '{}' }); return 'opened'; } catch (e) { return e.userMessage; } });
  expect(msg).toContain('Finish the move');
  await page.evaluate(() => window.__f('pointerup', ...window.__xy));
});

test('a drag that began on a drawing that has since been replaced changes nothing when it ends, and Escape does not revert the new drawing', async ({ page }) => {
  await loadGolden(page);
  await startItemDrag(page);
  const after = await page.evaluate(() => { D = JSON.parse(JSON.stringify(D)); D.info.client = 'replaced'; return { past: past.length, items: JSON.stringify(D.items) }; }); // the drawing is replaced under the finger
  await page.evaluate(() => window.__f('pointerup', ...window.__xy));
  expect(await page.evaluate(() => [past.length, JSON.stringify(D.items), D.info.client])).toEqual([after.past, after.items, 'replaced']);
  await startItemDrag(page);
  await page.evaluate(() => { D = JSON.parse(JSON.stringify(D)); D.info.client = 'replaced again'; });
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => D.info.client)).toBe('replaced again');
});

test('while the lock is held the text boxes are switched off and nothing typed reaches the drawing, also after the drawing is replaced (Open)', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page); page.on('dialog', d => d.accept());
  await page.evaluate(() => go(9)); await slowApply(page, 700);
  await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), []));
  await expect.poll(() => page.evaluate(() => photoBusy)).toBe(true);
  await expect(page.locator('#side input[data-info="client"]')).toBeDisabled();
  await page.evaluate(() => { const i = document.querySelector('#side input[data-info="client"]'); i.disabled = false; i.value = 'Typed'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  expect(await page.evaluate(() => D.info.client), 'the handler ignores input while the lock is held').not.toBe('Typed');
  await expect.poll(() => page.evaluate(() => photoBusy)).toBe(false);
  expect(await page.evaluate(() => D.info.client)).toBe('Test Client');
});

test('typing in the floor box during removeFloor does not rename the floor that is shown afterwards', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page); page.on('dialog', d => d.accept());
  await page.evaluate(() => { addFloor(false); go(0); });
  const lowerName = await page.evaluate(() => D.floors[0].floor);
  await slowApply(page, 700);
  await page.evaluate(() => { window.__r = removeFloor(); });
  await expect.poll(() => page.evaluate(() => photoBusy)).toBe(true);
  await expect(page.locator('#side select[data-info="floor"]')).toBeDisabled();
  await page.evaluate(() => { const s = document.querySelector('#side select[data-info="floor"]'); s.disabled = false; s.value = '5th'; s.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.evaluate(() => window.__r);
  expect(await page.evaluate(() => D.info.floor)).toBe(lowerName);
});

test('the still-saving notice has a Reload button, and it goes away when the step ends', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page); await aFile(page);
  await page.evaluate(() => { window.__busyMs = 200; }); await slowApply(page, 900);
  await page.evaluate(() => { window.__p = addPhoto('w1', window.__file); });
  await expect(page.locator('#busyWarn')).toBeVisible();
  await expect(page.locator('#busyWarn button[data-busyreload]')).toBeVisible();
  await page.evaluate(() => window.__p);
  await expect(page.locator('#busyWarn')).toBeHidden();
  await page.evaluate(() => { window.__busyMs = 100; photoStore.apply = () => new Promise(() => {}); window.__stuck = addPhoto('w1', window.__file); });
  await expect(page.locator('#busyWarn')).toBeVisible();
  await Promise.all([page.waitForEvent('load'), page.locator('#busyWarn button[data-busyreload]').click()]);
  expect(await page.evaluate(() => photoBusy)).toBe(false);
});

test('taking the lock twice is refused, loadDrawing and a storage change from another window wait while it is held', async ({ page }) => {
  await loadGolden(page);
  expect(await page.evaluate(() => { const t = busyOn(); try { busyOn(); return 'allowed'; } catch { return 'refused'; } finally { busyOff(t); } })).toBe('refused');
  await page.evaluate(() => { window.__t = busyOn(); });
  await page.evaluate(() => loadDrawing({}));
  await expect(page.locator('#toast')).toContainText('One moment');
  expect(await page.evaluate(() => photoBusy)).toBe(true);
  await page.evaluate(() => busyOff(window.__t));
});

// ---- eighteenth audit of PR 52: two windows, replaced drawings under a finger, the About sheet while busy ----
const otherWindowWrites = (page, client) => page.evaluate(c => { const d = JSON.parse(JSON.stringify(D)); d.info.client = c; localStorage.setItem(KEY, JSON.stringify(d)); return JSON.stringify(d); }, client); // what another window would save

test('hiding the page while a stale drag exists saves the current drawing, not the old one the drag began on', async ({ page }) => {
  await loadGolden(page);
  await startItemDrag(page);
  await page.evaluate(() => { D = JSON.parse(JSON.stringify(D)); D.info.client = 'replaced under the finger'; });
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); dispatchEvent(new Event('visibilitychange')); });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem(KEY)).info.client)).toBe('replaced under the finger');
});

test('switching the stage or adding a floor is refused while a move is in progress', async ({ page }) => {
  await loadGolden(page);
  await startItemDrag(page);
  await page.evaluate(() => switchStage('suggested'));
  await expect(page.locator('#toast')).toContainText('Finish the move');
  expect(await page.evaluate(() => D.stage || 'before')).toBe('before');
  await page.evaluate(() => { document.querySelector('#toast').hidden = true; document.querySelector('#toast').textContent = ''; addFloor(false); });
  await expect(page.locator('#toast')).toContainText('Finish the move');
  expect(await page.evaluate(() => D.floors.length)).toBe(0);
  await page.evaluate(() => window.__f('pointerup', ...window.__xy));
});

test('a third finger is ignored (it does not replace the press of the first)', async ({ page }) => {
  await loadGolden(page); await page.evaluate(() => go(3));
  await page.evaluate(() => { const f = (t, id, x, y) => svg.dispatchEvent(new PointerEvent(t, { pointerId: id, pointerType: 'touch', isPrimary: false, clientX: x, clientY: y, bubbles: true })); f('pointerdown', 11, 100, 100); f('pointerdown', 12, 160, 160); f('pointerdown', 13, 220, 220); });
  expect(await page.evaluate(() => fingers.size)).toBe(2);
});

test('the About sheet opened while photos change has its boxes off, and Save does not claim "Details saved"', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => { window.__t = busyOn(); openAbout(false); });
  await expect(page.locator('#aboutBox input[data-info="client"]')).toBeDisabled();
  await page.locator('#aboutBox button[data-about="save"]').click();
  await expect(page.locator('#toast')).toContainText('One moment');
  await expect(page.locator('#toast')).not.toContainText('Details saved');
  expect(await page.evaluate(() => document.querySelector('#aboutBox').hidden)).toBe(false);
  await page.evaluate(() => busyOff(window.__t));
});

test('the scope buttons wait while photos change, and a drag that never moved shows no "dropped" message', async ({ page }) => {
  await loadGolden(page); await page.evaluate(() => go(4));
  await page.evaluate(() => { window.__t = busyOn(); });
  const scope = await page.evaluate(() => D.scope);
  await page.evaluate(() => { const b = document.createElement('button'); b.dataset.scope = 'building'; b.id = 'tmpScope'; document.body.appendChild(b); });
  await page.locator('#tmpScope').dispatchEvent('click');
  await expect(page.locator('#toast')).toContainText('One moment');
  expect(await page.evaluate(() => D.scope)).toBe(scope);
  await page.evaluate(() => busyOff(window.__t));
  // a press that never moved, ended while busy: dropped quietly (nothing was being changed)
  await page.evaluate(() => go(3));
  const it = await page.evaluate(() => ({ x: D.items[0].x, y: D.items[0].y }));
  const from = await screenOf(page, it);
  await page.evaluate(([x, y]) => { document.querySelector('#toast').hidden = true; document.querySelector('#toast').textContent = ''; const f = (t, a, b) => svg.dispatchEvent(new PointerEvent(t, { pointerId: 21, pointerType: 'touch', isPrimary: true, clientX: a, clientY: b, bubbles: true })); f('pointerdown', x, y); window.__t = busyOn(); f('pointerup', x, y); }, [from.x, from.y]);
  await expect(page.locator('#toast')).not.toContainText('was dropped');
  await page.evaluate(() => busyOff(window.__t));
});

test('loadDrawing is refused during a drag, and the picture-import warning says what is replaced', async ({ page }) => {
  await loadGolden(page);
  await startItemDrag(page);
  await page.evaluate(() => loadDrawing({}));
  await expect(page.locator('#toast')).toContainText('Finish the move');
  await page.evaluate(() => window.__f('pointerup', ...window.__xy));
  const note = await page.evaluate(() => PlanReader.replaceNote());
  expect(note).toContain('Suggested'); expect(note).toContain('colours and comments'); expect(note).toContain('stored photos stay');
});

// ---- nineteenth audit of PR 52: another window's change makes this window read-only ----
const foreignSave = page => page.evaluate(() => { const d = JSON.parse(JSON.stringify(D)); d.info.client = 'written by the other window'; const text = JSON.stringify(d); localStorage.setItem(KEY + '.by', 'another-tab'); localStorage.setItem(KEY, text); window.__theirs = text; dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: text })); });

test('another window saves the drawing: this window goes read-only with a Reload button, adopts nothing and writes nothing', async ({ page }) => {
  await loadGolden(page); await page.evaluate(() => go(3));
  const itemBefore = await page.evaluate(() => JSON.stringify(D.items));
  await startItemDrag(page);
  await foreignSave(page);
  await expect(page.locator('#foreignWarn')).toBeVisible(); await expect(page.locator('#foreignWarn button[data-foreignreload]')).toBeVisible();
  expect(await page.evaluate(() => readOnly)).toBe(true);
  expect(await page.evaluate(() => D.info.client), 'the other window\'s drawing is not adopted').toBe('Test Client');
  expect(await page.evaluate(() => JSON.stringify(D.items)), 'the move that was in progress is undone, not kept').toBe(itemBefore);
  await page.evaluate(() => window.__f('pointerup', ...window.__xy));
  // nothing writes: save, flush (hide), pagehide
  await page.evaluate(() => { save(); Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); dispatchEvent(new Event('visibilitychange')); dispatchEvent(new Event('pagehide')); });
  expect(await page.evaluate(() => localStorage.getItem(KEY))).toBe(await page.evaluate(() => window.__theirs));
});

test('while read-only every change is refused with one message: edit, typing, Undo, New, Open, photo add and delete, floors, stage, plan import, About Save', async ({ page }) => {
  await loadGolden(page); page.on('dialog', d => d.accept());
  await foreignSave(page);
  const MSG = 'changed in another window';
  const refused = async (what, fn) => { await page.evaluate(() => { const t = document.querySelector('#toast'); t.hidden = true; t.textContent = ''; }); await page.waitForTimeout(250); await fn(); await expect(page.locator('#toast'), what).toContainText(MSG); };
  const snap = await page.evaluate(() => JSON.stringify(D));
  await refused('edit', () => page.evaluate(() => change(() => { D.info.client = 'x'; })));
  await refused('undo', () => page.evaluate(() => travel(past, future)));
  await refused('plan import', () => page.evaluate(() => loadDrawing({})));
  await refused('add floor', () => page.evaluate(() => addFloor(false)));
  await refused('stage', () => page.evaluate(() => switchStage('suggested')));
  await refused('add photo', async () => { await aFile(page); await page.evaluate(() => addPhoto('w1', window.__file)); });
  await page.evaluate(() => go(9));
  await refused('typing', () => page.evaluate(() => { const i = document.querySelector('#side input[data-info="client"]'); i.disabled = false; i.value = 'typed'; i.dispatchEvent(new Event('input', { bubbles: true })); }));
  await refused('About Save', async () => { await page.evaluate(() => openAbout(false)); await page.locator('#aboutBox button[data-about="save"]').click(); });
  await page.evaluate(() => { document.querySelector('#aboutBox').hidden = true; go(9); });
  await refused('New', () => page.locator('#side button[data-new]').click());
  await refused('Open', async () => { const d = goldenDrawing(); d.info.client = 'opened in read-only'; await page.locator('#side input[data-open]').setInputFiles(fileOf(d, [])); });
  expect(await page.evaluate(() => JSON.stringify(D))).toBe(snap);
  expect(await page.evaluate(() => localStorage.getItem(KEY))).toBe(await page.evaluate(() => window.__theirs));
});

test('while read-only the drawing can still be downloaded, and Reload shows the other window\'s drawing', async ({ page }) => {
  await loadGolden(page); await page.evaluate(() => go(9));
  await foreignSave(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#side button[data-download]').click()]);
  expect(JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8')).drawing.info.client).toBe('Test Client');
  await Promise.all([page.waitForEvent('load'), page.locator('#foreignWarn button[data-foreignreload]').click()]);
  expect(await page.evaluate(() => [readOnly, D.info.client])).toEqual([false, 'written by the other window']);
});

test('a change from another window that arrives while this window is busy switches it to read-only when it is free', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { window.__t = busyOn(); });
  await foreignSave(page);
  expect(await page.evaluate(() => [readOnly, pendingForeign])).toEqual([false, true]);
  await expect(page.locator('#foreignWarn')).toBeHidden();
  await page.evaluate(() => busyOff(window.__t));
  expect(await page.evaluate(() => [readOnly, pendingForeign])).toEqual([true, false]);
  await expect(page.locator('#foreignWarn')).toBeVisible();
  expect(await page.evaluate(() => D.info.client)).toBe('Test Client');
});

test('removing a floor is refused during a move, and a damaged saved drawing is not opened at start-up', async ({ page }) => {
  await loadGolden(page); page.on('dialog', d => d.accept());
  await page.evaluate(() => { addFloor(true); go(3); }); // a copy: the new floor has the items too
  await startItemDrag(page);
  await page.evaluate(() => removeFloor());
  await expect(page.locator('#toast')).toContainText('Finish the move');
  await page.evaluate(() => window.__f && window.__f('pointerup', ...window.__xy));
  await page.addInitScript(() => { if (sessionStorage.getItem('plantBad')) localStorage.setItem('vastudraw.app', JSON.stringify({ v: 2, plan: { nodes: 5 }, openings: [], items: [] })); }); // planted before the page starts (the old page saves its own drawing when it closes)
  await page.evaluate(() => sessionStorage.setItem('plantBad', '1'));
  await page.reload();
  await expect(page.locator('#toast')).toContainText('damaged');
  expect(await page.evaluate(() => P().walls.length)).toBe(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem(KEY)).plan.nodes)).toBe(5); // the saved copy was not touched
});

test('the refresh of the stored photos waits behind photo writes that were asked for earlier', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page);
  const order = await page.evaluate(async png => {
    const seen = [], orig = photoStore.refreshNow; let first = true;
    photoStore.refreshNow = function () { if (first) { first = false; return new Promise(r => setTimeout(r, 300)).then(() => orig.apply(photoStore)); } return orig.apply(photoStore); }; // the read inside the write is slow, once
    photosTrusted = false;
    const w = photoStore.apply([{ op: 'put', row: { id: 'q1', floor: 'f1', stage: 'before', at: 'w1', src: png } }]).then(() => seen.push('write'));
    await new Promise(r => setTimeout(r, 50));
    const r = photoStore.refresh().then(() => seen.push('refresh'));
    await Promise.all([w, r]); return seen;
  }, PNG);
  expect(order).toEqual(['write', 'refresh']);
});

test('a save by this very page, or by the page before a reload of this tab, is not "another window"; one from a duplicated tab or another tab is', async ({ page }) => {
  await loadGolden(page);
  const ev = (by, text) => page.evaluate(([by, text]) => { localStorage.setItem(KEY + '.by', by); dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: text })); }, [by, text]);
  const text = await page.evaluate(() => { const d = JSON.parse(JSON.stringify(D)); d.info.client = 'x'; return JSON.stringify(d); });
  await ev(await page.evaluate(() => NONCE), text);
  expect(await page.evaluate(() => readOnly), 'this page itself').toBe(false);
  // a reload of this tab: the page before it (its nonce is in prevNonce) may still write for a moment
  await page.reload();
  const prev = await page.evaluate(() => prevNonce);
  expect(prev).toBeTruthy();
  await ev(prev, text);
  expect(await page.evaluate(() => readOnly), 'the page before a reload, within 3 s').toBe(false);
  // a duplicated tab: it starts with a copy of this tab's sessionStorage, but the load is a plain navigation, so the other copy is "another window"
  await page.evaluate(() => sessionStorage.setItem('vastudraw.page', 'ORIGINAL-TAB-PAGE'));
  await page.goto('/index.html');
  expect(await page.evaluate(() => [prevNonce, navType])).toEqual(['ORIGINAL-TAB-PAGE', 'navigate']);
  await ev('ORIGINAL-TAB-PAGE', text);
  expect(await page.evaluate(() => readOnly), 'a duplicated tab').toBe(true);
});

// ---- twentieth audit of PR 52: pending foreign change, photos changed elsewhere, damaged saved drawing ----
test('while a change from another window is pending (the window is busy), nothing is written: not by save, not on hide, not at the end of an operation', async ({ page }) => {
  await loadGolden(page);
  await page.evaluate(() => { window.__t = busyOn(); });
  await foreignSave(page);
  expect(await page.evaluate(() => pendingForeign)).toBe(true);
  await page.evaluate(() => { D.info.client = 'mine'; save(); Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); dispatchEvent(new Event('visibilitychange')); dispatchEvent(new Event('pagehide')); });
  expect(await page.evaluate(() => localStorage.getItem(KEY))).toBe(await page.evaluate(() => window.__theirs));
  await page.evaluate(() => busyOff(window.__t));
  expect(await page.evaluate(() => readOnly)).toBe(true);
});

test('photos changed in another window: this window sees them, and its own photo steps work from the list as it really is', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page);
  const other = await page.context().newPage(); await other.goto('/index.html');
  await other.evaluate(async png => { await photoStore.apply([{ op: 'put', row: { id: 'fromB', floor: 'f1', stage: 'before', at: 'w1', src: png } }]); }, PNG);
  await expect.poll(() => page.evaluate(() => photos.map(p => p.id).join())).toBe('fromB'); // told by the other window
  // even when this window was not told: it re-reads inside its own step
  await page.evaluate(() => { photos = []; });
  await aFile(page); await page.evaluate(() => addPhoto('w1', window.__file));
  await expect.poll(() => page.evaluate(async () => (await store('readonly', s => s.getAll())).length)).toBe(1);
  expect(await dbIds(page)).not.toBe('fromB');
  await other.close();
});

test('a download writes the photos as they are stored, not a stale list', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page);
  await putPhotos(page, [{ id: 'real1', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  await page.evaluate(() => { photos = []; go(9); });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#side button[data-download]').click()]);
  expect(JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8')).photos.map(p => p.id)).toEqual(['real1']);
});

test('a damaged saved drawing stays as it is until the user really changes something, and then a copy is kept first (also after hiding the page and reloading)', async ({ page }) => {
  await page.addInitScript(() => { if (sessionStorage.getItem('plantBad') && !sessionStorage.getItem('planted')) { sessionStorage.setItem('planted', '1'); localStorage.setItem('vastudraw.app', 'this is not json {'); } });
  await page.goto('/index.html');
  await page.evaluate(() => sessionStorage.setItem('plantBad', '1'));
  await page.reload();
  await expect(page.locator('#toast')).toContainText('damaged');
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); dispatchEvent(new Event('visibilitychange')); dispatchEvent(new Event('pagehide')); save(); });
  expect(await page.evaluate(() => localStorage.getItem(KEY))).toBe('this is not json {');
  await page.evaluate(() => sessionStorage.setItem('planted', ''));
  await page.reload(); // still not written over after another load (the planting script is off now, so the value is the one that was kept)
  expect(await page.evaluate(() => localStorage.getItem(KEY))).toBe('this is not json {');
  await page.evaluate(() => change(() => { D.info.client = 'a real change'; }));
  expect(await page.evaluate(() => localStorage.getItem(KEY + '.damaged-backup'))).toBe('this is not json {');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem(KEY)).info.client)).toBe('a real change');
});

test('a saved drawing from a version this page does not understand is not opened, says so, and is kept', async ({ page }) => {
  await page.addInitScript(() => { if (sessionStorage.getItem('plantNew')) localStorage.setItem('vastudraw.app', JSON.stringify({ v: 3, plan: {} })); });
  await page.goto('/index.html');
  await page.evaluate(() => sessionStorage.setItem('plantNew', '1'));
  await page.reload();
  await expect(page.locator('#toast')).toContainText('does not understand');
  await page.evaluate(() => { save(); Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); dispatchEvent(new Event('visibilitychange')); });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem(KEY)).v)).toBe(3);
});

test('the north box and a plan taken from a picture respect read-only and the photo lock', async ({ page }) => {
  await loadGolden(page); page.on('dialog', d => d.accept());
  const north = await page.evaluate(() => D.north);
  await page.evaluate(() => { window.__t = busyOn(); setNorth(200); });
  await expect(page.locator('#toast')).toContainText('One moment');
  await page.evaluate(() => busyOff(window.__t));
  await foreignSave(page);
  await page.evaluate(() => { document.querySelector('#toast').hidden = true; document.querySelector('#toast').textContent = ''; setNorth(200); });
  await expect(page.locator('#toast')).toContainText('changed in another window');
  expect(await page.evaluate(() => D.north)).toBe(north);
});

// ---- twenty-first audit of PR 52: two REAL windows (two pages of one browser context share localStorage and the photo database) ----
const secondWindow = async page => { const y = await page.context().newPage(); await y.goto('/index.html'); return y; };
const yEdits = y => y.evaluate(() => { change(() => { D.info.client = 'edited in the other window'; }); });
const yClient = y => y.evaluate(() => JSON.parse(localStorage.getItem(KEY)).info.client);

for (const path of ['Open', 'New', 'removeFloor']) {
  test(`${path}: when another window saves while the question is open, the stored photos are NOT replaced and this window goes read-only`, async ({ page }) => {
    await loadGolden(page);
    await putPhotos(page, [{ id: 'yphoto', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
    if (path === 'removeFloor') await page.evaluate(async () => { addFloor(false); await photoStore.apply(replaceOps([{ id: 'yphoto', floor: D.fid, stage: 'before', at: 'w1', src: 'data:image/png;base64,iVBORw0KGgo=' }]), { recover: true }); save(); });
    const y = await secondWindow(page);
    page.once('dialog', async d => { await yEdits(y); await d.accept(); }); // the other window saves while the question is on screen
    await page.evaluate(() => go(9));
    if (path === 'Open') await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), []));
    else if (path === 'New') await page.locator('#side button[data-new]').click();
    else await page.evaluate(() => removeFloor());
    await expect.poll(() => page.evaluate(() => readOnly)).toBe(true);
    expect(await dbIds(page), 'the other window\'s photos are still stored').toBe('yphoto');
    expect(await yClient(y), 'and its drawing is the one on disk').toBe('edited in the other window');
    await y.close();
  });
}

test('Undo across an open: when another window saves while the step is under way, the stored photos are NOT replaced', async ({ page }) => {
  await page.goto('/index.html'); await otherPlan(page); page.on('dialog', d => d.accept());
  await putPhotos(page, [{ id: 'yphoto', floor: 'f1', stage: 'before', at: 'w1', src: PNG }]);
  await page.evaluate(() => go(9));
  await page.locator('#side input[data-open]').setInputFiles(fileOf(goldenDrawing(), []));
  await expect.poll(() => page.evaluate(() => D.info.client)).toBe('Test Client');
  const y = await secondWindow(page);
  await page.evaluate(() => { const o = photoStore.refreshNow; let n = 0; photoStore.refreshNow = function () { return (n++ === 1 ? new Promise(r => setTimeout(r, 900)) : Promise.resolve()).then(() => o.apply(photoStore)); }; });
  await page.evaluate(() => { window.__u = new Promise(r => { travel(past, future); setTimeout(r, 1500); }); });
  await yEdits(y);
  await page.evaluate(() => window.__u);
  await expect.poll(() => page.evaluate(() => readOnly)).toBe(true);
  expect(await page.evaluate(async () => (await store('readonly', s => s.getAll())).map(p => p.id).join())).toBe('');
  await y.close();
});

const plantInit = page => page.addInitScript(() => { const p = sessionStorage.getItem('plantDoc'); if (p && sessionStorage.getItem('plantedFor') !== p) { sessionStorage.setItem('plantedFor', p); localStorage.setItem('vastudraw.app', p); } });
const plant = async (page, text) => { await page.evaluate(t => sessionStorage.setItem('plantDoc', t), text); await page.reload(); };

test('the saved-drawing check at start-up is the one used for files: a door of a wrong kind makes the saved drawing "damaged" and it is kept', async ({ page }) => {
  await plantInit(page); await page.goto('/index.html');
  const odd = goldenDrawing(); odd.openings[0].type = 'gate';
  await plant(page, JSON.stringify(odd));
  await expect(page.locator('#toast')).toContainText('damaged');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem(KEY)).openings[0].type)).toBe('gate');
  await expect(page.locator('#backupWarn')).toBeVisible();
});

test('a second damaged saved drawing does not overwrite the first kept copy', async ({ page }) => {
  await plantInit(page); await page.goto('/index.html');
  await plant(page, 'first damaged {');
  await page.evaluate(() => change(() => { D.info.client = 'one'; }));
  await plant(page, 'second damaged {');
  await page.evaluate(() => change(() => { D.info.client = 'two'; }));
  const kept = await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith(KEY + '.damaged-backup')).map(k => localStorage.getItem(k)).sort());
  expect(kept).toEqual(['first damaged {', 'second damaged {']);
});

test('the kept copy of a damaged saved drawing can be downloaded and deleted, and New deletes it too', async ({ page }) => {
  await plantInit(page); await page.goto('/index.html'); page.on('dialog', d => d.accept());
  await plant(page, 'kept text {');
  await expect(page.locator('#backupWarn')).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#backupWarn button[data-backupdownload]').click()]);
  expect(require('fs').readFileSync(await dl.path(), 'utf8')).toContain('kept text {');
  await page.locator('#backupWarn button[data-backupdelete]').click();
  await expect(page.locator('#backupWarn')).toBeHidden();
  expect(await page.evaluate(() => [localStorage.getItem(KEY), Object.keys(localStorage).filter(k => k.includes('damaged-backup')).length])).toEqual([null, 0]);
  // and New
  await plant(page, 'again damaged {');
  await page.evaluate(() => change(() => { D.info.client = 'x'; })); // now a backup exists
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.includes('damaged-backup')).length)).toBe(1);
  await page.evaluate(() => go(9)); await page.locator('#side button[data-new]').click();
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter(k => k.includes('damaged-backup')).length)).toBe(0);
});

test('hiding the page does not write over what another window saved; a page restored from the back/forward cache notices it', async ({ page }) => {
  await loadGolden(page);
  const theirs = await page.evaluate(() => { const d = JSON.parse(JSON.stringify(D)); d.info.client = 'theirs'; const t = JSON.stringify(d); localStorage.setItem(KEY + '.by', 'another-window'); localStorage.setItem(KEY, t); return t; }); // no storage event arrives (as in a page that was frozen)
  await page.evaluate(() => { D.info.client = 'mine, unsaved'; Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); dispatchEvent(new Event('visibilitychange')); });
  expect(await page.evaluate(() => localStorage.getItem(KEY))).toBe(theirs);
  expect(await page.evaluate(() => readOnly)).toBe(false);
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  expect(await page.evaluate(() => readOnly)).toBe(true);
});

// ---- twenty-second audit of PR 52: "Delete saved backup" must never delete what another window saved ----
test('two real windows: after the other window saved, this window\'s Delete saved backup is refused and nothing of the other window is deleted', async ({ page }) => {
  await plantInit(page); await page.goto('/index.html'); page.on('dialog', d => d.accept());
  await plant(page, 'unreadable text {');
  await expect(page.locator('#backupWarn')).toBeVisible();
  const y = await page.context().newPage(); await y.goto('/index.html'); // boots on the same unreadable saved drawing
  await y.evaluate(() => change(() => { D.info.client = 'saved by the other window'; })); // writes the backup and its own drawing
  await expect.poll(() => page.evaluate(() => readOnly)).toBe(true);
  await expect(page.locator('#backupWarn')).toBeHidden();
  expect(await page.evaluate(() => deleteBackups())).toBe(false);
  await page.evaluate(() => document.querySelector('#backupWarn button[data-backupdelete]').click()); // even a click on the (hidden) button
  expect(await y.evaluate(() => [JSON.parse(localStorage.getItem(KEY)).info.client, localStorage.getItem(KEY + '.damaged-backup')])).toEqual(['saved by the other window', 'unreadable text {']);
  await y.close();
});

test('Delete saved backup removes the saved drawing only while it is still exactly the unreadable text', async ({ page }) => {
  await plantInit(page); await page.goto('/index.html');
  await plant(page, 'unreadable text {');
  await page.evaluate(() => localStorage.setItem(KEY, 'something saved meanwhile')); // changed on disk (no event arrives)
  expect(await page.evaluate(() => deleteBackups())).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem(KEY))).toBe('something saved meanwhile');
  await plant(page, 'second unreadable {');
  expect(await page.evaluate(() => deleteBackups())).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem(KEY))).toBeNull();
});

test('save() looks at the disk first: if another window wrote since, it does not write, and a failed drawing write leaves no false "who wrote it" mark', async ({ page }) => {
  await loadGolden(page);
  const theirs = await page.evaluate(() => { localStorage.setItem(KEY + '.by', 'another-window'); localStorage.setItem(KEY, 'their drawing text'); return 'their drawing text'; }); // no storage event
  expect(await page.evaluate(() => save())).toBe(false);
  expect(await page.evaluate(() => [localStorage.getItem(KEY), readOnly])).toEqual([theirs, true]);
  await loadGolden(page);
  await page.evaluate(() => { localStorage.setItem(KEY + '.by', 'older-writer'); knownBy = 'older-writer'; }); // the drawing on disk was last written by someone else, and this page knows that
  const by = 'older-writer';
  await page.evaluate(() => { D.info.client = 'A change that must fail to save'; }); // round 24: a save with nothing new writes nothing, so this save has a real change to write
  await page.evaluate(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'vastudraw.app') throw new DOMException('full', 'QuotaExceededError'); return o.apply(this, arguments); }; });
  expect(await page.evaluate(() => save())).toBe(false);
  expect(await page.evaluate(() => [localStorage.getItem(KEY + '.by'), foreignOnDisk(), readOnly])).toEqual([by, false, false]);
});

test('putting the photos back after a refused drawing save (transact): done when they are still the ones this window committed, left alone when another window changed them', async ({ page }) => {
  // VDRW 1.1.0 round 26: the photo step and the drawing save are one transact; the photo set is put back only if it is still what this window wrote
  await page.goto('/index.html'); await otherPlan(page);
  const rowA = { id: 'A', floor: 'f1', stage: 'before', at: 'w1', src: PNG }, rowB = { id: 'B', floor: 'f1', stage: 'before', at: 'w2', src: PNG };
  const failKey = () => page.evaluate(() => { const o = Storage.prototype.setItem; window.__o = o; Storage.prototype.setItem = function (k, v) { if (k === KEY) throw new DOMException('full', 'QuotaExceededError'); return o.apply(this, arguments); }; });
  // 1: this window committed A; the drawing cannot be saved: the photos go back to nothing
  await failKey();
  await page.evaluate(async a => { await transact('Test', async () => { await photoStore.apply([{ op: 'put', row: a }]); D.info.client = 'Changed'; }); }, rowA);
  expect(await dbIds(page)).toBe('');
  await page.evaluate(() => { Storage.prototype.setItem = window.__o; });
  // 2: another window added B meanwhile: nothing is overwritten and the user is told
  await failKey();
  await page.evaluate(async ([a, b]) => { await transact('Test', async () => { await photoStore.apply([{ op: 'put', row: a }]); await store('readwrite', s => s.put(b)); D.info.client = 'Changed again'; }); }, [rowA, rowB]);
  expect(await dbIds(page)).toBe('A,B');
  await expect(page.locator('#toast')).toContainText('left as they are');
  expect(await page.evaluate(() => readOnly)).toBe(false);   // round 29: a refused save with photos left alone does not switch the window to read-only
  await page.evaluate(() => { Storage.prototype.setItem = window.__o; });
});

test('a saved drawing that Open refuses (a screen cannot be built from it) is also treated as damaged at start-up: kept, and backed up before the first write', async ({ page }) => {
  await plantInit(page); await page.goto('/index.html');
  const odd = goldenDrawing(); odd.printed = 5; // passes the shape checks; only building the screens fails
  page.on('dialog', d => d.accept()); await page.evaluate(() => go(9));
  await page.locator('#side input[data-open]').setInputFiles(fileOf(odd, []));
  await expect(page.locator('#toast')).toContainText('not a Vastu Draw drawing'); // Open refuses it
  await plant(page, JSON.stringify(odd));
  await expect(page.locator('#toast')).toContainText('could not be shown');
  expect(await page.evaluate(() => P().walls.length)).toBe(0);
  await expect(page.locator('#backupWarn')).toBeVisible();
  await page.evaluate(() => change(() => { D.info.client = 'first real change'; }));
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem(KEY + '.damaged-backup')).printed)).toBe(5);
});

// Project VDRW. Version 1.4.0. Change CHG-VDRW-20261226-001. Date 2026-12-26.
// Purpose: the guided screen at phone width: wording of step 1, Next switched off with a reason until a step is complete,
// the practice drawing, and the "Photo not clear, retake" warning with a clear and a blurred picture.
const { test, expect } = require('@playwright/test');

/* a simple made-up plan as a picture, sharp or blurred */
const planPng = (page, blur) => page.evaluate(px => {
  const c = document.createElement('canvas'); c.width = 1000; c.height = 800;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1000, 800);
  g.filter = px ? `blur(${px}px)` : 'none';
  g.strokeStyle = '#000'; g.lineWidth = 8; g.strokeRect(190, 150, 620, 500); g.strokeRect(190, 150, 310, 250);
  return c.toDataURL('image/png').split(',')[1];
}, blur);
const give = async (page, blur) => page.locator('#side input[data-upload]').nth(2)
  .setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(await planPng(page, blur), 'base64') });

for (const viewport of [{ width: 360, height: 740 }, { width: 480, height: 900 }]) {
  test.describe(`guided screen at ${viewport.width} x ${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('step 1: wording, three options and the sample are on screen; Next says why it is off', async ({ page }) => {
      await page.goto('/index.html');
      await expect(page.locator('#hint h1')).toHaveText('Step 1: Upload the drawing');
      await expect(page.locator('#hint')).toContainText('Do now:');
      await expect(page.locator('#hint p.no')).toContainText("Don't do:");
      const big = page.locator('#side button.bigpick');
      await expect(big.locator('b')).toHaveText(['Option 1 - Take a photo of the drawing', 'Option 2 - Upload a PDF of the drawing', 'Option 3 - Upload an image of the drawing']);
      for (const b of [...await big.all(), page.locator('#side button[data-sample]')]) {
        const box = await b.boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(56);
        expect(box.y + box.height, 'no scrolling needed').toBeLessThan((await page.locator('#why').boundingBox()).y);
      }
      await expect(page.locator('#steps button')).toHaveCount(10);
      await expect(page.locator('#next')).toBeDisabled();
      await expect(page.locator('#why')).toHaveText('Next opens after you add a drawing.');
      await page.locator('#steps button').nth(4).click();
      await expect(page.locator('#toast')).toHaveText('First finish step 1: Upload the drawing.');
      await expect(page.locator('#hint h1')).toHaveText('Step 1: Upload the drawing');
    });

    test('the sample is labelled, steps open one by one, and the user can switch to their own', async ({ page }) => {
      await page.goto('/index.html');
      await page.locator('#side button[data-sample]').click();
      await expect(page.locator('#hint')).toContainText('SAMPLE, not yours');
      await expect(page.locator('#next')).toBeDisabled();
      await expect(page.locator('#why')).toContainText('These walls are right');
      await page.locator('#side button[data-wallsok]').click();
      await page.locator('#next').click();
      await expect(page.locator('#hint h1')).toContainText('Step 3: Rooms and doors');
      await expect(page.locator('#steps button').nth(1)).toHaveClass('done');
      await page.locator('#next').click();
      await page.locator('#next').click();
      await expect(page.locator('#why')).toContainText('Confirm centre');
      await page.locator('#side button[data-confirm]').click();
      await expect(page.locator('#next')).toBeEnabled();
      await page.locator('#steps button').nth(0).click();
      await expect(page.locator('#hint h1')).toContainText('Step 1: Upload the drawing');
      page.once('dialog', d => d.accept());
      await page.getByRole('button', { name: 'Use my drawing' }).click();
      await expect(page.locator('#hint')).not.toContainText('SAMPLE');
      await expect(page.locator('#side button[data-sample]')).toBeVisible();
    });

    test('a clear picture gets "Use this"; a blurred one gets the retake warning and can still be used', async ({ page }) => {
      await page.goto('/index.html');
      await give(page, 0);
      await expect(page.locator('#reader [data-r="upright"]')).toHaveText('Use this');
      await expect(page.locator('#reader [data-r="another"]')).toBeVisible();
      await expect(page.locator('#reader')).not.toContainText('Photo not clear');
      await page.locator('#reader [data-r="cancel"]').click();
      await give(page, 9);
      await expect(page.locator('#reader')).toContainText('Photo not clear, retake');
      await expect(page.locator('#reader')).toContainText('It is blurred.');
      await expect(page.locator('#reader [data-r="retake"]')).toBeVisible();
      await page.locator('#reader [data-r="anyway"]').click();
      await expect(page.locator('#reader [data-r="upright"]')).toBeVisible();
    });

    test('every button named in the guidance is fully in sight, and walls you draw are kept by the sample button', async ({ page }) => {
      await page.goto('/index.html');
      const named = () => page.evaluate(() => [...(document.querySelector('#hint p').textContent + document.querySelector('#why').textContent).matchAll(/“([^”]+)”/g)]
        .map(m => m[1]).filter(name => {
          const el = [...document.querySelectorAll('button,.btn')].find(e => e.textContent.includes(name) && e.checkVisibility());
          if (!el) return true;
          const r = el.getBoundingClientRect(), x = r.left + r.width / 2;
          return !(el.contains(document.elementFromPoint(x, r.top + 4)) && el.contains(document.elementFromPoint(x, r.bottom - 4)));
        }));
      const check = async where => expect(await named(), where).toEqual([]);
      for (const n of [0, 1, 4, 9]) { await page.evaluate(k => go(k), n); await check(`empty, step ${n + 1}`); }
      await page.evaluate(() => go(0));
      await page.locator('#side button[data-sample]').click();
      for (const n of [1, 2]) { await page.evaluate(k => go(k), n); await check(`suggested walls, step ${n + 1}`); }
      await page.evaluate(() => go(1));
      await page.locator('#side button[data-wallsok]').click();
      for (let n = 2; n < 10; n++) { await page.evaluate(k => go(k), n); await check(`step ${n + 1}`); }
      await expect(page.locator('#startAgain')).toHaveText('Use my drawing');
      await page.evaluate(() => change(() => addWall({ x: 800, y: 0 }, { x: 800, y: 200 })));
      await expect(page.locator('#startAgain')).toHaveText('Start again');
      let asked = '';
      page.once('dialog', d => { asked = d.message(); d.dismiss(); });
      const walls = await page.evaluate(() => P().walls.length);
      await page.locator('#startAgain').click();
      expect(asked).toContain('will be removed');
      expect(await page.evaluate(() => P().walls.length)).toBe(walls);
    });

    test('a wrong kind of file is refused in plain words', async ({ page }) => {
      await page.goto('/index.html');
      await page.locator('#side input[data-upload]').nth(2).setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
      await expect(page.locator('#reader')).toContainText('This kind of file cannot be used.');
    });
  });
}

/* 1.4.0 audit: nothing the user has to read or fill in lies under a button or off the panel, at the smallest phone */
test.describe('nothing is covered at 360 x 740', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  /* true when the control is on screen and nothing lies over its middle or near its four edges */
  const clear = loc => loc.evaluate(el => {
    document.querySelector('#toast').hidden = true;
    const t = el.closest('label') || el;
    t.scrollIntoView({ block: 'nearest' });
    const r = t.getBoundingClientRect();
    return [[r.width / 2, r.height / 2], [r.width / 2, 3], [r.width / 2, r.height - 3], [3, r.height / 2], [r.width - 3, r.height / 2]]
      .every(([x, y]) => { const at = document.elementFromPoint(r.left + x, r.top + y); return !!at && (t === at || t.contains(at)); });
  });
  const sample = async page => { await page.goto('/index.html'); await page.locator('#side button[data-sample]').click(); };

  test('step 2: the explanation and the confirm button are both in sight', async ({ page }) => {
    await sample(page);
    /* asked again until true: the panel is rebuilt by the redraw that follows loading the sample, and a check that caught the
       old button (no longer on the page) failed once in CI. A covered button stays false and still fails. */
    await expect.poll(() => clear(page.locator('#side button[data-wallsok]'))).toBe(true);
    await expect.poll(() => clear(page.locator('#side p.warn'))).toBe(true);
  });

  test('steps 5 and 6: every box can be filled in, and the confirm button stays in sight', async ({ page }) => {
    await sample(page);
    await page.locator('#side button[data-wallsok]').click();
    await page.evaluate(() => go(4));
    for (const box of await page.locator('#side input[data-count]').all()) {
      await box.check();
      expect(await clear(box)).toBe(true);
    }
    expect(await clear(page.locator('#side button[data-confirm]'))).toBe(true);
    await page.locator('#side button[data-confirm]').click();
    await page.evaluate(() => go(5));
    const boxes = page.locator('#side input[data-read], #side input[data-declination]');
    expect(await boxes.count()).toBe(7);
    for (let i = 0; i < 7; i++) {
      const box = boxes.nth(i);
      await box.fill(i < 3 ? '90' : i < 6 ? '270' : '0');
      expect(await clear(box), `box ${i + 1}`).toBe(true);
      expect(await clear(page.locator('#side button[data-mapped]')), 'Confirm North').toBe(true);
    }
  });

  test('step 10: every box can be filled in with nothing over it', async ({ page }) => {
    await sample(page);
    await page.evaluate(() => { go(1); });
    await page.locator('#side button[data-wallsok]').click();
    await page.evaluate(() => go(9));
    expect(await clear(page.locator('#side button[data-report]'))).toBe(true);
    for (const box of await page.locator('#side input[data-info], #side textarea[data-info]').all()) {
      if (await box.getAttribute('type') === 'date') continue;
      await box.fill('Test');
      expect(await clear(box)).toBe(true);
    }
  });

  test('step 3: "Real length" is fully in sight when the guidance or panel names it', async ({ page }) => {
    await sample(page);
    await page.locator('#side button[data-wallsok]').click();
    await page.evaluate(() => { change(() => { D.measured = false; }); go(2); });
    for (const tool of await page.locator('#tools button').all()) {
      const r = await tool.boundingBox();
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.width).toBeLessThanOrEqual(360.5);
    }
  });

  test('the SAMPLE mark goes once the user draws a wall or adds a floor', async ({ page }) => {
    await sample(page);
    await page.locator('#side button[data-wallsok]').click();
    await page.evaluate(() => change(() => addWall({ x: 800, y: 0 }, { x: 800, y: 200 })));
    await expect(page.locator('#hint')).not.toContainText('SAMPLE');
    expect(await page.evaluate(() => !!D.sample)).toBe(false);
    await page.evaluate(() => { D = fresh(); go(0); });
    await page.locator('#side button[data-sample]').click();
    await page.evaluate(() => { addFloor(false); });
    expect(await page.evaluate(() => !!D.sample)).toBe(false);
  });

  test('leaving the sample names what goes, and typed details are kept', async ({ page }) => {
    await page.goto('/index.html');
    await page.evaluate(() => { D.info.client = 'Asha Test'; });
    await page.locator('#side button[data-sample]').click();
    expect(await page.evaluate(() => D.info.client)).toBe('Asha Test');
    await page.locator('#side button[data-wallsok]').click();
    await page.evaluate(() => change(() => { D.items.push({ id: D.plan.next++, no: 1, name: 'Bed', x: 100, y: 100, l: 6, w: 5, h: 3, rot: 0, face: null, colour: '#888888', note: '' }); }));
    let asked = '';
    page.once('dialog', d => { asked = d.message(); d.accept(); });
    await page.locator('#startAgain').click();
    await expect.poll(() => page.evaluate(() => D.plan.walls.length)).toBe(0);
    expect(asked).toContain('1 item');
    expect(await page.evaluate(() => D.info.client)).toBe('Asha Test');
  });
});

/* 1.4.0 second audit: with the bigger panel nothing lies over a button, at tall and short phones */
for (const height of [740, 640]) {
  test.describe(`bigger panel at 360 x ${height}`, () => {
    test.use({ viewport: { width: 360, height }, hasTouch: true, isMobile: true });
    /* every button outside the panel, and every button of the panel once scrolled to, is the thing under its own middle */
    const covered = page => page.evaluate(() => {
      document.querySelector('#toast').hidden = true;
      const out = [];
      for (const el of document.querySelectorAll('header button, header a, #steps button, #tools button, #handle, footer button, #side button')) {
        if (!el.checkVisibility()) continue;
        /* a panel the user has hidden shows none of its buttons */
        if (el.closest('#side') && !document.querySelector('#side').clientHeight) continue;
        if (el.closest('#side')) el.scrollIntoView({ block: 'nearest' });
        else if (el.closest('#tools')) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        const r = el.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!at || !(el === at || el.contains(at))) out.push((el.textContent.trim() || el.id) + ' under ' + (at ? at.id || at.tagName : 'nothing'));
      }
      document.querySelector('#side').scrollTop = 0;
      return out;
    });
    /* the rows of the screen follow each other: none starts before the one above ends */
    const overlaps = page => page.evaluate(() => {
      const box = s => document.querySelector(s).getBoundingClientRect(), bad = [];
      for (const [a, b] of [['#hint', 'main'], ['main', 'footer'], ['#board', '#handle'], ['#handle', '#side']])
        if (box(a).bottom > box(b).top + 1) bad.push(`${a} over ${b}`);
      if (box('#side').bottom > box('footer').top + 1) bad.push('#side over footer');
      return bad;
    });

    test('every button is clickable on every step', async ({ page }) => {
      test.setTimeout(240000);
      await page.goto('/index.html');
      await page.locator('#side button[data-sample]').click();
      const look = async where => {
        expect(await covered(page), where).toEqual([]);
        expect(await overlaps(page), where).toEqual([]);
      };
      const sizes = async where => {
        for (const size of ['normal', 'bigger', 'hidden']) {
          await look(`${where}, panel ${size}`);
          await page.locator('#handle').click();
        }
      };
      await sizes('step 2 suggested');
      await page.locator('#side button[data-wallsok]').click();
      for (let n = 1; n < 9; n++) {
        await page.evaluate(k => go(k), n);
        await sizes(`step ${n + 1}`);
      }
      await page.evaluate(() => go(5));
      await page.locator('#handle').click();
      await page.locator('#side input[data-northfrom="hand"]').check();
      await page.locator('#side button[data-mapped]').click();
      expect(await page.evaluate(() => D.mapped)).toBe(true);
    });
  });
}

// Project VDRW. Version: unreleased (after 1.6.0). Change CHG-VDRW-20261231-MINOR (audit VDR-11). Date 2026-12-31.
// Purpose: run the app under the exact Content-Security-Policy written in _headers and fail if the browser blocks anything.
// Why: the test web server does not read _headers, so the policy is added to every answer here.
const fs = require('fs'), path = require('path');
const { test, expect } = require('@playwright/test');
const { loadGolden } = require('./helpers');

const POLICY = fs.readFileSync(path.join(__dirname, '..', '_headers'), 'utf8').match(/Content-Security-Policy: (.*)/)[1].trim();
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

test('the app, a picture, a PDF and the text reader work under the policy', async ({ page, context }) => {
  test.setTimeout(180000);
  const blocked = [], errors = [];
  await context.route('**/*', async route => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, headers: { ...answer.headers(), 'content-security-policy': POLICY } });
  });
  // each message carries the step it happened in, so a failure says where to look
  let step = 'start';
  page.on('pageerror', e => errors.push(step + ': ' + e));
  page.on('console', m => { if (/Content Security Policy/i.test(m.text())) blocked.push(step + ': ' + m.text() + ' ' + (m.location().url || '')); });
  await context.addInitScript(() => document.addEventListener('securitypolicyviolation', e => console.log('Content Security Policy blocked ' + e.violatedDirective + ' ' + e.blockedURI + ' at ' + e.sourceFile + ':' + e.lineNumber + ' ' + e.sample)));

  // the control, in its own page: the policy really is in force (a script written into the page must not run)
  const control = await context.newPage();
  await control.goto('/index.html');
  const ran = await control.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.inlineRan = true'; document.head.appendChild(s); return !!window.inlineRan; });
  expect(ran, 'an inline script is refused').toBe(false);
  await control.close();

  // a saved plan, then a picture through the upload box
  step = 'saved plan';
  await loadGolden(page);
  step = 'picture upload';
  await page.goto('/index.html');
  await page.evaluate(() => go(1));
  await page.locator('input[data-upload]').setInputFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
  await expect(page.locator('canvas.page').first()).toBeVisible({ timeout: 20000 });

  step = 'text reader and PDF';
  // the same steps import.js takes for the text reader (WebAssembly in a background worker) and for a PDF
  const done = await page.evaluate(async () => {
    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/ort.wasm.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    ort.env.wasm.wasmPaths = new URL('vendor/', location.href).href;
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = true;
    await ort.InferenceSession.create('models/det.onnx');
    await ort.InferenceSession.create('models/rec.onnx');
    const pdfjs = await import('./vendor/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.mjs';
    const source = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]/Resources<</Font<</F<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>>>>>/Contents 4 0 R>>endobj\n4 0 obj<</Length 36>>stream\nBT /F 12 Tf 20 100 Td (HALL) Tj ET\nendstream endobj\ntrailer<</Root 1 0 R>>\n%%EOF';
    const pdf = await pdfjs.getDocument({ data: new TextEncoder().encode(source) }).promise;
    const sheet = await pdf.getPage(1), viewport = sheet.getViewport({ scale: 1 }), canvas = document.createElement('canvas');
    canvas.width = viewport.width; canvas.height = viewport.height;
    await sheet.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    return canvas.toDataURL().startsWith('data:image/');
  });
  expect(done).toBe(true);
  expect(blocked, 'nothing the app needs was blocked').toEqual([]);
  expect(errors, 'no page errors').toEqual([]);
});

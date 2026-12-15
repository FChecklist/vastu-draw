// Project VDRW. Version 1.1.0. Change CHG-VDRW-20261214-001. Run: node --test deploy.test.js
// Purpose: the files the app cannot work without (deploy-required.json) must exist, have the recorded size, be under the Pages
// 25 MiB limit, and must not be matched by .assetsignore. Live 1.0.8 had no models/ folder (404), so the text reader could not start.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const required = Object.entries(JSON.parse(read('deploy-required.json'))).filter(([k]) => !k.startsWith('_'));
const patterns = read('.assetsignore').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
const globToRe = g => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
const ignored = p => patterns.some(g => g.endsWith('/') ? p.startsWith(g) : globToRe(g).test(p) || globToRe(g).test(path.basename(p)));

test('the files the app needs (text reader models, ONNX and PDF engines) are present with the recorded size', () => {
  assert.ok(required.length >= 8);
  for (const [file, size] of required) {
    assert.ok(fs.existsSync(path.join(__dirname, file)), file + ' is missing');
    assert.equal(fs.statSync(path.join(__dirname, file)).size, size, file + ' has a different size than deploy-required.json');
    assert.ok(size < 25 * 1024 * 1024, file + ' is over the Pages 25 MiB limit');
  }
});
test('.assetsignore does not exclude any file the app needs', () => {
  for (const [file] of required) assert.equal(ignored(file), false, file + ' is excluded by .assetsignore');
  assert.equal(ignored('models/det.onnx'), false);
  assert.equal(ignored('docs/x.md'), true, 'the matcher itself works: docs/ is excluded');
});
test('the models are the ones import.js loads', () => {
  const src = read('import.js');
  for (const f of ['models/det.onnx', 'models/rec.onnx', 'models/dict.json']) assert.ok(src.includes(f), f + ' is not used by import.js any more: update deploy-required.json');
});

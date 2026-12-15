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

// The real thing: build the upload folder with build_upload.py and check THAT folder (python must be on the path, as in CI).
const { spawnSync } = require('child_process'), os = require('os');
const py = args => spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['build_upload.py', ...args], { cwd: __dirname, encoding: 'utf8' });
test('build_upload.py builds an upload folder that has every required file, and nothing from .assetsignore', () => {
  const dir = path.join(os.tmpdir(), 'vdrw-upload-' + process.pid + '-a');
  fs.rmSync(dir, { recursive: true, force: true });
  const r = py([dir]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const [file, size] of required) assert.equal(fs.statSync(path.join(dir, file)).size, size, file);
  assert.equal(fs.existsSync(path.join(dir, 'docs')), false); assert.equal(fs.existsSync(path.join(dir, '.github')), false);
  assert.equal(fs.existsSync(path.join(dir, 'models', 'det.onnx')), true);
  fs.rmSync(dir, { recursive: true, force: true });
});
test('a folder without models/ (or with a wrong size, or with an internal path) is refused by --verify-only', () => {
  const dir = path.join(os.tmpdir(), 'vdrw-upload-' + process.pid + '-b');
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(py([dir]).status, 0);
  fs.rmSync(path.join(dir, 'models'), { recursive: true });
  let r = py(['--verify-only', dir]); assert.equal(r.status, 1); assert.match(r.stdout, /models\/det\.onnx: not in the folder/);
  assert.equal(py([dir]).status, 0); /* rebuilt */
  fs.appendFileSync(path.join(dir, 'models', 'dict.json'), ' ');
  r = py(['--verify-only', dir]); assert.equal(r.status, 1); assert.match(r.stdout, /dict\.json/);
  assert.equal(py([dir]).status, 0);
  fs.mkdirSync(path.join(dir, 'docs')); fs.writeFileSync(path.join(dir, 'docs', 'x.md'), 'x');
  r = py(['--verify-only', dir]); assert.equal(r.status, 1); assert.match(r.stdout, /must not be uploaded/);
  fs.rmSync(dir, { recursive: true, force: true });
});
test('build_upload.py will not wipe a folder it did not make', () => {
  const dir = path.join(os.tmpdir(), 'vdrw-upload-' + process.pid + '-c');
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'mine.txt'), 'keep');
  const r = py([dir]); assert.equal(r.status === 0, false); assert.equal(fs.existsSync(path.join(dir, 'mine.txt')), true);
  fs.rmSync(dir, { recursive: true, force: true });
});

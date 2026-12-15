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
// --allow-dirty: these tests are about the folder checks, so they also run on a working copy with uncommitted edits (CI is clean and runs the strict build).
const { spawnSync } = require('child_process'), os = require('os');
const py = args => spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['build_upload.py', ...args], { cwd: __dirname, encoding: 'utf8' });
const tmp = n => path.join(os.tmpdir(), 'vdrw-upload-' + process.pid + '-' + n);
const clean = d => { fs.rmSync(d, { recursive: true, force: true }); fs.rmSync(d + '.vdrw-mark', { force: true }); };
const walk = (d, base = d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name), base) : [path.relative(base, path.join(d, e.name)).split(path.sep).join('/')]);

test('build_upload.py builds an upload folder that has every required file and none of the denied ones', () => {
  const dir = tmp('a'); clean(dir);
  const r = py(['--allow-dirty', dir]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const [file, size] of required) assert.equal(fs.statSync(path.join(dir, file)).size, size, file);
  const files = walk(dir);
  for (const bad of ['e2e/', 'docs/', '.github/', 'project/', 'sync-relay/', 'node_modules/'])
    assert.equal(files.some(f => f.startsWith(bad)), false, bad + ' is in the upload folder');
  for (const bad of ['package.json', 'package-lock.json', 'playwright.config.js', '.gitignore', '.gitattributes', '.assetsignore', 'build_upload.py', 'deploy.test.js', 'deploy-required.json'])
    assert.equal(files.includes(bad), false, bad + ' is in the upload folder');
  assert.equal(files.some(f => f.startsWith('e2e/fixtures')), false, 'test fixtures are in the upload folder');
  assert.equal(fs.existsSync(dir + '.vdrw-mark'), true, 'the mark file sits next to the folder, not in it');
  assert.ok(files.includes('models/det.onnx') && files.includes('index.html'));
  clean(dir);
});
test('a folder without models/, with a wrong size, an internal path, a test file or an unexpected top-level file is refused by --verify-only', () => {
  const dir = tmp('b'); clean(dir);
  assert.equal(py(['--allow-dirty', dir]).status, 0);
  const check = why => { const r = py(['--verify-only', dir]); assert.equal(r.status, 1, why); return r.stdout; };
  fs.rmSync(path.join(dir, 'models'), { recursive: true }); assert.match(check('no models'), /models\/det\.onnx: not in the folder/);
  clean(dir); assert.equal(py(['--allow-dirty', dir]).status, 0);
  fs.appendFileSync(path.join(dir, 'models', 'dict.json'), ' '); assert.match(check('size'), /dict\.json/);
  clean(dir); assert.equal(py(['--allow-dirty', dir]).status, 0);
  fs.mkdirSync(path.join(dir, 'e2e')); fs.writeFileSync(path.join(dir, 'e2e', 'x.spec.js'), 'x'); assert.match(check('e2e'), /e2e\/x\.spec\.js: must not be uploaded/);
  fs.rmSync(path.join(dir, 'e2e'), { recursive: true });
  for (const f of ['package.json', 'playwright.config.js', 'DEPLOYS.md', 'build_upload.py']) { fs.writeFileSync(path.join(dir, f), 'x'); assert.match(check(f), new RegExp(f.replace('.', '\\.') + ': must not be uploaded')); fs.rmSync(path.join(dir, f)); }
  fs.writeFileSync(path.join(dir, 'notes.txt'), 'x'); assert.match(check('top-level'), /notes\.txt: not an expected top-level file/); fs.rmSync(path.join(dir, 'notes.txt'));
  fs.writeFileSync(path.join(dir, 'draft-notes.html'), 'x'); assert.match(check('named'), /draft-notes\.html: not an expected top-level file/); fs.rmSync(path.join(dir, 'draft-notes.html')); /* top-level files are allowed by name, not by extension */
  fs.mkdirSync(path.join(dir, 'secret')); fs.writeFileSync(path.join(dir, 'secret', 'a.html'), 'x'); assert.match(check('folder'), /folder 'secret' is not one the app serves/);
  clean(dir);
});
test('build_upload.py will not wipe a folder it did not make', () => {
  const dir = tmp('c'); clean(dir); fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'mine.txt'), 'keep');
  const r = py(['--allow-dirty', dir]); assert.equal(r.status === 0, false); assert.equal(fs.existsSync(path.join(dir, 'mine.txt')), true);
  clean(dir);
});
test('.assetsignore itself keeps the tests and tool files out (and the deny list does not depend on it)', () => {
  for (const f of ['e2e/x.spec.js', 'package.json', 'package-lock.json', 'playwright.config.js', '.gitignore', '.gitattributes', '.assetsignore'])
    assert.equal(ignored(f), true, f + ' should be in .assetsignore');
});
test('the fixtures hold made-up data only (no e-mail address, no phone-like number)', () => {
  for (const f of fs.readdirSync(path.join(__dirname, 'e2e', 'fixtures'))) {
    const t = read('e2e/fixtures/' + f);
    assert.equal(/[\w.+-]+@[\w-]+\.[\w.]+/.test(t), false, f + ' has an e-mail address');
    assert.equal(/(?<![\d.])\d{10}(?![\d.])/.test(t.replace(/"src":"[^"]*"/g, '')), false, f + ' has a phone-like number');
  }
});
test('a file of 25 MiB or more anywhere in the folder is refused (the Pages limit)', () => {
  const dir = tmp('d'); clean(dir); assert.equal(py(['--allow-dirty', dir]).status, 0);
  fs.writeFileSync(path.join(dir, 'models', 'big.bin'), Buffer.alloc(25 * 1024 * 1024));
  const r = py(['--verify-only', dir]); assert.equal(r.status, 1); assert.match(r.stdout, /big\.bin: 25 MiB or more/);
  clean(dir);
});
test('a build with an uncommitted change is refused, and the folder built earlier is left as it was', () => {
  const dir = tmp('e'); clean(dir); assert.equal(py(['--allow-dirty', dir]).status, 0);
  const f = path.join(__dirname, 'robots.txt'), keep = fs.readFileSync(f);
  try {
    fs.appendFileSync(f, '# edit\n');
    const r = py([dir]); assert.equal(r.status, 1); assert.match(r.stdout + r.stderr, /robots\.txt/);
    assert.equal(fs.existsSync(path.join(dir, 'models', 'det.onnx')), true, 'the earlier folder was deleted before the refusal');
  } finally { fs.writeFileSync(f, keep); }
  clean(dir);
});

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
  for (const [file, want] of required) {
    const size = want.size;
    assert.ok(fs.existsSync(path.join(__dirname, file)), file + ' is missing');
    assert.equal(fs.statSync(path.join(__dirname, file)).size, size, file + ' has a different size than deploy-required.json');
    assert.equal(require('crypto').createHash('sha256').update(fs.readFileSync(path.join(__dirname, file))).digest('hex'), want.sha256, file + ' has different content than deploy-required.json');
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
const py = args => spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['build_upload.py', ...args], { cwd: __dirname, encoding: 'utf8', env: { ...process.env, VDRW_TEST: '1' } });
const tmp = n => path.join(os.tmpdir(), 'vdrw-upload-' + process.pid + '-' + n);
const clean = d => { fs.rmSync(d, { recursive: true, force: true }); fs.rmSync(d + '.vdrw-mark', { force: true }); };
const walk = (d, base = d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name), base) : [path.relative(base, path.join(d, e.name)).split(path.sep).join('/')]);

test('build_upload.py builds an upload folder that has every required file and none of the denied ones', () => {
  const dir = tmp('a'); clean(dir);
  const r = py(['--allow-dirty', dir]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const [file, want] of required) assert.equal(fs.statSync(path.join(dir, file)).size, want.size, file);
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
test('a build is refused when git reports an edit (staged or not) or a new file that would be served, and an earlier folder is left as it was', () => {
  // a separate checkout of the last commit, so the working copy of this repository is never touched
  const wt = tmp('wt'), out = tmp('wtout'); clean(wt); clean(out);
  assert.equal(spawnSync('git', ['worktree', 'add', '--detach', wt, 'HEAD'], { cwd: __dirname, encoding: 'utf8' }).status, 0);
  try {
    const run = (...a) => spawnSync(process.platform === 'win32' ? 'python' : 'python3', [path.join(__dirname, 'build_upload.py'), '--root', wt, ...a], { encoding: 'utf8' }); // no VDRW_TEST here: a strict run
    fs.mkdirSync(path.join(out, 'models'), { recursive: true }); fs.writeFileSync(path.join(out, 'models', 'keep.txt'), 'k'); fs.writeFileSync(out + '.vdrw-mark', 'x');
    fs.appendFileSync(path.join(wt, 'robots.txt'), '# unstaged edit\n');
    let r = run(out); assert.equal(r.status, 1); assert.match(r.stdout + r.stderr, /robots\.txt/);
    assert.equal(fs.existsSync(path.join(out, 'models', 'keep.txt')), true, 'the earlier folder was deleted before the refusal');
    spawnSync('git', ['checkout', '--', 'robots.txt'], { cwd: wt });
    fs.appendFileSync(path.join(wt, 'robots.txt'), '# staged edit\n'); spawnSync('git', ['add', 'robots.txt'], { cwd: wt });
    r = run(out); assert.equal(r.status, 1, 'a staged but uncommitted edit must be refused'); assert.match(r.stdout + r.stderr, /robots\.txt/);
    spawnSync('git', ['reset', '--hard', '-q'], { cwd: wt });
    fs.writeFileSync(path.join(wt, 'draft-notes.html'), 'x');
    r = run(out); assert.equal(r.status, 1, 'a new untracked file that would be served must be reported'); assert.match(r.stdout + r.stderr, /draft-notes\.html/);
    fs.rmSync(path.join(wt, 'draft-notes.html'));
    fs.appendFileSync(path.join(wt, '.assetsignore'), '# changed\n'); // a file that decides what is built counts as an edit too
    r = run(out); assert.equal(r.status, 1); assert.match(r.stdout + r.stderr, /\.assetsignore/);
    spawnSync('git', ['checkout', '--', '.assetsignore'], { cwd: wt });
    for (const f of ['deploy-required.json', 'build_upload.py']) { fs.appendFileSync(path.join(wt, f), ' '); r = run(out); assert.equal(r.status, 1, f); assert.match(r.stdout + r.stderr, new RegExp(f.replace('.', '\\.'))); spawnSync('git', ['checkout', '--', f], { cwd: wt }); }
    fs.writeFileSync(path.join(wt, 'e2e', 'scratch.spec.js'), 'x'); // a new file in a folder that is never served is not a reason to refuse
    r = run(out); assert.equal(r.status, 0, r.stdout + r.stderr); assert.doesNotMatch(r.stdout + r.stderr, /scratch\.spec/);
  } finally { spawnSync('git', ['worktree', 'remove', '--force', wt], { cwd: __dirname }); clean(wt); clean(out); }
});
test('every name in the allowed top-level list is kept by .assetsignore, and a built folder missing an app file, or a file the pages point to, fails', () => {
  const names = py(['--print-allow']).stdout.split('\n').filter(Boolean);
  assert.ok(names.length > 20);
  for (const n of names) assert.equal(ignored(n), false, n + ' is allowed top-level but .assetsignore would drop it');
  const dir = tmp('f'); clean(dir); assert.equal(py(['--allow-dirty', dir]).status, 0);
  fs.rmSync(path.join(dir, 'edit.js'));
  let r = py(['--verify-only', dir]); assert.equal(r.status, 1); assert.match(r.stdout, /edit\.js: an app file that must be in the folder is missing/); assert.match(r.stdout, /index\.html points to edit\.js/);
  clean(dir); assert.equal(py(['--allow-dirty', dir]).status, 0);
  fs.appendFileSync(path.join(dir, 'sample.html'), '<script src="nothere.js"></script>');
  r = py(['--verify-only', dir]); assert.equal(r.status, 1); assert.match(r.stdout, /sample\.html points to nothere\.js/);
  fs.writeFileSync(path.join(dir, 'README.md'), 'x'); r = py(['--verify-only', dir]); assert.match(r.stdout, /README\.md: must not be uploaded/);
  clean(dir);
});
test('a stray file inside models/ or vendor/ is refused, and so is a missing one', () => {
  const dir = tmp('g'); clean(dir); assert.equal(py(['--allow-dirty', dir]).status, 0);
  for (const f of ['models/old-det.onnx.bak', 'vendor/client-notes.md']) {
    fs.writeFileSync(path.join(dir, f), 'x');
    const r = py(['--verify-only', dir]); assert.equal(r.status, 1, f); assert.match(r.stdout, new RegExp(f.replace(/[.\/]/g, '\\$&') + ': not an expected file in'));
    fs.rmSync(path.join(dir, f));
  }
  fs.rmSync(path.join(dir, 'vendor', 'LICENSES.txt')); assert.match(py(['--verify-only', dir]).stdout, /vendor\/LICENSES\.txt: a file that must be in the folder is missing/);
  clean(dir);
});
test('--allow-dirty is refused outside the tests, and a build says whether HEAD is a tag', () => {
  const r = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['build_upload.py', '--allow-dirty', tmp('h')], { cwd: __dirname, encoding: 'utf8', env: { ...process.env, VDRW_TEST: '' } });
  assert.equal(r.status === 0, false); assert.match(r.stdout + r.stderr, /for the automatic tests only/);
  const dir = tmp('i'); clean(dir); const ok = py(['--allow-dirty', dir]); assert.match(ok.stdout, /HEAD is the tag|WARNING: HEAD is not a tagged release/); clean(dir);
});
test('the page-reference check reads unquoted, upper-case and srcset references and skips every scheme', () => {
  const dir = tmp('j'); clean(dir); assert.equal(py(['--allow-dirty', dir]).status, 0);
  fs.appendFileSync(path.join(dir, 'sample.html'), '<A HREF=other.html>x</A><img SRC="gone.png" srcset="a1.png 1x, a2.png 2x"><a href="tel:+000">t</a><a href="HTTPS://example.org/x.js">h</a><script src="//cdn.example/x.js"></script><a href="privacy.html/">p</a>');
  const r = py(['--verify-only', dir]); assert.equal(r.status, 1);
  for (const m of [/points to other\.html/, /points to gone\.png/, /points to a1\.png/, /points to a2\.png/, /points to privacy\.html\//]) assert.match(r.stdout, m);
  for (const m of [/points to tel:/, /HTTPS/i, /\/\/cdn/]) assert.doesNotMatch(r.stdout, m);
  clean(dir);
});
test('matching is case-sensitive (the same on Windows and Linux), and README.md and CHANGELOG.md are not in the built folder', () => {
  const t = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', "import build_upload as b; print(b.is_ignored('E2E/x.js', ['e2e/']), b.is_ignored('e2e/x.js', ['e2e/']), b.denied('Tool.PY'), b.denied('tool.py'))"], { cwd: __dirname, encoding: 'utf8' });
  assert.equal(t.stdout.trim(), 'False True False True');
  const dir = tmp('k'); clean(dir); assert.equal(py(['--allow-dirty', dir]).status, 0);
  assert.equal(fs.existsSync(path.join(dir, 'README.md')), false); assert.equal(fs.existsSync(path.join(dir, 'CHANGELOG.md')), false);
  clean(dir);
});
test('a model with the right size but other content is refused (SHA-256), and a folder that fails its own check is removed after a build', () => {
  const dir = tmp('l'); clean(dir); assert.equal(py(['--allow-dirty', dir]).status, 0);
  const f = path.join(dir, 'models', 'dict.json'), b = fs.readFileSync(f); b[5] = b[5] ^ 1; fs.writeFileSync(f, b); // same size, one bit different
  const r = py(['--verify-only', dir]); assert.equal(r.status, 1); assert.match(r.stdout, /dict\.json: the content is not the recorded one/);
  clean(dir);
});
test('a folder that fails its own check is removed after a build, and a half-built folder is removed if copying fails', () => {
  const run = (env, dir) => spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['build_upload.py', '--allow-dirty', dir], { cwd: __dirname, encoding: 'utf8', env: { ...process.env, VDRW_TEST: '1', ...env } });
  const a = tmp('m'); clean(a);
  let r = run({ VDRW_FORCE_BAD: '1' }, a); assert.equal(r.status, 1); assert.equal(fs.existsSync(a), false, 'the folder that failed its own check was left behind');
  clean(a);
  r = run({ VDRW_FORCE_COPY_FAIL: '1' }, a); assert.notEqual(r.status, 0); assert.equal(fs.existsSync(a), false, 'a half-built folder was left behind');
  clean(a);
});
test('--for-deploy refuses test switches and an untagged HEAD', () => {
  const dir = tmp('n'); clean(dir);
  const withEnv = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['build_upload.py', '--for-deploy', dir], { cwd: __dirname, encoding: 'utf8', env: { ...process.env, VDRW_TEST: '1' } });
  assert.equal(withEnv.status === 0, false); assert.match(withEnv.stdout + withEnv.stderr, /refuses test switches/);
  const clean_env = { ...process.env }; for (const k of Object.keys(clean_env)) if (k.startsWith('VDRW_')) delete clean_env[k];
  const untagged = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['build_upload.py', '--for-deploy', dir], { cwd: __dirname, encoding: 'utf8', env: clean_env });
  const tagged = spawnSync('git', ['describe', '--exact-match', '--tags', 'HEAD'], { cwd: __dirname, encoding: 'utf8' }).status === 0;
  /* round 29: not tag-dependent. A build is refused without a tag, or, when HEAD is tagged, it must carry the tag of this VERSION. */
  const text = untagged.stdout + untagged.stderr;
  /* 1.1.1: depends on nothing in the working copy: a refused build says FAIL and why; a build that passes must have a tag */
  if (untagged.status !== 0) {
    assert.match(text, /FAIL:/, 'a refused build says why');
    assert.equal(fs.existsSync(dir), false, 'a refused build left a folder behind');
  } else {
    /* CI 2026-12-18: on a tag push (HEAD is the tag) the build passes by design, so the folder exists; the test removes it instead of failing */
    assert.ok(tagged, 'a build passed without a tag');
  }
  clean(dir);
});

// Round 26 (audit B2): --for-deploy refuses --root (a test checkout) before anything is built.
test('--for-deploy refuses --root', () => {
  const dir = tmp('r'); clean(dir);
  const clean_env = { ...process.env }; for (const k of Object.keys(clean_env)) if (k.startsWith('VDRW_')) delete clean_env[k];
  const r = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['build_upload.py', '--for-deploy', '--root', __dirname, dir], { cwd: __dirname, encoding: 'utf8', env: clean_env });
  assert.equal(r.status === 0, false); assert.match(r.stdout + r.stderr, /refuses --root/);
  assert.equal(fs.existsSync(dir), false);
  clean(dir);
});

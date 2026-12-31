// Project VDRW. Version 1.1.0. Date 2026-12-17. Round 27: a structural guard for the "one rule" (transact).
// Purpose: fail the build if any code outside the transaction helpers saves the drawing or changes it without going through a transaction,
// so a missed writer cannot come back unnoticed (audit A4 found three).
// How it reads the code: it scans every browser .js file of the app for (a) a direct call to save(), and (b) an assignment to or a
// change of D, past, future, photoAt or committed. Each hit must sit inside an allowed function (the helpers below, each with its reason),
// or in a block that starts with a transaction call (transact, transactNow, change or commit) up to six lines above it.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
// Browser code only: tests, the end-to-end suite, the relay (not in the page), and vendored libraries are not scanned.
const FILES = fs.readdirSync(ROOT).filter(f => f.endsWith('.js') && !f.endsWith('.test.js') && !f.startsWith('playwright')).sort();

// Allowed functions, each with the reason it may save or change the drawing directly.
const ALLOWED = {
  save: 'the saver itself',
  commit: 'the rule for an edit: a failed save puts the drawing back (putBackDrawing)',
  transact: 'the rule for changes that also touch photos',
  transactNow: 'the rule for changes without a photo step',
  takeState: 'takes the copy that a failure puts back',
  putBackDrawing: 'puts the copy back',
  putBackPhotos: 'puts the photo set back',
  photoKey: 'a helper that only reads the photos and returns a key',
  refusedMessage: 'a helper that only returns the message text',
  travel: 'Undo/Redo without a photo swap: takeState before, putBackDrawing on a refused save',
  flush: 'the drag branch: the plan from before the drag is saved through save(), the drawing is restored in finally',
  loadDrawing: 'the plan is replaced, then commit(before) keeps or puts back the drawing',
  onFloor: 'a floor shown for drawing only: the drawing is restored in finally and nothing is saved',
  withStage: 'a stage shown for drawing only: the drawing is restored in finally and nothing is saved',
  planChanged: 'called only by commit(), which puts the drawing back if the save is refused',
  dragCentre: 'the live preview of a dragged centre; the release commits it, or puts it back if refused',
  walls: 'a helper called only inside an edit (addWall, the end of a drag), which is then committed',
  pickRoom: 'called only inside change()',
  openFloor: 'sets the open floor; called only inside the floor transactions (switch, add, remove)',
  safeMerge: 'a wall-end join, called only inside a drag or wall edit that is then committed (commit puts it back if refused)',
  addWall: 'a helper called only inside a wall tap or drawing step, which is then committed (commit puts it back if refused)',
  editDrag: 'the live preview of a drag or nudge; the release commits it, or puts the drawing back if refused',
  dropStaleNorth: 'VD-01: called only from commit, before it saves, like planChanged',
  addPhoto: 'photo add: one atomic photo step (busy lock held); it does not change the saved drawing, so there is no save to refuse',
};
// Single lines that are allowed wherever they sit: each one is a revert or a check that never saves.
const ALLOWED_LINES = [
  { re: /for \(const l of walls\) E\.addWall\(plan, /, why: 'walls.js: tries the found walls on a scratch plan of its own to see what they close; the drawing is not touched' },
  { re: /D=JSON\.parse\(drag\.before\)/, why: 'reverts an unsaved drag to the saved text (the disk already holds that text)' },
  { re: /try\{D=d;|finally\{D=keep\.D;/, why: 'checks that every screen can be built from a drawing, without saving it' },
  { re: /^let\s/, why: 'declares the variable with its first value (no change)' },
  { re: /E\.moveNode\(P\(\),drag\.node,p\)/, why: 'the live preview of a dragged corner; the drag release commits it, or puts it back if refused' },
  { re: /await photoStore\.apply\(\[\{ op: "(put|delete)", (row: photo|id: p\.id) \}\]\)/, why: 'sync photo copy: sync is switched off in this build (SYNC_ENABLED), and each photo step is atomic' },
  { re: /try\{const s=localStorage\.getItem\(KEY\)/, why: 'start-up (app.js): reads the saved copy and sets the first drawing before any change can happen' },
  { re: /if\(x&&x\.v===2&&!why\)\{D=next;bootRaw=s\}/, why: 'start-up (app.js): the saved drawing that passed the check becomes the first drawing' },
  { re: /else\{damagedBlob=s;pristineText=JSON\.stringify\(D\);/, why: 'start-up (app.js): a damaged saved drawing is kept as it is and a new one is shown' },
  { re: /D\.flow\.cov = sides\(\)/, why: 'flow.js: the live preview of a finger tracing the outer wall; the release commits it, or puts it back if refused' },
  { re: /\[D\.plan, D\.openings, D\.flow\] = JSON\.parse\(kept\); refused = true|D\.flow\.shapes = D\.flow\.shapes\.filter\(|D\.flow\.shapes \|\|= \[\];|D\.flow\.rooms = \(D\.flow\.rooms \|\| 0\) \+ 1;|D\.flow\.walls = drawn\(\);/, why: 'flow.js addSpace: all inside its one change() call, which starts more than six lines above' },
  { re: /D\.flow\.at = "done"; forget\(\);/, why: 'flow.js wallsChanged: called only from planChanged inside commit, before it saves' },
  { re: /if\(bad\)\{damagedBlob=bootRaw;D=fresh\(\);/, why: 'start-up (app.js): a saved drawing that cannot be shown is kept and a new one is shown' },
];
const BLOCK_START = /(?<![\w.$])(transact|transactNow|change|commit)\(/;
const WRITE = /(?<![\w.$])(?:D|past|future|photoAt|committed)\s*=(?![=>])|(?<![\w.$])D\.[\w$.\[\]'"]*\s*=(?![=>])|(?<![\w.$])(?:past|future)\.(?:push|pop|shift|unshift|splice)\(|(?<![\w.$])(?:past|future)\.length\s*=/
  // round 28: the map of photo sets kept for Undo, Object.assign into the drawing, and an alias of the drawing (a second name for D)
// round 29 (audit A6): the engine calls that change the plan, and the photo store writes. Each hit must sit in an allowed function or a transaction.
const WRITE3 = /(?<![\w.$])E\.(?:addWall|deleteWall|keepOpenings|mergeNode|moveNode|moveWall|setName|slideOpening|splitWall|addOpening|removeNode)\(/;
const WRITE4 = /(?<![\w.$])photoStore\.(?:apply|rawReplace)\(/;
const WRITE2 = /(?<![\w.$])photoAt\.(?:set|delete|clear)\(|Object\.assign\(\s*D\b|(?:const|let|var)\s+\w+\s*=\s*D\s*[;,)]/;
const SAVE = /(?<![\w.$])save\(\)/;

function stripComments(src) {
  // Replace comments by spaces, keeping line numbers, so that words inside comments never count.
  return src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).split('\n').map(line => line.replace(/(^|[^:'"`])\/\/.*$/, '$1'));
}

// Scans one file's source; returns the places that break the rule.
function scanSource(file, src) {
  const bad = [];
  const lines = stripComments(src);
  let current = '(top)';
  lines.forEach((line, i) => {
    const top = /^(?:async\s+)?function\s+(\w+)/.exec(line) || /^const\s+(\w+)\s*=/.exec(line);
    if (top) current = top[1];
    else if (/^(?:let|var)\s/.test(line)) current = '(top)';
    if (!SAVE.test(line) && !WRITE.test(line) && !WRITE2.test(line) && !WRITE3.test(line) && !WRITE4.test(line)) return;
    if (ALLOWED[current]) return;
    if (ALLOWED_LINES.some(a => a.re.test(line))) return;
    const near = lines.slice(Math.max(0, i - 6), i + 1).join('\n');
    if (BLOCK_START.test(near)) return;   // inside a transaction block that starts a few lines above
    bad.push(`${file}:${i + 1} (${current}): ${line.trim().slice(0, 110)}`);
  });
  return bad;
}
function findViolations() {
  return FILES.flatMap(f => scanSource(f, fs.readFileSync(path.join(ROOT, f), 'utf8')));
}

test('no code outside the transaction helpers saves the drawing or changes it without a transaction', () => {
  const bad = findViolations();
  assert.deepEqual(bad, [], 'a writer outside the transaction rule:\n' + bad.join('\n'));
});

test('the scan catches a missed writer, a missed save and a writer inside a transaction (which is allowed)', () => {
  const missed = scanSource('x.js', 'function sneaky() {\n  D.info.client = "x";\n  save();\n}\n');
  assert.equal(missed.length, 2, 'the missed assignment and the missed save are both reported');
  const inside = scanSource('x.js', 'function edit() {\n  transactNow("This change", () => {\n    D.info.client = "x";\n  });\n}\n');
  assert.deepEqual(inside, [], 'a write inside a transaction block is allowed');
  for (const src of ['function sneaky() {\n  photoAt.set(1, []);\n}\n', 'function sneaky() {\n  Object.assign(D, { client: "x" });\n}\n', 'function sneaky() {\n  const alias = D;\n  return alias;\n}\n']) {
    assert.equal(scanSource('x.js', src).length, 1, 'the scan reports ' + src.split('\n')[1].trim());
  }
});

// VDRW 1.2.0 (CHG-VDRW-20261217-001): the Astro layer switch is a saved setting, so it must be written only through the transaction rule,
// and only in one place. A refused save then rolls the switch back (transactNow puts the drawing back and says nothing was changed).
test('the Astro layer switch is saved only inside transactNow, in one place', () => {
  const src = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8').split('\n');
  const writers = src.map((l, i) => [l, i]).filter(([l]) => /(?<![\w.$])D\.astro\s*=(?![=])/.test(l));
  assert.equal(writers.length, 1, 'exactly one line writes D.astro: ' + writers.map(([l]) => l.trim()).join(' | '));
  assert.match(writers[0][0], /transactNow\(/, 'the write sits inside transactNow on the same line');
  const tap = src.find(l => l.includes('closest("[data-astro]")'));
  assert.ok(tap && !/D\.|transactNow/.test(tap), 'the ring tap changes nothing in the drawing and saves nothing');
});

test('every allowed function has a reason', () => {
  for (const [name, reason] of Object.entries(ALLOWED)) assert.ok(reason && reason.length > 10, name);
});

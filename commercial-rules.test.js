// run: node --test commercial-rules.test.js
// Why: four customer-facing rules are checked on every push (CI). Each test reads the real
// source file, so a change that drops a limit fails the build.
//   1. a real length must be from 0.5 to 2000 feet (checklist CL-VDRW-048)
//   2. an object size must be above 0 and at most 200 feet (CL-VDRW-048)
//   3. the sync join source checks the code is exactly 12 characters (an empty code fails this check) (CL-VDRW-049)
//      This reads the source text. It does not run the join function in a browser.
//   4. no app text uses the words guaranteed, remedy, predict, fortune, luck or lucky (CL-VDRW-053)
const test = require('node:test'), assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path');

const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

test('real length limit is 0.5 to 2000 feet (app.js)', () => {
  assert.match(read('app.js'), /v\s*>=\s*\.5\s*&&\s*v\s*<=\s*2000\b/, 'length check 0.5 to 2000 found');
});

test('object size limit is above 0 and at most 200 feet (app.js)', () => {
  assert.match(read('app.js'), /\+t\.value\s*>\s*0\s*&&\s*\+t\.value\s*<=\s*200\b/, 'size check above 0, up to 200, found');
});

test('sync join source checks the code is 12 characters (sync.js)', () => {
  assert.match(read('sync.js'), /async function join\(text\)[\s\S]{0,300}code\.length\s*!==\s*12/, 'join length check found');
});

test('no remedy, guaranteed, prediction or luck wording in any app file', () => {
  // Words the copy rule rejects. A plain disclaimer such as "we do not guarantee" is allowed.
  // Vendor files are not in this list.
  const banned = /\b(guaranteed|remed(y|ies)|predict(s|ed|ion)?|fortune|luck|lucky)\b/i;
  const files = fs.readdirSync(__dirname).filter(f => /\.(js|html|css)$/.test(f) && !/\.test\.js$/.test(f));
  const hits = [];
  for (const f of files) {
    read(f).split('\n').forEach((line, i) => { if (banned.test(line)) hits.push(`${f}:${i + 1}`); });
  }
  assert.deepEqual(hits, [], 'banned wording found in: ' + hits.join(', '));
});

// Project VDRW. Version 1.4.0. Change CHG-VDRW-20261226-001. Date 2026-12-26.
// Purpose: the wording of the first step, and that no served file shows the removed mark.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

test('step 1 has the three options in the agreed words', () => {
  const app = read('app.js');
  for (const words of ['Option 1 - Take a photo of the drawing', 'Option 2 - Upload a PDF of the drawing', 'Option 3 - Upload an image of the drawing', 'Try with a sample drawing'])
    assert.ok(app.includes(words), words);
  assert.match(read('guide.js'), /NAMES = \["Upload the drawing", "Confirm the walls",/);
});

test('no served page or script shows the removed mark', () => {
  const served = fs.readdirSync(__dirname).filter(f => /\.(html|js|css)$/.test(f) && !/\.(test|config)\.js$/.test(f));
  assert.ok(served.includes('index.html'));
  for (const f of served) assert.ok(!read(f).includes('१३९') && !read(f).includes("m139"), f);
});

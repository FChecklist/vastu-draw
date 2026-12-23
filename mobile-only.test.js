// Project VDRW. Version 1.2.1. Date 2026-12-23. Change CHG-VDRW-20261223-001.
// Purpose: checks that need no browser for the owner rules V1 (phones only) and R5 (tap targets at least 44 px),
// from the owner UX standard of 23 Dec 2026 and the owner decision A of 23 Dec 2026.
// The browser checks (the note at 1000 px and more, every tap target measured on all ten steps) are in e2e/mobile-only.spec.js.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

test('V1: index.html no longer loads the laptop layout, and the laptop files are kept in the repo', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /<link[^>]+href="laptop\.css"/, 'laptop.css is not loaded');
  assert.doesNotMatch(html, /<script[^>]+src="laptop\.js"/, 'laptop.js is not loaded');
  for (const f of ['laptop.css', 'laptop.js']) assert.ok(fs.existsSync(path.join(__dirname, f)), `${f} is kept`);
});

test('V1: a short note for laptops is on the page, with the 139 mark, and app.css shows it (and hides the app) at 1000 px and more', () => {
  const html = read('index.html');
  const note = /<div id="desktopNote" class="desktop-note"[^>]*>([\s\S]*?)<\/div>/.exec(html);
  assert.ok(note, 'the note is in index.html');
  assert.match(note[1], /made for phones/);
  assert.match(note[1], /class="m139">१३९</, 'the 139 mark is in the note');
  const css = read('app.css');
  assert.match(css, /\.desktop-note\{display:none\}/, 'the note is hidden on phones');
  assert.match(css, /@media screen and \(min-width:1000px\)\{\s*body\.app>\*:not\(\.desktop-note\)\{display:none!important\}\s*\.desktop-note\{display:block/, 'at 1000 px and more the app is hidden and the note shown');
});

test('V1: the screen still starts without laptop.js, and the phone screen is used when there is no laptop screen', () => {
  assert.match(read('phone.js'), /\nuseScreen\(\);\s*$/, 'phone.js starts the screen (it used to be the end of laptop.js)');
  assert.match(read('views.js'), /const mode = isPhone\(\) \|\| !Screen\.build\.laptop \? "phone" : "laptop";/);
});

test('R5: no min-height under 44 px for any tap target in app.css or phone.css (min-height:0 for layout boxes and a tick box inside its label is allowed)', () => {
  const small = [];
  for (const f of ['app.css', 'phone.css']) {
    const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/([^{}]+)\{[^{}]*?min-height:\s*(\d+(?:\.\d+)?)px/g)) if (+m[2] < 44) small.push(`${f}: ${m[1].trim()} ${m[2]}px`);
  }
  assert.deepEqual(small, [], 'a tap target under 44 px');
});

test('R5: the controls named in the review are 44 px: base controls, Sync, About this plan, the panel handle, the step selector', () => {
  const app = read('app.css'), phone = read('phone.css');
  assert.match(app, /button,\.btn,select,input,textarea\{[^}]*min-height:44px\}/);
  assert.match(app, /#syncButton\{min-height:44px;/);
  assert.match(app, /#aboutBtn\{min-height:44px;/);
  assert.match(phone, /body\.phone #handle\{flex:none;min-height:44px;/);
  assert.match(phone, /body\.phone #handle\{min-height:44px\}/);
  assert.match(phone, /body\.phone #stepPick\{[^}]*min-height:44px;/);
});

// 1.2.1 audit round: the two rules from laptop.css that the phone screen needs, and no "arrow keys" text in the files the page loads
test('M1: the search box and object row rules from laptop.css are in app.css', () => {
  const css = read('app.css');
  assert.match(css, /tr\[data-obj\]\{cursor:pointer\}/);
  assert.match(css, /#find\{width:100%;margin:6px 0\}/);
  assert.match(css, /tr\[data-obj\] td\{height:44px\}/, 'an object row is 44 px high');
});
test('no text in the loaded scripts tells the user to use arrow keys', () => {
  const loaded = [...read('index.html').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  for (const f of loaded) assert.doesNotMatch(read(f).replace(/\/\*[\s\S]*?\*\//g, ''), /arrow keys/i, f);
});

// Round-2 audit MJ1: the phones-only hide rule is tied to the app page, so the other pages that load app.css are not hidden
test('V1: the hide rule applies to the app page only (body.app); the other pages are not marked as the app page', () => {
  assert.match(read('index.html'), /<body class="app">/);
  assert.doesNotMatch(read('app.css').replace(/\/\*[\s\S]*?\*\//g, ''), /(^|[^.\w])body>\*:not\(\.desktop-note\)/, 'the note rule is not unscoped');
  for (const f of ['privacy.html', 'terms.html', '404.html', 'sample.html']) {
    const html = read(f);
    assert.match(html, /href="app\.css"/, `${f} loads app.css`);
    assert.doesNotMatch(html, /<body[^>]*class="[^"]*\bapp\b/, `${f} is not the app page`);
  }
});

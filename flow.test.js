// Project VDRW. Change CHG-VDRW-20261231-002. Date 2026-12-31.
// Purpose: the step by step tracing (flow.js) with the real engine and screen stubs, for the cases the audit of PR 86 found:
// open areas never counted as house, stairs keeping their name inside a room, names read from the plan, the closing side,
// openings never stacked, and Undo and delete after a reload.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const E = require('./engine.js');

const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const guided = read('app.js').match(/function guided\(p\)\{[\s\S]*?\n(?=function addWall)/)[0];
function make() {
  const c = { E, stepNo: 1, editing: false, msgs: [], view: {}, svg: { clientWidth: 400, clientHeight: 400 }, setTimeout: () => {}, document: { activeElement: null, addEventListener: () => {} } };
  vm.createContext(c);
  vm.runInContext(`var D={fid:"f1",plan:E.empty(),openings:[],items:[],nextNo:{d:1,w:1,o:1},perFt:20,measured:false,photo:null,info:{floor:"Ground"},leaveOut:{Balcony:true,Terrace:true,"Open area":true,Garage:true,Verandah:true},floors:[]};
    var past=[],future=[],ids=1000,drag=null,showPhoto=true;
    const P=()=>D.plan,scale=()=>1,newId=()=>ids++,snapshot=()=>JSON.stringify(D),draw=()=>{},fit=()=>{},go=()=>{},toast=m=>msgs.push(m),confirm=()=>true,$=()=>({});
    const change=f=>{const b=snapshot();f();if(b!==snapshot())past.push(b);return true};
    const travel=()=>{if(past.length)D=JSON.parse(past.pop())};
    const tol=()=>16,doors=()=>D.openings.filter(o=>o.type==="door"),label=o=>(o.type==="door"?"D":o.gate?"G":"WN")+o.no;
    ${guided}
    ${read('flow.js')}
    ;this.Flow=Flow;this.data=()=>D;Flow.start(D);
    this.reload=()=>{D=JSON.parse(snapshot());past=[]};
    this.state=()=>{const r=E.rooms(D.plan),g=E.gravity(r,f=>!!D.leaveOut[f.name]);return{names:r.map(f=>f.name),sqft:Math.round(g.area/400),centre:[Math.round(g.x),Math.round(g.y)]}};`, c);
  return c;
}
const P = (x, y) => ({ x, y });
const corners = (c, list) => { list.forEach(q => c.Flow.tap(q)); c.Flow.next(); };
const stage = (c, at) => { c.data().flow.at = at; };
function slide(c, pts) {
  const d = c.Flow.grab(pts[0]);
  for (let i = 1; i < pts.length; i++) for (let n = 1; n <= 20; n++) c.Flow.move(d, P(pts[i - 1].x + (pts[i].x - pts[i - 1].x) * n / 20, pts[i - 1].y + (pts[i].y - pts[i - 1].y) * n / 20));
  c.drag = d; c.Flow.drop(d);
}
const box = (x1, y1, x2, y2) => [P(x1, y1), P(x2, y1), P(x2, y2), P(x1, y2), P(x1, y1)];
const same = c => JSON.parse(JSON.stringify(c.state()));
const U = [P(0, 0), P(400, 0), P(400, 400), P(300, 400), P(300, 200), P(100, 200), P(100, 400), P(0, 400)];
const RECT = [P(0, 0), P(400, 0), P(400, 300), P(0, 300)];

test('a U-shaped house with a verandah across its mouth: the courtyard is open, the count and centre do not change', () => {
  const c = make(); corners(c, U); const before = same(c);
  stage(c, 'open'); slide(c, box(0, 400, 400, 460)); c.Flow.next();
  const after = same(c);
  assert.equal(after.sqft, before.sqft);
  assert.deepEqual(after.centre, before.centre);
  assert.deepEqual(after.names.filter(Boolean).sort(), ['Open area', 'Verandah']);
});
test('two open areas that overlap add nothing to the count', () => {
  const c = make(); corners(c, RECT); const before = same(c);
  stage(c, 'open'); slide(c, box(0, 300, 300, 360)); c.Flow.next();
  stage(c, 'open'); slide(c, box(200, 320, 400, 400)); c.Flow.next();
  const after = same(c);
  assert.equal(after.sqft, before.sqft);
  assert.deepEqual(after.centre, before.centre);
  assert.equal(after.names.filter(n => !n).length, 1, 'only the house itself is unnamed');
});
for (const [what, label] of [['stairs', 'Stairs'], ['lift', 'Lift']]) test(`${what} inside a room keep their name, and the room gets its own`, () => {
  const c = make(); corners(c, RECT); const before = same(c);
  stage(c, what); slide(c, [P(100, 100), P(180, 180)]); c.Flow.next();
  c.data().flow.names = [{ x: 60, y: 60, name: 'Living room' }];
  stage(c, 'rooms'); slide(c, box(40, 40, 260, 260)); c.Flow.keep();
  const after = same(c);
  assert.deepEqual(after.names.filter(Boolean).sort(), ['Living room', label].sort());
  assert.deepEqual([after.sqft, after.centre], [before.sqft, before.centre]);
});
test('room names read from the plan are kept and offered for the room around them', () => {
  const c = make(); c.data().plan.names = [{ x: 80, y: 80, name: 'Bedroom' }];
  corners(c, RECT);
  assert.equal(c.data().flow.names[0].name, 'Bedroom');
  stage(c, 'rooms'); slide(c, box(0, 0, 160, 160)); c.Flow.keep();
  assert.ok(c.state().names.includes('Bedroom'));
});
test('the side that closes the outer wall is squared', () => {
  const c = make(); corners(c, [P(0, 0), P(300, 0), P(300, 200), P(14, 200)]);
  assert.equal(c.data().flow.outer[3].x, 0);
  assert.equal(c.state().sqft, 150);
});
test('openings are never stacked, and can be deleted and undone after a reload', () => {
  const c = make(); corners(c, RECT);
  c.Flow.choose('door'); c.Flow.tap(P(100, 300)); c.Flow.tap(P(105, 300));
  c.Flow.choose('window'); c.Flow.tap(P(400, 150));
  c.Flow.choose('gate'); c.Flow.tap(P(200, 0));
  assert.equal(c.data().openings.length, 3);
  c.reload();
  assert.equal(c.Flow.canUndo(), true);
  c.Flow.undo();
  assert.equal(c.data().openings.length, 2);
  c.Flow.remove(c.data().openings[0].id);
  assert.equal(c.data().openings.map(o => o.type).join(), 'window');
});
test('Undo takes a corner away after a reload and after going Back from the wall', () => {
  const c = make(); [P(0, 0), P(300, 0), P(300, 200)].forEach(q => c.Flow.tap(q));
  c.reload(); c.Flow.undo();
  assert.equal(c.data().flow.corners.length, 2);
  c.Flow.tap(P(300, 200)); c.Flow.tap(P(0, 200)); c.Flow.next(); c.Flow.back();
  c.Flow.undo();
  assert.equal(c.data().flow.at, 'corners');
  assert.equal(c.data().flow.corners.length, 3);
});
for (const [what, shape] of [['a narrow garden drawn round the whole house', [-30, -30, 430, 330]], ['a verandah on three sides drawn as one box', [-60, 0, 460, 360]]]) test(`${what} leaves the house counted`, () => {
  const c = make(); corners(c, RECT); const before = same(c);
  stage(c, 'open'); slide(c, box(...shape)); c.Flow.next();
  const after = same(c);
  assert.deepEqual([after.sqft, after.centre], [before.sqft, before.centre]);
  assert.deepEqual(after.names.sort(), ['', 'Verandah'], 'the house is not named after the open area');
});
test('stairs keep their name after a hall round them and rooms that take most of the hall', () => {
  const c = make(); corners(c, RECT);
  stage(c, 'stairs'); slide(c, [P(20, 20), P(200, 200)]); c.Flow.next();
  for (const [name, shape] of [['Hall', [0, 0, 400, 300]], ['Dining', [200, 0, 400, 300]], ['Study', [0, 220, 200, 300]]]) {
    stage(c, 'rooms'); c.data().flow.names = [{ x: (shape[0] + shape[2]) / 2, y: (shape[1] + shape[3]) / 2, name }];
    slide(c, box(...shape)); c.Flow.keep();
  }
  const names = c.state().names;
  assert.ok(names.includes('Stairs'), names.join());
});

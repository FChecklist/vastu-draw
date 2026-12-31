// Project VDRW. Change CHG-VDRW-20261231-002. Date 2026-12-31.
// Purpose: the step by step tracing (flow.js) with the real engine and screen stubs, for the cases the audit of PR 86 found:
// open areas never counted as house, stairs keeping their name inside a room, names read from the plan, the closing side,
// openings never stacked, and Undo and delete after a reload.
// Names come from the record of what was traced, so they are also checked in every order of drawing, and the compass at
// a main door that opens onto a verandah or garden.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const E = require('./engine.js');

const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const guided = read('app.js').match(/function guided\(p\)\{[\s\S]*?\n(?=function addWall)/)[0];
function make() {
  const c = { E, stepNo: 1, editing: false, msgs: [], view: {}, svg: { clientWidth: 400, clientHeight: 400 }, setTimeout: () => {}, L: {} };
  c.document = { activeElement: null, addEventListener: (type, f) => (c.L[type] ||= []).push(f) };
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

/* ---- every order of drawing ----
   Each scenario is an outer wall and the shapes traced on it. They are traced in every possible order, and after EVERY
   shape: the counted area and centre are those of the outer wall alone (worked out here from its corners, not by the
   app); what is outside the wall carries an open area's name and what is inside never does; and no name is lost. */
const OPEN = ['Verandah', 'Balcony', 'Open area'];
function polygon(pts) {
  let a = 0, x = 0, y = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], k = p.x * q.y - q.x * p.y; a += k; x += (p.x + q.x) * k; y += (p.y + q.y) * k; });
  return { area: Math.abs(a / 2), x: x / (3 * a), y: y / (3 * a) };
}
const emit = (c, type, target) => c.L[type].forEach(f => f({ target }));
function trace(c, [label, ...r]) {
  const open = OPEN.includes(label), at = open ? 'open' : label === 'Stairs' ? 'stairs' : label === 'Lift' ? 'lift' : 'rooms';
  stage(c, at);
  if (open) emit(c, 'change', { dataset: { flowkind: label }, blur: () => {} });
  if (at === 'stairs' || at === 'lift') slide(c, [P(r[0], r[1]), P(r[2], r[3])]); else slide(c, box(...r));
  if (at === 'rooms') emit(c, 'input', { matches: () => true, value: label });
  assert.equal(c.Flow.keep(), true, `${label} is kept: ${c.msgs.join()}`);
  c.Flow.wallsChanged();
  assert.equal(c.Flow.on(), true, 'the walls these screens draw are not a change made by hand');
}
const faces = c => JSON.parse(vm.runInContext(`JSON.stringify((()=>{const r=E.rooms(D.plan),g=E.gravity(r,f=>!!D.leaveOut[f.name]);
  return{g,list:r.map(f=>{const q=E.pointIn(f,r);return{name:f.name,q,out:!E.inside(q,D.flow.outer),x:f.centre.x,y:f.centre.y,area:f.area}})}})())`, c));
const nameAt = (c, q) => vm.runInContext(`(()=>{const r=E.rooms(D.plan);return r.find(f=>E.inside(${JSON.stringify(q)},f.pts)&&!r.some(g=>g.within===f&&E.inside(${JSON.stringify(q)},g.pts)))?.name})()`, c);
const orders = list => list.length < 2 ? [list] : list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map(rest => [x, ...rest]));

const SCENARIOS = {
  'a garden all round, rooms, stairs and a verandah in the garden': {
    wall: RECT,
    shapes: [['Open area', -30, -30, 430, 330], ['Bedroom', 0, 0, 200, 150], ['Kitchen', 200, 0, 400, 150], ['Stairs', 40, 200, 140, 280], ['Verandah', 100, 300, 300, 330]],
    spots: [[50, 50, 'Bedroom'], [300, 50, 'Kitchen'], [90, 240, 'Stairs'], [300, 240, ''], [200, 315, 'Verandah'], [-15, 150, 'Open area'], [415, 150, 'Open area']]
  },
  'a verandah on three sides drawn as one box, rooms and a lift': {
    wall: RECT,
    shapes: [['Verandah', -60, 0, 460, 360], ['Bedroom', 0, 0, 200, 150], ['Living room', 200, 0, 400, 300], ['Lift', 40, 200, 120, 280]],
    spots: [[50, 50, 'Bedroom'], [300, 200, 'Living room'], [80, 240, 'Lift'], [170, 240, ''], [-30, 150, 'Verandah'], [200, 330, 'Verandah']]
  },
  'a U-shaped house with its courtyard closed off': {
    wall: U,
    shapes: [['Verandah', 0, 400, 400, 460], ['Balcony', 100, 340, 300, 400], ['Bedroom', 0, 0, 100, 400], ['Hall', 100, 0, 300, 200], ['Stairs', 320, 40, 380, 120]],
    spots: [[50, 100, 'Bedroom'], [200, 100, 'Hall'], [350, 80, 'Stairs'], [350, 300, ''], [200, 260, 'Open area'], [200, 370, 'Balcony'], [200, 430, 'Verandah']]
  },
  'a hall round the stairs, then rooms that take most of the hall': {
    wall: RECT,
    shapes: [['Stairs', 20, 20, 200, 200], ['Hall', 0, 0, 400, 300], ['Dining room', 200, 0, 400, 300], ['Study', 0, 220, 200, 300]],
    spots: [[100, 100, 'Stairs'], [10, 100, 'Hall'], [300, 100, 'Dining room'], [100, 260, 'Study']]
  },
  'rooms that overlap, a lift where they overlap, and open areas that overlap': {
    wall: RECT,
    shapes: [['Living room', 0, 0, 250, 200], ['Kitchen', 150, 100, 380, 300], ['Lift', 170, 120, 230, 180], ['Verandah', 0, 300, 300, 360], ['Balcony', 200, 320, 400, 400]],
    spots: [[50, 50, 'Living room'], [300, 250, 'Kitchen'], [200, 195, 'Kitchen'], [200, 150, 'Lift'], [100, 330, 'Verandah'], [250, 340, 'Balcony'], [350, 370, 'Balcony']]
  }
};
for (const [title, { wall, shapes, spots }] of Object.entries(SCENARIOS)) test(`in every order: ${title}`, () => {
  const want = polygon(wall);
  let result = null;
  for (const order of orders(shapes)) {
    const c = make(); corners(c, wall);
    order.forEach((shape, n) => {
      const after = `after ${order.slice(0, n + 1).map(s => s[0]).join(', ')}`;
      trace(c, shape);
      const { g, list } = faces(c);
      assert.ok(Math.abs(g.area - want.area) < 1e-6, `counted area ${g.area} is not ${want.area} ${after}`);
      assert.ok(Math.abs(g.x - want.x) < 1e-6 && Math.abs(g.y - want.y) < 1e-6, `the centre moved ${after}`);
      for (const f of list) assert.equal(OPEN.includes(f.name), f.out, `"${f.name}" ${f.out ? 'outside' : 'inside'} the outer wall ${after}`);
      const names = list.map(f => f.name);
      for (const [label] of order.slice(0, n + 1)) assert.ok(names.includes(label), `${label} is lost ${after}: ${names.join()}`);
    });
    for (const [x, y, name] of spots) assert.equal(nameAt(c, P(x, y)), name, `at ${x},${y} after ${order.map(s => s[0]).join(', ')}`);
    const end = faces(c).list.map(f => `${f.name}:${Math.round(f.area)}:${Math.round(f.x)},${Math.round(f.y)}`).sort().join(' | ');
    result ||= end;
    assert.equal(end, result, `another order gives other spaces: ${order.map(s => s[0]).join(', ')}`);
  }
});

test('the same shape traced again takes the old name\'s place', () => {
  const c = make(); corners(c, RECT);
  trace(c, ['Bedroom', 0, 0, 200, 150]); trace(c, ['Study', 0, 0, 200, 150]);
  assert.deepEqual(same(c).names.filter(Boolean), ['Study']);
  assert.equal(c.data().flow.shapes.length, 1);
});
test('a name changed by hand on the Rooms list is not undone by the next shape', () => {
  const c = make(); corners(c, RECT);
  trace(c, ['Open area', -30, -30, 430, 330]); trace(c, ['Bedroom', 0, 0, 200, 150]);
  vm.runInContext(`E.setName(D.plan,E.rooms(D.plan).find(f=>f.name==="Bedroom"),"Puja room")`, c);
  trace(c, ['Kitchen', 200, 0, 400, 150]);
  assert.equal(nameAt(c, P(50, 50)), 'Puja room');
  assert.equal(nameAt(c, P(300, 50)), 'Kitchen');
  assert.equal(same(c).sqft, 300);
});

/* ---- the compass at the main door ---- */
const doorInward = read('compass.js').match(/function doorInward\(\)[\s\S]*?\n}/)[0];
function mainDoor(c, q) {
  vm.runInContext(`var rooms=()=>E.rooms(D.plan),skip=f=>!!D.leaveOut[f.name];${doorInward};const w=E.nearestWall(D.plan,${JSON.stringify(q)});
    D.openings.push({id:900,type:"door",no:1,wall:w.wall.id,t:w.t,width:3,height:7,main:true})`, c);
  return () => JSON.parse(vm.runInContext('JSON.stringify(doorInward())', c));
}
for (const [what, shape] of [['no open area', null], ['a verandah in front of it', ['Verandah', 0, 300, 250, 380]], ['a garden all round', ['Open area', -30, -30, 430, 330]]]) {
  test(`compass: the main door on the outer wall is accepted with ${what}`, () => {
    const c = make(); corners(c, RECT); const inward = mainDoor(c, P(100, 300));
    if (shape) trace(c, shape);
    assert.deepEqual(inward(), { angle: 0, door: 'D1' });
  });
}
test('compass: a verandah ticked to be counted is house, so the door behind it is not on an outside wall', () => {
  const c = make(); corners(c, RECT); const inward = mainDoor(c, P(100, 300));
  trace(c, ['Verandah', 0, 300, 250, 380]); c.data().leaveOut.Verandah = false;
  assert.match(inward().why, /not on an outside wall/);
});
test('compass: a door that was accepted before keeps its answer when the space inside it is left out', () => {
  const c = make(); corners(c, RECT); const inward = mainDoor(c, P(100, 300));
  trace(c, ['Stairs', 40, 200, 160, 300]); c.data().leaveOut.Stairs = true;
  assert.deepEqual(inward(), { angle: 0, door: 'D1' });
});

/* ---- walls changed by hand while a floor is still being traced ---- */
/* the real planChanged of app.js, which commit() runs after every change of the drawing */
const planChanged = read('app.js').match(/function planChanged\(old\)\{[\s\S]*?\n(?=\/\* round 28)/)[0];
const shape = read('app.js').match(/^const shape=.*$/m)[0];
function hand(c, edit) {
  vm.runInContext(`var centreNotice=false;${shape.replace("const","var")}\n${planChanged};{const was=snapshot();${edit};planChanged(JSON.parse(was));past.push(was)}`, c);
}
const counted = c => vm.runInContext('Math.round(E.gravity(E.rooms(D.plan),f=>!!D.leaveOut[f.name]).area/400)', c);
const HOUSE = [P(0, 0), P(600, 0), P(600, 300), P(0, 300)];
const side = 'const w=E.nearestWall(D.plan,{x:600,y:150}).wall,a=E.node(D.plan,w.a),b=E.node(D.plan,w.b)';
for (const [what, edit, sqft] of [
  ['the outer wall moved out', `${side};E.moveWall(D.plan,w.id,{a:{x:a.x,y:a.y},b:{x:b.x,y:b.y}},300,0)`, 675],
  ['the outer wall moved in', `${side};E.moveWall(D.plan,w.id,{a:{x:a.x,y:a.y},b:{x:b.x,y:b.y}},-300,0)`, 225],
  ['the house made bigger with new walls', `E.addWall(D.plan,{x:600,y:0},{x:900,y:0},6);E.addWall(D.plan,{x:900,y:0},{x:900,y:300},6);E.addWall(D.plan,{x:900,y:300},{x:600,y:300},6)`, 675]
]) test(`${what} by hand ends the step by step tracing, and no part of the house becomes open area`, () => {
  const c = make(); corners(c, HOUSE); trace(c, ['Bedroom', 0, 0, 200, 150]);
  assert.equal(counted(c), 450);
  hand(c, edit);
  assert.equal(c.data().flow.at, 'done');
  assert.equal(c.Flow.on(), false);
  assert.equal(counted(c), sqft);
  assert.ok(!same(c).names.includes('Open area'));
  assert.match(c.msgs.join(), /step by step has ended/);
  vm.runInContext('travel()', c);
  assert.equal(c.Flow.on(), true, 'Undo brings the tracing back');
  assert.equal(counted(c), 450);
});
test('a change that leaves the walls alone, or a saved drawing opened again, keeps the step by step tracing', () => {
  const c = make(); corners(c, HOUSE); trace(c, ['Bedroom', 0, 0, 200, 150]);
  hand(c, 'E.setName(D.plan,E.rooms(D.plan).find(f=>f.name==="Bedroom"),"Study")');
  assert.equal(c.Flow.on(), true);
  const saved = JSON.stringify(c.data());
  vm.runInContext('D.plan=E.empty();delete D.flow', c);
  hand(c, `D=${saved}`);
  assert.equal(c.Flow.on(), true);
});

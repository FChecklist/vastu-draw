// Project VDRW. Relay 2.1.0 (audit R11): one generic fault harness that replaces the earlier sweeps.
// Every scenario is run once clean (to count its storage and registry calls), then again with ONE fault at each of those
// calls, in each of five modes (throw, applyThrow, hang, crash, crashApplied). The whole scenario is swept, every step
// included (no slice). After the fault the system settles; then the invariants are checked:
//   I1 at most 20 rooms hold data
//   I2 no ticket binding lost: every room with data is bound to its ticket
//   I3 no orphan keys after settling (one reconcile and the timers' retries)
//   I4 an acknowledged (200) save is readable; a save that was answered as failed leaves the previous copy
//   I5 after expiry every room is empty and every ticket binding is free; every ticket can admit a new room again
// run: node --test relay-fault-harness.test.js    (CI runs it with the other unit tests)
// The worker under test: RELAY_WORKER=<path to worker.js> overrides sync-relay/worker.js (used to show the PR 54 worker fails).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const T = (p) => path.join(__dirname, p);
const TICKET_KEY = 'test-ticket-key-0123456789abcdef';
const MIN = 60 * 1000, DAY = 24 * 3600 * 1000;
const hex = n => n.toString(16).padStart(32, '0');
const R1 = hex(0x101), R2 = hex(0x102), R3 = hex(0x103), R4 = hex(0x104), R5 = hex(0x105), R6 = hex(0x106);
const SMALL = new Uint8Array([65, 66]);
const BIG = new Uint8Array(1_200_000).map((_, i) => i % 251);     // two stored parts (1 MB each)

let tk, mod;
async function setup() {
  if (!mod) {
    mod = await import(pathToFileURL(process.env.RELAY_WORKER || T('sync-relay/worker.js')).href);
    tk = await import(pathToFileURL(T('sync-relay/tickets.js')).href);
  }
  return { mod, tk };
}
const sims = [];
async function newSim(nameVisible = true) {
  const { mod: m } = await setup();
  const { Sim } = await import(pathToFileURL(T('sync-relay/tools/relay-sim.mjs')).href);
  const s = new Sim(m, TICKET_KEY, { nameVisible });
  sims.push(s);
  return s;
}
let relay;   // the relay-sim module, loaded once
async function simModule() {
  if (!relay) relay = await import(pathToFileURL(T('sync-relay/tools/relay-sim.mjs')).href);
  return relay;
}
const codes = {};
async function codeFor(n) {
  if (!codes[n]) { await setup(); codes[n] = await tk.makeTicket(TICKET_KEY, n); }
  return codes[n];
}

// The scenarios. Each save names the ticket its room uses for a first save (the code is filled in below).
function scenarios() {
  const save = (room, name, bytes, ticket) => ({ op: 'save', room, name, bytes, ticket });
  const del = (room, name) => ({ op: 'delete', room, name });
  return {
    'first save, update, read, delete, expiry': [
      save(R1, 'drawing', SMALL, 1),
      save(R1, 'drawing', BIG, 1),                          // an update: a new generation with two parts
      { op: 'get', room: R1, name: 'drawing' },
      save(R2, 'p-photo1', SMALL, 2),
      del(R1, 'drawing'),
      { op: 'reconcile' },
      { op: 'advance', ms: DAY },
      save(R1, 'p-photo2', SMALL, 1),
      { op: 'get', room: R2, name: 'p-photo1' },
      { op: 'advance', ms: 8 * DAY },                       // R2 expires (its last save is 9 days old)
      { op: 'reconcile' },
    ],
    'ticket bound, refused for a second room, freed on erase, reused': [
      save(R3, 'drawing', BIG, 3),
      save(R4, 'drawing', SMALL, 3),                        // refused: the ticket is bound to R3
      { op: 'reconcile' },
      { op: 'advance', ms: 8 * DAY },                       // R3 expires and its ticket is freed
      save(R4, 'drawing', SMALL, 3),                        // now admitted
      { op: 'get', room: R4, name: 'drawing' },
      { op: 'reconcile' },
    ],
    'photos saved, replaced, deleted, timers of a live room': [
      save(R5, 'p-photo1', BIG, 4),
      save(R5, 'p-photo1', SMALL, 4),
      save(R5, 'drawing', SMALL, 4),
      del(R5, 'p-photo1'),
      { op: 'advance', ms: 3 * MIN },
      { op: 'reconcile' },
      save(R6, 'drawing', SMALL, 5),
      { op: 'advance', ms: 10 * MIN },
      { op: 'reconcile' },
      { op: 'advance', ms: 2 * DAY },
    ],
  };
}

// Runs the steps under one plan, then settles and checks. Returns the list of violations (empty = all invariants hold).
// One run, with a watchdog: a run that has not ended after WATCHDOG_MS is reported with the call it was waiting in (audit R11).
const WATCHDOG_MS = 10000;
const describeCall = e => (e ? `${e.where} ${e.key || ''} (object ${String(e.id || '').slice(0, 4)})` : 'no call yet');
async function runOne(steps, plan, nameVisible = true) {
  const { newModel, runSteps, checkLive, settle, quiesce, checkExpired, within, PROBE_MS } = await simModule();
  const s = await newSim(nameVisible);
  const model = newModel();
  const out = [];
  const body = (async () => {
    if (plan) s.plans.set(plan.at, plan.mode);
    await runSteps(s, steps, model);
    out.push(...model.violations);
    s.plans.clear();
    await settle(s);
    out.push(...(await checkLive(s, model)));
    await quiesce(s);
    out.push(...checkExpired(s));
    // I5, continued: every ticket can admit a new room again
    for (const n of new Set(steps.filter(x => x.ticket).map(x => x.ticket))) {
      const room = hex(0xf00 + n);
      const probe = async () => within(s.client(room, new Request(`https://relay.test/r/${room}/drawing?base=0`, { method: 'PUT', headers: { 'x-ticket': await codeFor(n) }, body: SMALL })), PROBE_MS);
      let r = await probe();
      if (r.timedOut) { s.killAll(); r = await probe(); }   // a stalled object is restarted by the platform
      if (r.timedOut || !r.ok || r.value.status !== 200) out.push(`I5 ticket ${n} cannot admit a new room after expiry (${r.timedOut ? 'no answer' : r.ok ? r.value.status : r.error.message})`);
    }
    if (s.alarmErrors.length) out.push(`an alarm rejected: ${s.alarmErrors.map(e => e.error.message).join('; ')}`);
    return out;
  })();
  let watchdog;
  const expired = new Promise(resolve => { watchdog = setTimeout(() => resolve('WATCHDOG'), WATCHDOG_MS); });
  const result = await Promise.race([body, expired]);
  clearTimeout(watchdog);
  s.restore();
  if (result === 'WATCHDOG') {
    return [`WATCHDOG: the run did not end within ${WATCHDOG_MS / 1000} s; it was waiting in call #${s.calls}: ${describeCall(s.log[s.calls - 1])}`];
  }
  return result;
}

async function countCalls(steps) {
  const { runSteps, newModel } = await simModule();
  const s = await newSim();
  try { await runSteps(s, steps, newModel()); return s.calls; }
  finally { s.restore(); }
}

async function withCodes(steps) {
  for (const st of steps) if (st.op === 'save') st.code = await codeFor(st.ticket);
  return steps;
}

// Every scenario runs twice: with ctx.id.name visible, and with it undefined (as it can be in production; audit R11).
for (const nameVisible of [true, false]) for (const [name, raw] of Object.entries(scenarios())) {
  test(`fault sweep, every call and every mode, unsliced: ${name} [ctx.id.name ${nameVisible ? 'visible' : 'undefined'}]`, async () => {
    const steps = await withCodes(raw);
    const { MODES } = await simModule();
    const n = await countCalls(steps);
    assert.ok(n >= 40, `the scenario makes enough storage and registry calls to sweep (got ${n})`);
    const failures = [];
    let runs = 0;
    for (const mode of MODES) {
      for (let at = 1; at <= n; at++) {
        runs++;
        const v = await runOne(steps, { at, mode }, nameVisible);
        if (v.length) failures.push(`${mode} at call ${at}: ${v.slice(0, 3).join(' | ')}`);
      }
    }
    // the clean run must hold too
    const clean = await runOne(steps, null, nameVisible);
    assert.deepEqual(clean, [], 'the clean run holds every invariant');
    assert.deepEqual(failures.slice(0, 12), [], `${failures.length} of ${runs} faulted runs broke an invariant (first 12 shown)`);
  });
}

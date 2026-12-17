// Test helper for the relay (not product code, not uploaded: sync-relay/ is excluded from the app upload).
// It simulates the Cloudflare platform around sync-relay/worker.js: one storage per object (a Map and an alarm slot),
// a clock, objects that can be restarted (their in-memory state is lost, their storage is kept), and injected faults at
// EVERY storage call and EVERY call from one object to another (the registry, a room's status).
// Fault modes, applied to one call:
//   throw         the call fails and nothing is applied
//   applyThrow    the call is applied, then the caller gets an error (a lost reply)
//   hang          the call never answers
//   crash         the object dies before the call (in-memory state lost; storage kept)
//   crashApplied  the call is applied, then the object dies before it can answer
import { pathToFileURL } from "node:url";

export const MIN = 60 * 1000, DAY = 24 * 3600 * 1000, KEEP = 7 * DAY;
export const REGISTRY = "__registry__";
export const T0 = 1_800_000_000_000;
export const MODES = ["throw", "applyThrow", "hang", "crash", "crashApplied"];
export const STEP_MS = 150;            // a step that has not answered after this long (real time) is taken as hung (generous: test files run in parallel)
export const PROBE_MS = 5000;         // the reads and probes made after a run (real time)
const clone = v => (v === undefined ? undefined : structuredClone(v));
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function faultError(mode, where) {
  const e = new Error(`fault: ${mode} at ${where}`);
  e.mode = mode;
  return e;
}
// Resolves to {ok, value} or {ok:false, error} or {timedOut:true}, never waits longer than STEP_MS.
export async function within(promise, ms = STEP_MS) {
  return Promise.race([
    promise.then(value => ({ ok: true, value }), error => ({ ok: false, error })),
    sleep(ms).then(() => ({ timedOut: true })),
  ]);
}

export class Sim {
  constructor(mod, ticketKey, env = {}) {
    this.mod = mod;
    this.now = T0;
    this.calls = 0;                 // every storage call and every object-to-object call, in order
    this.plans = new Map();         // call number -> fault mode
    this.gate = null;               // optional async hook (where, key, objectId) run before each storage call
    this.stores = new Map();        // object id -> { data: Map, alarm }
    this.instances = new Map();     // object id -> { inst, room }
    this.deleteSizes = [];
    this.refusals = new Map();      // object id -> how many of its next setAlarm calls the platform refuses (audit A13)
    this.log = [];                  // one entry per call: { n, where, key, id }
    this.alarmErrors = [];
    const { nameVisible = true, ...rest } = env;
    this.nameVisible = nameVisible;   // false: ctx.id.name is undefined inside the objects, as it can be in production (audit R11)
    this.envBase = { TICKET_KEY: ticketKey, CALL_MS: 10, ...rest };
    this.realNow = Date.now;
    Date.now = () => this.now;
  }
  restore() { Date.now = this.realNow; }

  store(id) {
    if (!this.stores.has(id)) this.stores.set(id, { data: new Map(), alarm: null });
    return this.stores.get(id);
  }
  // Counts one call (storage or object-to-object) and returns the fault planned for it, if any. The log keeps what each call was.
  tick(meta) { this.calls++; this.log.push({ n: this.calls, ...meta }); return this.plans.get(this.calls) || null; }
  findCall(pred) { const hit = this.log.find(pred); return hit ? hit.n : -1; }
  kill(id, inst) {
    inst.dead = true;
    const rec = this.instances.get(id);
    if (rec && rec.inst === inst) this.instances.delete(id);
  }
  killObject(id) { const rec = this.instances.get(id); if (rec) this.kill(id, rec.inst); }
  killAll() { for (const id of [...this.instances.keys()]) this.killObject(id); }

  // The object with this id, created on demand. After a kill the next call starts a fresh object over the same storage.
  object(id) {
    let rec = this.instances.get(id);
    if (!rec) {
      const inst = { dead: false };
      const ctx = { id: this.nameVisible ? { name: id } : { toString: () => id }, storage: this.storageFor(id, inst), getWebSockets: () => [], acceptWebSocket() {} };
      rec = { inst, room: new this.mod.Room(ctx, this.envFor(id, inst)) };
      this.instances.set(id, rec);
    }
    return rec.room;
  }
  envFor(id, inst) {
    const sim = this;
    return {
      ...this.envBase,
      ROOMS: {
        idFromName: n => n,
        get: target => ({ fetch: req => sim.doFetch(id, inst, target, req) }),   // the caller is this object
      },
    };
  }
  // An object-to-object call (a room asking the registry, the registry asking a room). Faults apply to the caller's side.
  async doFetch(callerId, callerInst, target, req) {
    if (callerInst.dead) throw faultError("crash", `fetch to ${target.slice(0, 8)} from a dead object`);
    const where = `fetch ${target.slice(0, 8)}`;
    if (this.gate) await this.gate("fetch", target, callerId);
    const mode = this.tick({ where: "fetch", key: target, id: callerId });
    if (mode === "hang") return new Promise(() => {});
    if (mode === "throw") throw faultError("throw", where);
    if (mode === "crash") { this.kill(callerId, callerInst); throw faultError("crash", where); }
    const res = await this.object(target).fetch(req);
    if (callerInst.dead) throw faultError("crash", `${where}: the caller died before it could use the answer`);
    if (mode === "applyThrow") throw faultError("applyThrow", where);
    if (mode === "crashApplied") { this.kill(callerId, callerInst); throw faultError("crashApplied", where); }
    return res;
  }

  storageFor(id, inst) {
    const sim = this, st = this.store(id);
    const run = async (where, key, apply) => {
      if (inst.dead) throw faultError("crash", `${where} ${key} (instance gone)`);
      if (sim.gate) await sim.gate(where, key, id);
      const mode = sim.tick({ where, key, id });
      if (mode === "hang") return new Promise(() => {});
      if (mode === "throw") throw faultError("throw", `${where} ${key}`);
      if (mode === "crash") { sim.kill(id, inst); throw faultError("crash", `${where} ${key}`); }
      const out = apply();
      if (mode === "applyThrow") throw faultError("applyThrow", `${where} ${key}`);
      if (mode === "crashApplied") { sim.kill(id, inst); throw faultError("crashApplied", `${where} ${key}`); }
      return out;
    };
    return {
      get: key => run("get", key, () => clone(st.data.get(key))),
      put: (key, value) => run("put", key, () => { st.data.set(key, clone(value)); }),
      delete: keys => {
        const list = Array.isArray(keys) ? keys : [keys];
        return run("delete", `${list.length} keys`, () => {
          sim.deleteSizes.push(list.length);
          if (list.length > 128) throw new Error("too many keys in one call");   // the platform limit
          for (const k of list) st.data.delete(k);
        });
      },
      list: () => run("list", "", () => new Map(st.data)),                 // keys and values by reference: only the keys are read
      setAlarm: t => run("setAlarm", "", () => {
        const left = sim.refusals.get(id) || 0;
        if (left > 0) { sim.refusals.set(id, left - 1); throw new Error("setAlarm refused by the platform"); }
        st.alarm = t;
      }),
      getAlarm: () => run("getAlarm", "", () => st.alarm),
      deleteAlarm: () => run("deleteAlarm", "", () => { st.alarm = null; }),
    };
  }

  // Runs every alarm that is due. An alarm that does not answer in time is taken as a crash of that object.
  async runDueAlarms() {
    let ran = 0;
    for (const id of [...this.stores.keys()]) {
      const st = this.stores.get(id);
      if (st.alarm == null || st.alarm > this.now) continue;
      st.alarm = null;
      ran++;
      const r = await within(this.object(id).alarm());
      if (r.timedOut) this.killObject(id);
      else if (!r.ok) this.alarmErrors.push({ id, error: r.error });
    }
    return ran;
  }
  // The client's view: a request straight to an object (not faulted: faults are injected inside the system, not at the client).
  // A reply from an object that died while it was answering never reaches the client (a dead object cannot answer).
  client(id, req) {
    const room = this.object(id), inst = this.instances.get(id).inst;
    return room.fetch(req).then(res => {
      if (inst.dead) throw faultError("crash", "reply from an object that died");
      return res;
    });
  }
}

// The steps a scenario is made of. Each returns nothing; its effect is recorded in the model.
// model.keys: "room/name" -> { ack: bytes|null (null = absent), ackAt, maybe: [bytes|null] }
export function newModel() { return { keys: new Map(), violations: [] }; }
function entry(model, key) {
  if (!model.keys.has(key)) model.keys.set(key, { ack: null, ackAt: -Infinity, maybe: [] });
  return model.keys.get(key);
}

export async function runSteps(sim, steps, model) {
  for (const s of steps) {
    if (s.op === "advance") { sim.now += s.ms; await sim.runDueAlarms(); continue; }
    if (s.op === "reconcile") {
      const r = await within(sim.client(REGISTRY, new Request("https://registry.internal/registry/reconcile", { method: "POST" })));
      if (r.timedOut) sim.killAll();
      continue;
    }
    if (s.op === "get") {
      const r = await within(sim.client(s.room, new Request(`https://relay.test/r/${s.room}/${s.name}`)));
      if (r.timedOut) sim.killAll();
      continue;
    }
    const key = `${s.room}/${s.name}`;
    const e = entry(model, key);
    let req;
    if (s.op === "save") {
      const rev = (sim.store(s.room).data.get("index") || {}).rev || 0;      // the client's last known revision
      req = new Request(`https://relay.test/r/${s.room}/${s.name}?base=${rev}`, { method: "PUT", headers: { "x-ticket": s.code }, body: s.bytes });
    } else {
      const rev = (sim.store(s.room).data.get("index") || {}).rev || 0;
      req = new Request(`https://relay.test/r/${s.room}/${s.name}?base=${rev}`, { method: "DELETE" });
    }
    const value = s.op === "save" ? s.bytes : null;      // what the key holds if this step succeeds (null = deleted)
    const r = await within(sim.client(s.room, req));
    if (r.timedOut) {
      sim.killAll();                                    // the object is stuck: the platform restarts it
      e.maybe.push(value);
      continue;
    }
    if (!r.ok) {
      if (r.error.mode === "throw" || r.error.mode === "applyThrow") {
        // a fault that is not a crash must be answered by the room, never thrown to the caller
        model.violations.push(`unanswered: ${s.op} ${key} threw ${r.error.message}`);
      }
      e.maybe.push(value);                              // the outcome is unknown: the old copy or the new one
      continue;
    }
    if (r.value.status === 200) {
      e.ack = value; e.ackAt = sim.now; e.maybe = [];   // acknowledged: this copy must be readable from now on
    }
    // any other answer (409, 503, 413 ...) is a save that failed: the previous acknowledged copy stands (I4)
  }
}

function sameBytes(a, b) {
  if (a === null || b === null) return a === b;
  return Buffer.from(a).equals(Buffer.from(b));
}
// The invariants, checked once faults are cleared and the system has had time to settle. Returns a list of violations.
export async function checkLive(sim, model) {
  const out = [];
  const bindings = sim.store(REGISTRY).data.get("tickets") || {};
  const boundTo = new Map(Object.entries(bindings).map(([n, b]) => [b.room, Number(n)]));
  const rooms = [...sim.stores.keys()].filter(id => id !== REGISTRY);
  const withData = rooms.filter(id => sim.store(id).data.has("index") || [...sim.store(id).data.keys()].some(k => k !== "meta"));
  if (withData.length > 20) out.push(`I1 ${withData.length} rooms hold data (limit 20)`);
  for (const id of rooms) {
    const d = sim.store(id).data, index = d.get("index");
    const named = new Set();
    if (index) for (const [name, e] of Object.entries(index.names || {})) for (let i = 0; i < e.parts; i++) named.add(`${name}@${e.gen}#${i}`);
    if (index && !boundTo.has(id)) out.push(`I2 room ${id.slice(0, 4)} holds data but has no ticket binding`);
    const orphans = [...d.keys()].filter(k => k !== "index" && k !== "meta" && !named.has(k));
    if (orphans.length) out.push(`I3 room ${id.slice(0, 4)} holds orphan keys after settling: ${orphans.join(",")}`);
  }
  for (const [key, e] of model.keys) {
    if (sim.now - e.ackAt > KEEP) continue;             // older than 7 days: its erase may be due, not checked here
    const [room, name] = key.split("/");
    let r = await within(sim.client(room, new Request(`https://relay.test/r/${room}/${name}`)), PROBE_MS);
    if (r.timedOut) { sim.killAll(); r = await within(sim.client(room, new Request(`https://relay.test/r/${room}/${name}`)), PROBE_MS); }   // a stalled object is restarted by the platform (its queue is lost with it)
    if (r.timedOut) { sim.killAll(); out.push(`I4 ${key}: the read did not answer`); continue; }
    if (!r.ok) { out.push(`I4 ${key}: the read threw ${r.error.message}`); continue; }
    const res = r.value;
    const got = res.status === 404 ? null : res.status === 200 ? new Uint8Array(await res.arrayBuffer()) : undefined;
    if (got === undefined) { out.push(`I4 ${key}: GET answered ${res.status}`); continue; }
    const allowed = [e.ack, ...e.maybe];
    if (!allowed.some(v => sameBytes(v, got))) out.push(`I4 ${key}: GET does not match the acknowledged copy`);
  }
  return out;
}
// Lets time pass until every timer has run and the registry has freed what it can. Returns when nothing is pending.
export async function quiesce(sim) {
  sim.plans.clear(); sim.gate = null;
  sim.now += 9 * DAY;
  for (let round = 0; round < 400; round++) {
    const ran = await sim.runDueAlarms();
    sim.now += 2 * MIN;
    if (round % 20 === 19) sim.now += 70 * MIN;
    await within(sim.client(REGISTRY, new Request("https://registry.internal/registry/reconcile", { method: "POST" })));
    const pending = [...sim.stores.values()].some(s => s.alarm != null) || Object.keys(sim.store(REGISTRY).data.get("tickets") || {}).length > 0;
    if (!pending && ran === 0) break;
  }
}
// Settling after faults: a reconcile, then time for the timers and their retries, three times over.
export async function settle(sim) {
  sim.plans.clear(); sim.gate = null;
  for (let i = 0; i < 3; i++) {
    await within(sim.client(REGISTRY, new Request("https://registry.internal/registry/reconcile", { method: "POST" })));
    sim.now += 3 * MIN;
    await sim.runDueAlarms();
  }
}
// After expiry: every room is empty, and every ticket binding is free (I5).
export function checkExpired(sim) {
  const out = [];
  for (const id of sim.stores.keys()) {
    if (id === REGISTRY) continue;
    const d = sim.store(id).data;
    const keys = [...d.keys()].filter(k => k !== "meta");
    if (keys.length) out.push(`I5 room ${id.slice(0, 4)} still holds ${keys.join(",")}`);
  }
  const b = Object.keys(sim.store(REGISTRY).data.get("tickets") || {});
  if (b.length) out.push(`I5 ticket bindings still held: ${b.join(",")}`);
  return out;
}
export function fileUrl(p) { return pathToFileURL(p).href; }

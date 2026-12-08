/* Putting together what two devices changed since they last agreed.
   base = last agreed drawing, mine = this device, theirs = the other. Where both changed the same value,
   the other device wins. Walls and corners are kept as one piece so a plan is never half of each. */
(function (g) {
  const text = v => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(n => [n, x[n]])) : x));
  const same = (a, b) => text(a) === text(b);
  const isObj = v => v && typeof v === "object" && !Array.isArray(v);
  const hasIds = a => Array.isArray(a) && a.every(x => isObj(x) && x.id !== undefined);
  const WHOLE = ["nodes", "walls", "names"], COUNTERS = ["next", "d", "w", "o"];

  function list(key, base, mine, theirs) {
    const b = new Map((base || []).map(x => [x.id, x])), m = new Map(mine.map(x => [x.id, x])), t = new Map(theirs.map(x => [x.id, x]));
    const out = [], late = [];
    for (const x of theirs) {
      const was = b.get(x.id), me = m.get(x.id);
      if (!me) { if (!was || !same(was, x)) out.push(x); continue; }
      if (!was && !same(me, x)) { out.push(x); late.push(me); continue; }
      out.push(merge(key, was, me, x));
    }
    for (const x of mine) if (!t.has(x.id) && (!b.has(x.id) || !same(b.get(x.id), x))) out.push(x);
    /* both added something at the same moment under the same number: keep both */
    let id = Math.max(0, ...out.map(x => x.id), ...mine.map(x => x.id));
    for (const x of late) {
      const copy = { ...x, id: ++id };
      if (copy.no !== undefined) copy.no = 1 + Math.max(0, ...out.filter(y => y.type === copy.type).map(y => y.no));
      out.push(copy);
    }
    return out;
  }

  function merge(key, base, mine, theirs) {
    if (same(mine, theirs)) return mine;
    if (base !== undefined && same(mine, base)) return theirs;
    if (base !== undefined && same(theirs, base)) return mine;
    if (COUNTERS.includes(key) && typeof mine === "number" && typeof theirs === "number") return Math.max(mine, theirs);
    if (WHOLE.includes(key)) return theirs;
    if (hasIds(mine) && hasIds(theirs)) return list(key, base, mine, theirs);
    if (Array.isArray(mine) && Array.isArray(theirs) && Array.isArray(base) && mine.length === theirs.length && base.length === mine.length)
      return mine.map((v, i) => merge(key, base[i], v, theirs[i]));
    if (isObj(mine) && isObj(theirs)) {
      const out = {};
      for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
        const was = isObj(base) ? base[k] : undefined;
        if (!(k in mine)) { if (was === undefined || !same(was, theirs[k])) out[k] = theirs[k]; }
        else if (!(k in theirs)) { if (was === undefined || !same(was, mine[k])) out[k] = mine[k]; }
        else out[k] = merge(k, was, mine[k], theirs[k]);
      }
      return out;
    }
    return theirs;
  }

  /* after putting two sides together, the next new number must be above every number in use */
  function counters(f) {
    if (!f || !f.plan) return;
    /* the same object lives in several stages: count each once for numbering */
    const items = f.items || Object.values(f.versions || {}).flatMap(v => v.items || []), openings = f.openings || [], top = (list, k) => Math.max(0, ...list.map(x => x[k] || 0));
    f.plan.next = Math.max(f.plan.next || 1, 1 + Math.max(top(items, "id"), top(openings, "id")));
    if (f.nextNo) {
      f.nextNo.o = Math.max(f.nextNo.o, 1 + top(items, "no"));
      f.nextNo.d = Math.max(f.nextNo.d, 1 + top(openings.filter(o => o.type === "door"), "no"));
      f.nextNo.w = Math.max(f.nextNo.w, 1 + top(openings.filter(o => o.type === "window"), "no"));
    }
  }
  function together(base, mine, theirs) {
    const out = JSON.parse(JSON.stringify(merge("", base, mine, theirs)));
    for (const f of out.floors ? Object.values(out.floors) : [out]) counters(f);
    return out;
  }

  const api = { merge: together, same };
  if (typeof module !== "undefined") module.exports = api; else g.Merge = api;
})(this);

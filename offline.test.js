// Project VDRW. Version 1.5.0. Change CHG-VDRW-20261228-001. The offline worker: its file list matches the upload folder, and its
// offline and update rules (run here with a made-up network and cache store). Run: node --test offline.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("vm");
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { spawnSync } = require("child_process");
const BASE = "https://app.test/";
const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");

const constant = (src, name) => vm.runInNewContext(src + "\n" + name + ";", { self: { addEventListener() {} }, URL, Set });

function run(src) {
  const handlers = {}, stores = new Map(), net = { down: false, body: "v1" };
  const open = async name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return { put: async (u, r) => { m.set(u, r); }, match: async u => m.has(u) ? m.get(u).clone() : undefined };
  };
  const caches = { open, keys: async () => [...stores.keys()], delete: async name => stores.delete(name) };
  const fetch = async req => {
    if (net.down) throw new TypeError("offline");
    return new Response(net.body + " " + (typeof req === "string" ? req : req.url).slice(BASE.length));
  };
  const self = { registration: { scope: BASE }, addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } };
  vm.runInNewContext(src, { self, caches, fetch, URL, Response, Set, Promise, setTimeout, clearTimeout });
  const step = async type => { let p; handlers[type]({ waitUntil: x => { p = x; } }); await p; };
  // the answer the worker gives, or null when it leaves the request to the browser
  const ask = async (path, opts = {}) => {
    let p = null;
    handlers.fetch({ request: { method: opts.method || "GET", url: path.startsWith("http") ? path : BASE + path, mode: opts.mode || "no-cors" }, clientId: "c", resultingClientId: "c", respondWith: x => { p = x; } });
    return p ? (await p).text() : null;
  };
  return { net, stores, step, ask };
}

async function behaves(src, prefix) {
  const shell = constant(src, "SHELL");
  const w = run(src);
  w.stores.set(prefix + "app-old", new Map());
  w.stores.set("someone-else", new Map());
  await w.step("install");
  await w.step("activate");
  const cache = prefix + "app-" + constant(src, "VERSION");
  assert.equal(w.stores.get(cache).size, shell.length, "every file is kept at install");
  assert.equal(w.stores.has(prefix + "app-old"), false, "the old version's cache is deleted");
  assert.equal(w.stores.has("someone-else"), true);
  w.net.body = "v2";
  assert.equal(await w.ask("", { mode: "navigate" }), "v2 ", "online: the page comes from the network");
  assert.equal(await w.ask("app.js"), "v2 app.js", "online: files come from the network");
  assert.equal(await w.ask("version.json"), "v2 version.json");
  w.net.down = true;
  assert.equal(await w.ask("", { mode: "navigate" }), "v1 index.html", "offline: the kept page");
  assert.equal(await w.ask("?from=home", { mode: "navigate" }), "v1 index.html");
  for (const f of shell) assert.equal(await w.ask(f), "v1 " + f, "offline: " + f);
  w.net.down = false;
  assert.equal(await w.ask("app.js"), "v1 app.js", "a page opened from the kept copy takes its files from it too");
  assert.equal(await w.ask("https://elsewhere.test/x.js"), null);
  assert.equal(await w.ask("app.js", { method: "POST" }), null);
  assert.equal(await w.ask("not-a-file.js"), null);
}
const sw = read("sw.js");
const shell = constant(sw, "SHELL"), big = constant(sw, "BIG");

test("every app file in the upload folder is kept, and nothing else is listed", () => {
  const r = spawnSync(process.platform === "win32" ? "python" : "python3", ["build_upload.py", "--print-allow"], { cwd: __dirname, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  // not asked for by a page: host settings, search-engine files, the licence note, and the laptop layout that is not loaded
  const notAsked = ["sw.js", "404.html", "_headers", "robots.txt", "sitemap.xml", "llms.txt", "LICENSE", "VERSION", "laptop.css", "laptop.js"];
  const expected = r.stdout.split(/\r?\n/).filter(f => f && !notAsked.includes(f)).concat("vendor/LICENSES.txt");
  assert.deepEqual([...shell].sort(), expected.sort());
  shell.forEach(f => assert.ok(fs.existsSync(path.join(__dirname, f)), f));
});
test("everything the pages and the manifest point to is kept", () => {
  for (const page of ["index.html", "privacy.html", "terms.html", "sample.html"])
    for (const m of read(page).matchAll(/(?:src|href)="([^"#:]+)"/g)) {
      const f = m[1].replace(/^\//, "");
      if (f) assert.ok(shell.includes(f) || shell.includes(f + ".html"), page + " uses " + f);
    }
  JSON.parse(read("manifest.webmanifest")).icons.forEach(i => assert.ok(shell.includes(i.src), i.src));
});
test("the large reading files are the ones in deploy-required.json, and their cache name follows their contents", () => {
  const req = JSON.parse(read("deploy-required.json"));
  const keys = Object.keys(req).filter(k => !k.startsWith("_")).sort();
  assert.deepEqual([...big].sort(), keys);
  const hash = crypto.createHash("sha256").update(keys.map(k => req[k].sha256).join("")).digest("hex").slice(0, 12);
  assert.equal(constant(sw, "BIG_CACHE"), "vdrw-big-" + hash, "an engine file changed: set BIG_CACHE in sw.js to vdrw-big-" + hash);
});
test("the offline worker carries this version", () => {
  const v = read("VERSION").trim();
  assert.equal(constant(sw, "VERSION"), v);
  assert.ok(read("index.html").includes('name="app-version" content="' + v + '"'));
});
test("kept at install, network first online, the kept copy offline", async () => {
  await behaves(sw, "vdrw-");
});

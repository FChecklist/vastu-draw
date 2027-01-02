/* Project VDRW. Version 1.8.0. Change CHG-VDRW-20270102-003. Date 2027-01-02.
   Purpose: the app opens without internet after the first visit, and nobody is left on an old version.
   How: while online, pages and app files always come from the network. The copy kept on the phone is used only when the network
   cannot be reached (or a page takes more than 4 seconds). Each version has its own cache; older ones are deleted.
   It never reloads a page: pwa.js shows "New version - Reload" and the user decides. */
const VERSION = "1.8.3";
/* every app file, kept at install (a test checks this list against the upload folder) */
const SHELL = [
  "index.html", "privacy.html", "terms.html", "sample.html", "app.css", "phone.css",
  "icons.js", "engine.js", "astro.js", "reader.js", "walls.js", "ocr.js", "pictures.js", "quality.js", "floors.js", "photos.js", "compass.js", "merge.js",
  "app.js", "import.js", "views.js", "phone.js", "compare.js", "edit.js", "about.js", "sync.js", "flow.js", "guide.js", "clients.js", "nav.js", "pwa.js", "signin.js",
  "version.json", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "logo-mark.png", "vendor/LICENSES.txt"
];
/* the large reading engines (about 27 MB): fetched quietly after the first visit and kept between versions, because they rarely change */
const BIG = [
  "models/det.onnx", "models/rec.onnx", "models/dict.json", "vendor/ort-wasm-simd-threaded.wasm", "vendor/ort-wasm-simd-threaded.mjs",
  "vendor/ort.wasm.min.js", "vendor/pdf.min.mjs", "vendor/pdf.worker.min.mjs"
];
const PREFIX = "vdrw-";
const CACHE = PREFIX + "app-" + VERSION;
/* named after the recorded contents in deploy-required.json: a changed engine file gives a new name (checked by a test) */
const BIG_CACHE = PREFIX + "big-c1bca8cd2fbd";
const SLOW_MS = 4000;

const full = path => new URL(path, self.registration.scope).href;
/* Cloudflare redirects "x.html" to "x"; a browser refuses a redirected answer for a page, so the mark is removed */
const plain = async r => r.redirected ? new Response(await r.blob(), { status: r.status, statusText: r.statusText, headers: r.headers }) : r;
async function keep(cache, path) {
  const r = await fetch(full(path), { cache: "no-cache" });
  if (!r.ok) throw new Error(path + " " + r.status);
  await cache.put(full(path), await plain(r));
}
const kept = async (name, path) => (await caches.open(name)).match(full(path));

self.addEventListener("install", e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await Promise.all(SHELL.map(p => keep(c, p)));   // all or nothing: a half copy never replaces a whole one
  await self.skipWaiting();
})()));
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE && k !== BIG_CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

/* pages that had to be opened from the kept copy take all their files from it too, so versions are never mixed */
const offlinePages = new Set();
function pageName(path) {
  if (path === "") return "index.html";
  return SHELL.indexOf(path + ".html") >= 0 ? path + ".html" : path;
}
/* network first; answers { r, old } where old means the kept copy was used */
async function fresh(request, name) {
  try {
    const r = await fetch(request, request.mode === "navigate" ? undefined : { cache: "no-cache" });
    if (r.status >= 500) { const c = await kept(CACHE, name); if (c) return { r: c, old: true }; }
    return { r, old: false };
  } catch (err) {
    const c = await kept(CACHE, name);
    if (c) return { r: c, old: true };
    throw err;
  }
}
async function page(e, name) {
  const net = fresh(e.request, name);
  net.catch(() => {});
  let timer;
  const slow = new Promise(done => { timer = setTimeout(done, SLOW_MS); })
    .then(() => kept(CACHE, name)).then(c => c ? { r: c, old: true } : net);
  const answer = await Promise.race([net, slow]);
  clearTimeout(timer);
  if (answer.old) offlinePages.add(e.resultingClientId);
  return answer.r;
}
async function big(request, path) {
  const c = await caches.open(BIG_CACHE);
  const have = await c.match(full(path));
  if (have) return have;
  const r = await fetch(request);
  if (r.ok) c.put(full(path), await plain(r.clone())).catch(() => {});
  return r;
}
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url), base = new URL(self.registration.scope);
  if (r.method !== "GET" || u.origin !== base.origin) return;       // sync and other sites are left alone
  const path = u.pathname.slice(base.pathname.length);
  if (BIG.indexOf(path) >= 0) { e.respondWith(big(r, path)); return; }
  const isPage = r.mode === "navigate";
  const name = isPage ? pageName(path) : path;
  if (SHELL.indexOf(name) < 0) return;
  if (isPage) e.respondWith(page(e, name));
  else if (offlinePages.has(e.clientId)) e.respondWith(kept(CACHE, name).then(c => c || fetch(r)));
  else e.respondWith(fresh(r, name).then(a => a.r));
});

async function warm() {
  if (self.navigator && self.navigator.connection && self.navigator.connection.saveData) return;   // the user asked to save data
  const c = await caches.open(BIG_CACHE);
  for (const p of BIG) {
    try { if (!(await c.match(full(p)))) await keep(c, p); }
    catch (err) { return; }          // no network or no room: tried again on the next visit
  }
}
self.addEventListener("message", e => {
  const type = e.data && e.data.type;
  if (type === "version" && e.ports[0]) e.ports[0].postMessage(VERSION);
  if (type === "warm") e.waitUntil(warm());
});

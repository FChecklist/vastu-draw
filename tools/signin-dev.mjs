/* Project VDRW. Change CHG-VDRW-20270102-003. Local try of sign-in, never deployed: serves the app on http://localhost:8788,
   runs the real sign-in code against a database in memory (Node's own SQLite), and prints the code instead of sending e-mail. */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handle } from "../functions/_lib/signin.mjs";
import { memoryD1 } from "./memory-d1.mjs";
import { codeMail } from "../mail-worker/index.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = { AUTH_SECRET: "local-try-only-not-a-real-secret", DB: memoryD1() };
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".webmanifest": "application/manifest+json", ".wasm": "application/wasm" };
const fakeSend = async (_env, to, code) => { console.log("Fake e-mail to " + to + ": " + codeMail(code).subject); return true; };

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://" + (req.headers.host || "localhost:8788"));
  if (url.pathname.startsWith("/api/auth/")) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const request = new Request(url, { method: req.method, headers: req.headers, body: req.method === "POST" ? Buffer.concat(chunks) : undefined });
    const r = await handle(request, env, Date.now(), fakeSend);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    return res.end(await r.text());
  }
  const file = path.join(root, url.pathname === "/" ? "index.html" : path.normalize(url.pathname));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end("not found"); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}).listen(8788, "127.0.0.1", () => console.log("http://localhost:8788"));

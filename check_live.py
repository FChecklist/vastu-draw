# Checks the live site against this repo. Read-only: it only reads public files. Run by hand after a deploy (CI cannot see what was uploaded).
# Run: python check_live.py   (needs internet). Exit 1 if anything is wrong. Every check runs; none stops the others.
#   1. the live /version.json number equals the VERSION file;
#   2. every file in deploy-required.json (text reader models, ONNX and PDF engines) is live, with the recorded size and SHA-256, and is not an HTML page;
#   3. internal paths (/docs/, /e2e/, /package.json, /playwright.config.js, /sync-relay/, /r/) are NOT served as app content (they must answer 404).
import hashlib, json, sys, urllib.error, urllib.request

BASE = "https://vastu-draw.pages.dev"
HEAD = {"User-Agent": "vastu-draw-release-check/1.0"}
bad = []

def fetch(path):
    """(status, content-type, bytes); a 4xx/5xx answer is returned, not raised"""
    try:
        with urllib.request.urlopen(urllib.request.Request(f"{BASE}/{path}", headers=HEAD), timeout=60) as r:
            return r.status, r.headers.get("content-type") or "", r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get("content-type") or "", b""
    except Exception as e:
        return None, str(e), b""

local = open("VERSION", encoding="utf-8").read().strip()
status, ctype, body = fetch("version.json")
try:
    live = json.loads(body.decode("utf-8"))["app"]
    if live != local:
        bad.append(f"live version {live} differs from repo VERSION {local}")
except Exception:
    bad.append(f"could not read /version.json (status {status})")

required = {k: v for k, v in json.load(open("deploy-required.json", encoding="utf-8")).items() if not k.startswith("_")}
for path, want in required.items():
    status, ctype, body = fetch(path)
    if status != 200 or "text/html" in ctype:
        bad.append(f"{path}: status {status}, {ctype}")
    elif len(body) != want["size"] or hashlib.sha256(body).hexdigest() != want["sha256"]:
        bad.append(f"{path}: {len(body)} bytes, not the recorded size or content")

for path in ["docs/", "e2e/", "package.json", "playwright.config.js", "sync-relay/", "r/", ".github/", "project/"]:
    status, ctype, body = fetch(path)
    if status != 404:
        bad.append(f"/{path} answered {status}; internal paths must answer 404")

if bad:
    print("FAIL: " + "; ".join(bad))
    sys.exit(1)
print(f"OK live {local}: version matches, all {len(required)} required files have the recorded size and content, internal paths answer 404")

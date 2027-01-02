# Checks the live site against this repo. Read-only: it only reads public files. Run by hand after a deploy (CI cannot see what was uploaded).
# Run: python check_live.py   (needs internet). Exit 1 if anything is wrong. Every check runs; none stops the others.
#   1. the live /version.json number equals the VERSION file;
#   2. every file in deploy-required.json (text reader models, ONNX and PDF engines) is live with the recorded size and SHA-256, and is not an HTML page;
#   3. NAMED files that are in the repository but must NOT be published (package.json, build_upload.py, README.md, one test file, one doc, ...) do not answer 200.
# What it does NOT prove: that no other file was uploaded (a folder address such as /docs/ answers 404 on Cloudflare Pages even when a file is inside it, so folders are not probed).
# The upload folder itself is checked, completely, by `python build_upload.py` before the upload.
import hashlib, json, sys, urllib.error, urllib.request

BASE = "https://vastu-draw.pages.dev"
HEAD = {"User-Agent": "vastu-draw-release-check/1.0"}
# real files of this repository that are excluded from the upload (see .assetsignore)
MUST_NOT_BE_SERVED = ["package.json", "package-lock.json", "playwright.config.js", "build_upload.py", "check_live.py", "check_version.py", "deploy-required.json",
                      "deploy.test.js", "engine.test.js", "README.md", "CHANGELOG.md", "DEPLOYS.md", "VERSIONING.md", ".assetsignore", ".gitignore", "TEST-REPORT-0.6.1.md",
                      "docs/technical/FILE_PATH_REGISTER.md", "e2e/helpers.js", "e2e/edit-plan.spec.js", "e2e/fixtures/golden-plan.draw", "project/PROJECT_PLAN.md",
                      "sync-relay/worker.js", ".github/workflows/test.yml", "functions/_lib/signin.mjs", "signin.test.js",
                      "wrangler.toml", "mail-worker/index.mjs", "mail-worker/wrangler.toml"]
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

for path in MUST_NOT_BE_SERVED:
    status, ctype, body = fetch(path)
    if status is None:  # fail closed: a probe that could not be made proves nothing
        bad.append(f"/{path} could not be probed ({ctype})")
    elif status == 200:
        bad.append(f"/{path} is served (200); it must not be published")
    elif status >= 500 or status == 429:  # round 24: a server error or rate limit proves nothing either way: fail closed
        bad.append(f"/{path} could not be checked (status {status})")

# sign-in: without the server part and its settings nobody new can get in
status, ctype, body = fetch("api/auth/me")
if status != 200 or b'"signedIn"' not in body:
    bad.append(f"/api/auth/me does not answer (status {status}): Functions, AUTH_SECRET or the DB binding are missing")
# the mail settings: the MAIL binding, the mail Worker and its sender. This sends nothing, so it does NOT prove that a code
# arrives (domain set-up, plan, sending limits): sign in with a real code after every release that touches sign-in (README).
status, ctype, body = fetch("api/auth/health")
if status != 200 or b'"mail":true' not in body:
    bad.append(f"/api/auth/health: sign-in mail is not set up (status {status}): nobody new can sign in")

if bad:
    print("FAIL: " + "; ".join(bad))
    sys.exit(1)
print(f"OK live {local}: version matches, all {len(required)} required files have the recorded size and content, and the {len(MUST_NOT_BE_SERVED)} named internal files did not answer 200 (folders are not probed; this does not prove that no other file was uploaded)")

# Compares the live site's version.json with the VERSION file in this repo.
# Why: after a deploy, the live number must match the tag. Read-only: it only reads the public file.
# Run: python check_live.py   (needs internet). Exit 1 if they differ or the site cannot be read.
import json, sys, urllib.request
LIVE = "https://vastu-draw.pages.dev/version.json"
local = open("VERSION", encoding="utf-8").read().strip()
try:
    req = urllib.request.Request(LIVE, headers={"User-Agent": "vastu-draw-release-check/1.0"})
    with urllib.request.urlopen(req, timeout=20) as r:
        live = json.loads(r.read().decode("utf-8"))["app"]
except Exception as e:
    print(f"FAIL: could not read {LIVE}: {e}")
    sys.exit(1)
if live != local:
    print(f"FAIL: live {live} differs from repo VERSION {local}")
    sys.exit(1)
print(f"OK live {live} matches VERSION {local}")
# 1.1.0: the files the app cannot work without must be live too, with the right size (1.0.8 lacked models/ and answered 404).
import os
required = {k: v for k, v in json.load(open("deploy-required.json", encoding="utf-8")).items() if not k.startswith("_")}
base = LIVE.rsplit("/", 1)[0]
bad = []
for path, size in required.items():
    try:
        with urllib.request.urlopen(urllib.request.Request(f"{base}/{path}", headers={"User-Agent": "vastu-draw-release-check/1.0"}), timeout=60) as r:
            n = len(r.read())
            if r.status != 200 or n != size or "text/html" in (r.headers.get("content-type") or ""):
                bad.append(f"{path}: status {r.status}, {n} bytes, {r.headers.get('content-type')}")
    except Exception as e:
        bad.append(f"{path}: {e}")
if bad:
    print("FAIL: required files not live as expected: " + "; ".join(bad))
    sys.exit(1)
print(f"OK all {len(required)} required files are live with the right size")

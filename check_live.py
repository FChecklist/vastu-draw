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

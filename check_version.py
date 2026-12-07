import json, re, sys
r = lambda n: open(n, encoding="utf-8").read()
v = r("VERSION").strip()
bad = []
if not re.fullmatch(r"\d+\.\d+\.\d+", v): bad.append("VERSION is not X.Y.Z")
if json.loads(r("version.json"))["app"] != v: bad.append("version.json differs")
if f"v{v}:" not in r("index.html"): bad.append("app header differs")
if f"## {v} " not in r("CHANGELOG.md"): bad.append("no notes in CHANGELOG.md")
if f">v{v}<" not in r("draw.html"): bad.append("draw.html differs")
print("OK " + v if not bad else "FAIL: " + "; ".join(bad))
sys.exit(1 if bad else 0)

import json, re, sys
r = lambda n: open(n, encoding="utf-8").read()
v = r("VERSION").strip()
bad = []
if not re.fullmatch(r"\d+\.\d+\.\d+", v): bad.append("VERSION is not X.Y.Z")
if json.loads(r("version.json"))["app"] != v: bad.append("version.json differs")
if f">v{v}<" not in r("index.html"): bad.append("app header differs")
if f'name="app-version" content="{v}"' not in r("index.html"): bad.append("app-version meta differs")
if f'const VERSION = "{v}";' not in r("sw.js"): bad.append("sw.js version differs")
if f"## {v} " not in r("CHANGELOG.md"): bad.append("no notes in CHANGELOG.md")
# round 29: the privacy and terms pages carry the version and the date of this release (the date from CHANGELOG)
m = re.search(rf"## {re.escape(v)} - (\d{{4}})-(\d\d)-(\d\d)", r("CHANGELOG.md"))
if not m: bad.append("no release date for this version in CHANGELOG.md")
else:
    import datetime
    d = datetime.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]  # 1.1.1: fixed English names, not the machine's locale
    stamp = f"{d.day} {MONTHS[d.month - 1]} {d.year}"
    if f"(version {v})" not in r("privacy.html") or stamp not in r("privacy.html"): bad.append("privacy.html stamp differs from this version")
    if f"(page version {v}" not in r("terms.html") or stamp not in r("terms.html"): bad.append("terms.html stamp differs from this version")
print("OK " + v if not bad else "FAIL: " + "; ".join(bad))
sys.exit(1 if bad else 0)

# Project VDRW. Version 1.1.0. Change CHG-VDRW-20261214-001.
# Purpose: BUILD the folder that is uploaded to Cloudflare Pages, and CHECK that exact folder.
#   python build_upload.py                  builds dist-upload/ from the files git tracks, minus what .assetsignore lists, then checks it
#   python build_upload.py --verify-only F  checks any folder F (for example the one about to be uploaded) without building
#   python build_upload.py --list           prints the paths of the deploy set
#   python build_upload.py --allow-dirty    (tests only) do not insist that the copied files equal the committed ones
# The check, on the folder itself (it REFUSES a bad folder; it does not filter anything):
#   - every file in deploy-required.json (text reader models, ONNX and PDF engines) is there with exactly the recorded size;
#   - no file in the folder is 25 MiB or more (the Pages limit);
#   - none of the DENIED paths is there (tests, tool settings, docs, repo files): this list is written out here on purpose and does
#     not depend on .assetsignore, so removing a line from .assetsignore cannot let them through (the check fails instead);
#   - every top-level file is one of the app's files listed BY NAME below, and the only folders are models/ and vendor/. A new app
#     file (for example a new .js file) must be added to ALLOW_TOP_FILES on purpose, in the same commit;
#   - when it was built, every copied file is byte-for-byte what git has committed (a build with uncommitted edits is refused,
#     BEFORE an earlier dist-upload/ is touched).
# Why: live 1.0.8 had no models/ folder (404), so the text reader could not start. Most likely (unproven) the 1.0.x upload
# folder was built by hand without models/. Upload dist-upload/ and nothing else. This script cannot see what is uploaded
# afterwards: after the deploy, run `python check_live.py` (by hand) to check the live site.
import fnmatch, json, os, shutil, subprocess, sys

OUT = "dist-upload"
DENY_PREFIXES = ["e2e/", "docs/", "project/", "sync-relay/", ".github/", "node_modules/", "functions/", "dist-upload/", "release/"]
DENY_NAMES = ["package.json", "package-lock.json", "playwright.config.js", ".gitignore", ".gitattributes", ".assetsignore",
              "DEPLOYS.md", "VERSIONING.md", "READING-RULES.md", "deploy-required.json"]
DENY_GLOBS = ["*.py", "*.test.js", "TEST-REPORT-*.md", "pw.local.config.js"]
ALLOW_TOP_FILES = ["index.html", "privacy.html", "terms.html", "sample.html", "404.html", "app.css", "phone.css", "laptop.css",
                   "about.js", "app.js", "compare.js", "compass.js", "edit.js", "engine.js", "floors.js", "import.js", "laptop.js", "merge.js",
                   "ocr.js", "phone.js", "photos.js", "pictures.js", "reader.js", "sync.js", "views.js",
                   "version.json", "VERSION", "robots.txt", "sitemap.xml", "_headers", "LICENSE", "README.md", "CHANGELOG.md"]
ALLOW_TOP_DIRS = ["models", "vendor"]
LIMIT = 25 * 1024 * 1024

def ignored_patterns():
    return [l.strip() for l in open(".assetsignore", encoding="utf-8") if l.strip() and not l.strip().startswith("#")]

def is_ignored(path, pats):
    for p in pats:
        if p.endswith("/"):
            if path.startswith(p):
                return True
        elif fnmatch.fnmatch(path, p) or fnmatch.fnmatch(os.path.basename(path), p):
            return True
    return False

def denied(rel):  # True when a path is one that must never be in the folder (used by verify(), which refuses; it does not remove anything)
    base = os.path.basename(rel)
    return (any(rel.startswith(p) for p in DENY_PREFIXES) or rel in DENY_NAMES or base in DENY_NAMES
            or any(fnmatch.fnmatch(base, g) or fnmatch.fnmatch(rel, g) for g in DENY_GLOBS))

def tracked():
    out = subprocess.run(["git", "ls-files", "-s"], capture_output=True, text=True, check=True).stdout.split("\n")
    return {line.split("\t", 1)[1]: line.split()[1] for line in out if "\t" in line}  # path -> committed blob id

def deploy_set():
    pats = ignored_patterns()
    return [f for f in tracked() if not is_ignored(f, pats)]

def required():
    return {k: v for k, v in json.load(open("deploy-required.json", encoding="utf-8")).items() if not k.startswith("_")}

def blob_id(path):
    return subprocess.run(["git", "hash-object", path], capture_output=True, text=True, check=True).stdout.strip()

def mark_of(dst):  # kept NEXT TO the folder, never inside it, so it can never be uploaded
    return dst.rstrip("/\\") + ".vdrw-mark"

def build(dst, allow_dirty=False):
    if os.path.exists(dst) and not os.path.exists(mark_of(dst)):
        sys.exit(f"FAIL: {dst} exists and is not an upload folder made by this script; remove it or choose another name")
    blobs, files, dirty = tracked(), deploy_set(), []
    for f in files:
        if not allow_dirty and blob_id(f) != blobs[f]:
            dirty.append(f)
    if dirty:  # refuse first: an earlier dist-upload/ is left exactly as it was
        sys.exit("FAIL: these files differ from what is committed (commit or discard first): " + ", ".join(dirty[:10]))
    if os.path.exists(dst):
        shutil.rmtree(dst)
    for f in files:
        os.makedirs(os.path.dirname(os.path.join(dst, f)) or dst, exist_ok=True)
        shutil.copyfile(f, os.path.join(dst, f))
    open(mark_of(dst), "w").write("built by build_upload.py\n")
    return files

def verify(folder):
    bad = []
    for path, size in required().items():
        full = os.path.join(folder, path)
        if not os.path.isfile(full):
            bad.append(f"{path}: not in the folder")
        elif os.path.getsize(full) != size:
            bad.append(f"{path}: {os.path.getsize(full)} bytes, expected {size}")
    for root, _, names in os.walk(folder):
        for n in names:
            full = os.path.join(root, n)
            rel = os.path.relpath(full, folder).replace(os.sep, "/")
            top = rel.split("/")[0]
            if os.path.getsize(full) >= LIMIT:
                bad.append(f"{rel}: 25 MiB or more (the Pages limit)")
            if denied(rel):
                bad.append(f"{rel}: must not be uploaded")
            elif "/" in rel and top not in ALLOW_TOP_DIRS:
                bad.append(f"{rel}: folder '{top}' is not one the app serves")
            elif "/" not in rel and not any(fnmatch.fnmatch(rel, g) for g in ALLOW_TOP_FILES):
                bad.append(f"{rel}: not an expected top-level file")
    return bad

if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if "--list" in sys.argv:
        print("\n".join(deploy_set())); sys.exit(0)
    if "--verify-only" in sys.argv:
        folder = args[0]
    else:
        folder = args[0] if args else OUT
        n = len(build(folder, allow_dirty="--allow-dirty" in sys.argv))
        print(f"built {folder} with {n} files")
    bad = verify(folder)
    print(f"OK {folder} has all {len(required())} required files with the right size and nothing that must stay home" if not bad else "FAIL: " + "; ".join(bad))
    sys.exit(1 if bad else 0)

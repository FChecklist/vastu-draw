# Project VDRW. Version 1.2.0. Change CHG-VDRW-20261214-001 (1.2.0 added astro.js to the allow list, CHG-VDRW-20261217-001).
# Purpose: BUILD the folder that is uploaded to Cloudflare Pages, and CHECK that exact folder.
#   python build_upload.py                  builds dist-upload/ from the files git tracks, minus what .assetsignore lists, then checks it
#   python build_upload.py --verify-only F  checks any folder F (for example the one about to be uploaded) without building
#   python build_upload.py --list           prints the paths of the deploy set
#   python build_upload.py --allow-dirty    (tests only: refused unless the environment variable VDRW_TEST=1 is set)
# The check, on the folder itself (it REFUSES a bad folder; it does not filter anything):
#   - every file in deploy-required.json (text reader models, ONNX and PDF engines) is there with exactly the recorded size;
#   - no file in the folder is 25 MiB or more (the Pages limit);
#   - none of the DENIED paths is there (tests, tool settings, docs, repo files): this list is written out here on purpose and does
#     not depend on .assetsignore, so removing a line from .assetsignore cannot let them through (the check fails instead);
#   - every top-level file is one of the app's files listed BY NAME below, and the only folders are models/ and vendor/. A new app
#     file (for example a new .js file) must be added to ALLOW_TOP_FILES on purpose, in the same commit;
#   - every name in ALLOW_TOP_FILES is in the folder, and every script, stylesheet and page that the served pages point to
#     (src= and href= in the top-level .html files) is in the folder too, so a file taken out by mistake cannot slip through;
#   - when it was built, git must report no edit (staged or not) and no new untracked file that would be served: the build is
#     refused otherwise, BEFORE an earlier dist-upload/ is touched. It compares with the last COMMIT (HEAD), but it does not
#     check that HEAD is a tagged release: build from the tag you mean to deploy.
# Why: live 1.0.8 had no models/ folder (404), so the text reader could not start. Most likely (unproven) the 1.0.x upload
# folder was built by hand without models/. Upload dist-upload/ and nothing else. This script cannot see what is uploaded
# afterwards: after the deploy, run `python check_live.py` (by hand) to check the live site.
import fnmatch, hashlib, json, os, re, shutil, subprocess, sys

OUT = "dist-upload"
DENY_PREFIXES = ["e2e/", "docs/", "project/", "sync-relay/", ".github/", "node_modules/", "functions/", "mail-worker/", "dist-upload/", "release/"]
DENY_NAMES = ["README.md", "CHANGELOG.md", "package.json", "package-lock.json", "playwright.config.js", ".gitignore", ".gitattributes", ".assetsignore",
              "DEPLOYS.md", "VERSIONING.md", "READING-RULES.md", "deploy-required.json", "wrangler.toml"]
DENY_GLOBS = ["*.py", "*.test.js", "TEST-REPORT-*.md", "pw.local.config.js"]
ALLOW_TOP_FILES = ["index.html", "privacy.html", "terms.html", "sample.html", "404.html", "app.css", "phone.css", "laptop.css",
                   "about.js", "app.js", "astro.js", "compare.js", "compass.js", "edit.js", "engine.js", "floors.js", "import.js", "laptop.js", "merge.js",
                   "ocr.js", "icons.js", "quality.js", "guide.js", "flow.js", "phone.js", "photos.js", "pictures.js", "reader.js", "walls.js", "sync.js", "views.js",
                   "sw.js", "pwa.js", "clients.js", "nav.js", "signin.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "logo-mark.png",
                   "version.json", "VERSION", "robots.txt", "sitemap.xml", "llms.txt", "_headers", "LICENSE"]
ALLOW_TOP_DIRS = ["models", "vendor"]
# the files allowed INSIDE those two folders, by name; any other file there (a note, a backup, an old model) is refused
ALLOW_SUB = {"models": ["det.onnx", "rec.onnx", "dict.json"],
             "vendor": ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs", "ort.wasm.min.js", "pdf.min.mjs", "pdf.worker.min.mjs", "LICENSES.txt", "LICENSE-pdfjs.txt"]}
LIMIT = 25 * 1024 * 1024

def ignored_patterns():
    return [l.strip() for l in open(".assetsignore", encoding="utf-8") if l.strip() and not l.strip().startswith("#")]

def is_ignored(path, pats):
    for p in pats:
        if p.endswith("/"):
            if path.startswith(p):
                return True
        elif fnmatch.fnmatchcase(path, p) or fnmatch.fnmatchcase(os.path.basename(path), p):
            return True
    return False

def denied(rel):  # True when a path is one that must never be in the folder (used by verify(), which refuses; it does not remove anything)
    base = os.path.basename(rel)
    return (any(rel.startswith(p) for p in DENY_PREFIXES) or rel in DENY_NAMES or base in DENY_NAMES
            or any(fnmatch.fnmatchcase(base, g) or fnmatch.fnmatchcase(rel, g) for g in DENY_GLOBS))

def tracked():
    out = subprocess.run(["git", "-c", "core.quotePath=false", "ls-files", "-s"], capture_output=True, text=True, check=True).stdout.split("\n")
    return {line.split("\t", 1)[1]: line.split()[1] for line in out if "\t" in line}  # path -> committed blob id

def deploy_set():
    pats = ignored_patterns()
    return [f for f in tracked() if not is_ignored(f, pats)]

def required():
    """path -> {"size": bytes, "sha256": hex}"""
    return {k: v for k, v in json.load(open("deploy-required.json", encoding="utf-8")).items() if not k.startswith("_")}

def sha256_of(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()

def changed_files():
    """paths git reports as edited (staged or not), or new and untracked (git-ignored files are not reported)"""
    out = subprocess.run(["git", "-c", "core.quotePath=false", "status", "--porcelain", "--untracked-files=all"], capture_output=True, text=True, check=True).stdout.split("\n")
    return {l[3:].split(" -> ")[-1].strip('"') for l in out if len(l) > 3}

def mark_of(dst):  # kept NEXT TO the folder, never inside it, so it can never be uploaded
    return dst.rstrip("/\\") + ".vdrw-mark"

def build(dst, allow_dirty=False):
    if os.path.exists(dst) and not os.path.exists(mark_of(dst)):
        sys.exit(f"FAIL: {dst} exists and is not an upload folder made by this script; remove it or choose another name")
    files, pats = deploy_set(), ignored_patterns()
    if not allow_dirty:
        control = {".assetsignore", "deploy-required.json", "build_upload.py"}  # these decide what is built, so an edit to them counts too
        dirty = sorted(p for p in changed_files() if (p in files) or (p in control) or p.startswith("functions/") or p == "wrangler.toml" or (p not in tracked() and not is_ignored(p, pats) and not denied(p)))
        if dirty:  # refuse first: an earlier dist-upload/ is left exactly as it was
            sys.exit("FAIL: these files are edited or new since the last commit (commit or discard them first): " + ", ".join(dirty[:10]))
    if os.path.exists(dst):
        shutil.rmtree(dst)
    open(mark_of(dst), "w").write("built by build_upload.py\n")
    try:
        for n, f in enumerate(files):
            if n == 1 and os.environ.get("VDRW_TEST") == "1" and os.environ.get("VDRW_FORCE_COPY_FAIL") == "1":
                raise OSError("forced copy failure (test)")
            os.makedirs(os.path.dirname(os.path.join(dst, f)) or dst, exist_ok=True)
            shutil.copyfile(f, os.path.join(dst, f))
    except BaseException:
        shutil.rmtree(dst, ignore_errors=True)  # a half-built folder must not be left to be uploaded
        raise
    return files

def missing_references(folder):
    """every local script, stylesheet, picture or page that a top-level .html file points to must be in the folder.
    It reads src=, href= and srcset= (quoted or not, any letter case). It does NOT see CSS url(...), meta content=, files a script loads while
    it runs (the models and the ONNX engine: those are checked through deploy-required.json), or links built in JavaScript."""
    bad = []
    for page in sorted(n for n in os.listdir(folder) if n.lower().endswith(".html")):
        text = open(os.path.join(folder, page), encoding="utf-8").read()
        refs = set()
        for m in re.finditer(r'(?i)\b(src|href|srcset)\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>"\']+))', text):
            value = next(g for g in m.groups()[1:] if g is not None)
            if m.group(1).lower() == "srcset":  # "a.png 1x, b.png 2x": the first word of each part is a file
                refs.update(part.strip().split()[0] for part in value.split(",") if part.strip())
            else:
                refs.add(value.strip())
        for ref in sorted(refs):
            if not ref or re.match(r"^(?:[a-zA-Z][a-zA-Z0-9+.-]*:|//|#)", ref):  # any "scheme:" (https:, mailto:, tel:, data:, ...), "//host", or "#"
                continue
            path = ref.split("#")[0].split("?")[0].lstrip("/")
            if path in ("", "."):
                path = "index.html"
            as_dir = path.endswith("/")
            path = path.rstrip("/")
            cands = [path + "/index.html", path + ".html"] if as_dir or "." not in os.path.basename(path) else [path]
            if not any(os.path.isfile(os.path.join(folder, c)) for c in cands):
                bad.append(f"{page} points to {ref}, which is not in the folder")
    return bad

def verify(folder):
    bad = ["forced failure (test)"] if os.environ.get("VDRW_TEST") == "1" and os.environ.get("VDRW_FORCE_BAD") == "1" else []
    for path, want in required().items():
        full, size = os.path.join(folder, path), want["size"]
        if not os.path.isfile(full):
            bad.append(f"{path}: not in the folder")
        elif os.path.getsize(full) != size:
            bad.append(f"{path}: {os.path.getsize(full)} bytes, expected {size}")
        elif sha256_of(full) != want["sha256"]:
            bad.append(f"{path}: the content is not the recorded one (SHA-256 differs)")
    for top, names in ALLOW_SUB.items():
        for name in names:
            if not os.path.isfile(os.path.join(folder, top, name)):
                bad.append(f"{top}/{name}: a file that must be in the folder is missing")
    for name in ALLOW_TOP_FILES:
        if not os.path.isfile(os.path.join(folder, name)):
            bad.append(f"{name}: an app file that must be in the folder is missing")
    bad += missing_references(folder)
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
            elif "/" in rel and rel[len(top) + 1:] not in ALLOW_SUB[top]:
                bad.append(f"{rel}: not an expected file in {top}/")
            elif "/" not in rel and not any(fnmatch.fnmatchcase(rel, g) for g in ALLOW_TOP_FILES):
                bad.append(f"{rel}: not an expected top-level file")
    return bad

if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if "--root" in sys.argv:  # tests: work in another checkout of the repository (round 24: moved before the tag check, which must look at that checkout)
        root = sys.argv[sys.argv.index("--root") + 1]; os.chdir(root); args = [a for a in args if a != root]
    if "--for-deploy" in sys.argv:  # the build that is uploaded: strict, from a tag, and with no test switches in the environment
        if any(k.startswith("VDRW_") for k in os.environ) or "--allow-dirty" in sys.argv:
            sys.exit("FAIL: --for-deploy refuses test switches (VDRW_* environment variables, --allow-dirty).")
        if "--root" in sys.argv:  # round 26: --root is for tests only; a deploy build never comes from another checkout
            sys.exit("FAIL: --for-deploy refuses --root (a test checkout).")
        tag = subprocess.run(["git", "describe", "--exact-match", "--tags", "HEAD"], capture_output=True, text=True).stdout.strip()
        if not tag:
            sys.exit("FAIL: --for-deploy needs HEAD to be a tagged release: check out the tag and build again.")
        version = open("VERSION", encoding="utf-8").read().strip()
        if tag != "v" + version:  # round 26: the tag must be the tag of this VERSION (a scratch tag is refused)
            sys.exit(f"FAIL: --for-deploy needs the tag v{version} (VERSION says {version}); HEAD is tagged {tag}.")
    if "--print-allow" in sys.argv:
        print("\n".join(ALLOW_TOP_FILES)); sys.exit(0)
    if "--list" in sys.argv:
        print("\n".join(deploy_set())); sys.exit(0)
    if "--verify-only" in sys.argv:
        folder = args[0]
    else:
        folder = args[0] if args else OUT
        if "--allow-dirty" in sys.argv and os.environ.get("VDRW_TEST") != "1":
            sys.exit("FAIL: --allow-dirty is for the automatic tests only (VDRW_TEST=1). Commit your changes and build again.")
        n = len(build(folder, allow_dirty="--allow-dirty" in sys.argv))
        tag = subprocess.run(["git", "describe", "--exact-match", "--tags", "HEAD"], capture_output=True, text=True).stdout.strip()
        print(f"HEAD is the tag {tag}" if tag else "WARNING: HEAD is not a tagged release. Deploy only a committed, tagged version (VERSIONING.md): check out the tag and build again.")
        print(f"built {folder} with {n} files")
    bad = verify(folder)
    if bad and "--verify-only" not in sys.argv and os.path.isdir(folder) and os.path.exists(mark_of(folder)):
        shutil.rmtree(folder)  # a folder that failed its own check must not be left lying around to be uploaded
    print(f"OK {folder} has all {len(required())} required files with the right size and nothing that must stay home" if not bad else "FAIL: " + "; ".join(bad))
    sys.exit(1 if bad else 0)

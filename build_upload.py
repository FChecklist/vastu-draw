# Project VDRW. Version 1.1.0. Change CHG-VDRW-20261214-001.
# Purpose: BUILD the folder that is uploaded to Cloudflare Pages, and CHECK that exact folder.
#   python build_upload.py                  builds dist-upload/ from the files git tracks, minus what .assetsignore lists, then checks it
#   python build_upload.py --verify-only F  checks any folder F (for example the one about to be uploaded) without building
#   python build_upload.py --list           prints the paths of the deploy set
# The check: every file in deploy-required.json (the text reader models and the ONNX and PDF engines) is in the folder, has
# exactly the recorded size, is under the 25 MiB Pages limit, and the folder holds none of the internal paths (.assetsignore).
# Why: live 1.0.8 had no models/ folder (404), so the text reader could not start. Most likely (unproven) the 1.0.x upload
# folder was built by hand without models/. Upload dist-upload/ and nothing else. This script cannot see what is uploaded
# afterwards: after the deploy, run `python check_live.py` (by hand) to check the live site.
import fnmatch, json, os, shutil, subprocess, sys

OUT = "dist-upload"
MARK = ".vdrw-upload-folder"  # only a folder carrying this mark may be wiped and rebuilt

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

def deploy_set():
    files = subprocess.run(["git", "ls-files"], capture_output=True, text=True, check=True).stdout.split("\n")
    pats = ignored_patterns()
    return [f for f in files if f and not is_ignored(f, pats)]

def required():
    return {k: v for k, v in json.load(open("deploy-required.json", encoding="utf-8")).items() if not k.startswith("_")}

def build(dst):
    if os.path.exists(dst):
        if not os.path.exists(os.path.join(dst, MARK)):
            sys.exit(f"FAIL: {dst} exists and is not an upload folder made by this script; remove it or choose another name")
        shutil.rmtree(dst)
    files = deploy_set()
    for f in files:
        os.makedirs(os.path.dirname(os.path.join(dst, f)) or dst, exist_ok=True)
        shutil.copyfile(f, os.path.join(dst, f))
    open(os.path.join(dst, MARK), "w").write("built by build_upload.py\n")
    return files

def verify(folder):
    bad, pats = [], ignored_patterns()
    for path, size in required().items():
        full = os.path.join(folder, path)
        if not os.path.isfile(full):
            bad.append(f"{path}: not in the folder")
        elif os.path.getsize(full) != size:
            bad.append(f"{path}: {os.path.getsize(full)} bytes, expected {size}")
        elif size >= 25 * 1024 * 1024:
            bad.append(f"{path}: over the 25 MiB Pages limit")
    for root, _, names in os.walk(folder):
        for n in names:
            rel = os.path.relpath(os.path.join(root, n), folder).replace(os.sep, "/")
            if rel != MARK and is_ignored(rel, pats):
                bad.append(f"{rel}: is in the folder but .assetsignore says it must not be uploaded")
    return bad

if __name__ == "__main__":
    if "--list" in sys.argv:
        print("\n".join(deploy_set())); sys.exit(0)
    if "--verify-only" in sys.argv:
        folder = sys.argv[sys.argv.index("--verify-only") + 1]
    else:
        folder = OUT if len(sys.argv) < 2 or sys.argv[1].startswith("--") else sys.argv[1]
        n = len(build(folder))
        print(f"built {folder} with {n} files")
    bad = verify(folder)
    print(f"OK {folder} has all {len(required())} required files with the right size and nothing that must stay home" if not bad else "FAIL: " + "; ".join(bad))
    sys.exit(1 if bad else 0)

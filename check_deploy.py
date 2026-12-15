# Project VDRW. Version 1.1.0. Change CHG-VDRW-20261214-001.
# Purpose: say which files a deploy of this commit should contain, and fail if a file the app cannot work without
# (deploy-required.json: the text reader models and the ONNX/PDF engines) is missing, ignored by .assetsignore,
# the wrong size, or too big for Cloudflare Pages (25 MiB per file).
# Why: the live 1.0.8 site had no models/ folder (404), so "Check what was read" could not start the text reader; the
# upload folder was built by hand and left it out. Build the upload folder from `python check_deploy.py --list`.
# Run: python check_deploy.py [--list]   (reads git; no network). Exit 1 on any problem.
import fnmatch, json, os, subprocess, sys

def ignored_patterns():
    pats = []
    for line in open(".assetsignore", encoding="utf-8"):
        line = line.strip()
        if line and not line.startswith("#"):
            pats.append(line)
    return pats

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

if __name__ == "__main__":
    files = deploy_set()
    if "--list" in sys.argv:
        print("\n".join(files))
        sys.exit(0)
    required = {k: v for k, v in json.load(open("deploy-required.json", encoding="utf-8")).items() if not k.startswith("_")}
    bad = []
    for path, size in required.items():
        if path not in files:
            bad.append(f"{path}: not in the deploy set (missing from git, or excluded by .assetsignore)")
        elif not os.path.exists(path) or os.path.getsize(path) != size:
            bad.append(f"{path}: size {os.path.getsize(path) if os.path.exists(path) else 'missing'} differs from deploy-required.json ({size})")
        elif size >= 25 * 1024 * 1024:
            bad.append(f"{path}: {size} bytes is over the 25 MiB Pages limit")
    print("OK deploy set has all %d required files (%d files in total)" % (len(required), len(files)) if not bad else "FAIL: " + "; ".join(bad))
    sys.exit(1 if bad else 0)

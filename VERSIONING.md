# Version rules

## Number: MAJOR.MINOR.PATCH

| Part | Goes up when |
|---|---|
| MAJOR | Something old stops working the old way. 1.0.0 is the first public release, free to use |
| MINOR | A new feature |
| PATCH | A fix or wording change |

## Separate numbers (in version.json)

| Name | Meaning |
|---|---|
| app | The web app |
| drawFormat | Shape of the .draw file. Old files must always open |
| rules | The Vastu expert's rule sheet. Every report prints it. NOT in version.json yet (the file has app, drawFormat and database only); add it there when the rule sheet gets a number |
| database | Number of the last database change |

## Every release

1. Raise the number in VERSION, version.json, the app header, the app-version meta in index.html and VERSION in sw.js.
2. Add notes in CHANGELOG.md.
3. Run `python check_version.py` (must say OK).
4. Commit, then tag `vX.Y.Z`.
5. Cloudflare: deploy only a committed, tagged version, with the deploy message `vX.Y.Z <commit>`. Run `python build_upload.py --for-deploy` (it refuses test switches and an untagged HEAD; plain `python build_upload.py` is for checking): it builds the folder `dist-upload/` from the deploy set (it applies `.assetsignore`, which a direct upload does not do by itself) and checks THAT folder; it must say OK (the text reader models in `models/` and the engines in `vendor/` are in it, with the right sizes). Upload that folder only. The build prints whether HEAD is a tag; if it says WARNING, check out the tag you mean to deploy and build again. If a folder is made any other way, check it with `python build_upload.py --verify-only <folder>` before uploading.
6. Open the live `/version.json` and confirm the number.
6b. Run `python check_live.py` after the deploy. This is a manual step: nothing in CI can see what was uploaded. It must print OK. It checks the live `/version.json` against VERSION, that every file in `deploy-required.json` (the models and engine files) is live with the recorded size and SHA-256 and is not an HTML page, and that named internal files (`package.json`, `README.md`, a test file, a doc, ...) do not answer 200. It cannot prove that no OTHER file was uploaded: only the folder built by `build_upload.py` is checked completely. If it prints FAIL, roll back.
7. Write the Cloudflare deployment ID and the rollback ID in DEPLOYS.md.

No deploy without a version bump.

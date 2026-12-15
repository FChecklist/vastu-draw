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
| rules | The Vastu expert's rule sheet. Every report prints it |
| database | Number of the last database change |

## Every release

1. Raise the number in VERSION, version.json and the app header.
2. Add notes in CHANGELOG.md.
3. Run `python check_version.py` (must say OK).
4. Commit, then tag `vX.Y.Z`.
5. Cloudflare: deploy only a committed, tagged version, with the deploy message `vX.Y.Z <commit>`. Build the upload folder from `python check_deploy.py --list` (it applies `.assetsignore`, which a direct upload does not do by itself) and run `python check_deploy.py` first: it must say OK (the text reader models in `models/` and the engines in `vendor/` are in the set).
6. Open the live `/version.json` and confirm the number.
6b. Run `python check_live.py` after the deploy. It must say OK twice: the version matches, and every file in `deploy-required.json` (`models/det.onnx`, `models/rec.onnx`, `models/dict.json`, `vendor/ort-wasm-simd-threaded.wasm` and the other engine files) answers 200 with the recorded size and is not an HTML page. If it does not, roll back.
7. Write the Cloudflare deployment ID and the rollback ID in DEPLOYS.md.

No deploy without a version bump.

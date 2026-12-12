# Version rules

## Number: MAJOR.MINOR.PATCH

| Part | Goes up when |
|---|---|
| MAJOR | Something old stops working the old way. 1.0.0 is the first public release (free to use; the product is not paid) |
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
5. Cloudflare: deploy only a committed, tagged version, with the deploy message `vX.Y.Z <commit>`.
6. Open the live `/version.json` and confirm the number.
7. Write the Cloudflare deployment ID and the rollback ID in DEPLOYS.md.

No deploy without a version bump.

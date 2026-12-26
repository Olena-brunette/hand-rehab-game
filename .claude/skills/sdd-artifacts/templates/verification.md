---
feature: NNN-slug
verified_at: YYYY-MM-DD HH:MM
candidate_sha: <full SHA from run.mjs status>
spec_sha256: <from run.mjs status --json>
verdict: ACCEPT | REJECT
---

# Verification: <title>

## Checks
| Command | Result |
|---|---|
| `<build>` | ✅ / ❌ <short> |
| `<unit>` | ✅ N passed |
| `<e2e>` | |

## Acceptance criteria
| AC | Verdict | Automated test | Live check in Chrome (Claude in Chrome) |
|---|---|---|---|
| AC-1 | PASS / FAIL / UNVERIFIED | <file::name> → <result> | <steps → observation, GIF: …> or "browser unavailable" |

Browser console: <errors or "clean">

## Requires manual human verification
<ACs that can't be checked without a real camera or sensor: steps for the user.>
- [ ] …

## Safety scenarios
| Scenario | Verdict | Evidence |
|---|---|---|
| Pause and stop | | |
| Input loss | | |
| Session limit | | |
| Camera / input refusal | | |

## Reviews
- clinical-safety-reviewer: <verdict, reviews/…>
- code-reviewer: …
- ux-accessibility-reviewer: …

## Unfinished tasks and issues
- …

## Recommendation
<Accept or send back: which tasks and why.>

## Machine verdict (parsed by run.mjs — keep it last and exact)
```json factory-verdict
{
  "role": "verifier",
  "candidate_sha": "<full SHA>",
  "spec_sha256": "<spec sha256>",
  "criteria": { "AC-1": "PASS" },
  "fingerprint": "<if any FAIL: short normalized cause, e.g. 'AC-3 repetition counted twice on tracking loss'>",
  "summary": "<one line>"
}
```

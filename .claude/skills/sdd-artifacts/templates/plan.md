---
feature: NNN-slug
spec_version: 1
version: 1
created: YYYY-MM-DD
---

# Plan: <title>

## Summary
<2–4 sentences: the core requirement and the chosen approach.>

## Technical context
- Language and version, framework or engine, key libraries (versions):
- Input method and its abstraction (`InputSource`):
- Data storage:
- Testing (unit / integration / e2e, input substitution):
- Target browsers and devices, performance (FPS, input latency):
- Constraints:

## Constitution Check
| Principle | Met? | Comment |
|---|---|---|
| I. Patient safety | ✅/❌ | |
| II. Clinical grounding | | |
| III. Privacy | | |
| IV. Accessibility | | |
| V. Test-first | | |
| VI. Simplicity | | |
| VII. Performance | | |

## Architecture
<Modules and their responsibilities, data flow "input → recognition → exercise logic → render/feedback → storage".
Diagram if needed.>

## Source layout
```
<directory tree touched by the feature>
```

## AC traceability
| AC | Component(s) | How verified (test type) |
|---|---|---|
| AC-1 | | |

## Browser verification (Claude in Chrome)
| AC | URL / params | Steps (`__rehabTest`, clicks) | What to check (`getState()`, `read_page`, screen) | Human only? |
|---|---|---|---|---|
| AC-1 | `/?input=sim` | | | no |

New `__rehabTest` methods this feature needs: …

## Data model
See `data-model.md`.

## Contracts
See `contracts/`.

## Risks and mitigations
| Risk | Likelihood / impact | Mitigation |
|---|---|---|

## Complexity Tracking
<Justified deviations from the constitution. If none — "none".>

## Changelog

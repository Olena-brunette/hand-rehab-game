---
paths:
  - "src/**"
  - "app/**"
  - "packages/**"
  - "tests/**"
  - "e2e/**"
  - "**/*.test.*"
  - "**/*.spec.*"
---

# Code and tests (stack-agnostic)

The architect will add stack-specific rules in `.claude/rules/stack.md` after feature `000-project-setup`.

- Write only what the current task `T-NNN` in `tasks.md` requires. No "while I'm here".
- Test for `AC-N` first (red), then implementation (green), then refactor. The test references `AC-N` in its name or a comment.
- Never weaken or delete existing tests to make them pass. If a test is wrong, say so in the report to the orchestrator.
- Exercise logic (gesture recognition, repetition counting, progression, calibration) is separate from rendering and input
  and is unit-tested without a browser or camera.
- Input (camera, mouse, sensor) sits behind a common interface, so tests can substitute recorded
  or synthetic data for the input source.
- User scenarios are verified end-to-end in a real browser. Unit tests alone are not enough for `passes: true`.
- No secrets or personal data in code, logs or fixtures.

## Test mode for browser verification (Claude in Chrome)
Agents check the game in a real Chrome but can't show a hand to the camera. So the development build must have:
- A URL parameter `?input=sim`: the input source is replaced by a simulator (same `InputSource` interface). Without it — normal input.
- `window.__rehabTest` (dev build and `?input=sim` only, never shipped to production):
  `setPose(...)` / `gesture(...)` — feed a pose or gesture; `loseTracking()` / `restoreTracking()`;
  `getState()` — current screen, score, repetitions, pause, calibration; `reset()` — a clean test profile.
  The exact signature is fixed in the `contracts/` of feature 000-project-setup. New features extend it, never break it.
- Meaningful UI elements are reachable by role and label (`aria-label`), so `read_page` finds them without brittle selectors.
- Application logs use the `[rehab]` prefix so they can be filtered in the console.
- No `alert`, `confirm` or `prompt`: they block the browser extension (and are awkward for patients). Use in-app modals.

# Plan review — ux-accessibility-reviewer — 2026-12-26
Verdict: PASS_WITH_NOTES.
- [medium] ADR 0006: fix in 000 — one history entry per screen (URL and ?input=sim untouched); popstate dispatches the same LEAVE as «Назад»; Back with an open dialog = cancel (like Escape); Back on the station exits. Reducer stays the single source of truth. Short superseding ADR.
- [medium] reminder: non-modal region (role=region + label), initial focus on «Зрозуміло», no Tab trap, so «Назад» stays reachable (AC-5 vs AC-17); record this reading in the spec.
- [medium] pause screen at 844×390 / 200% text: fixed header («Назад», pause) and footer, only the middle scrolls; landscape puts the reminder in the field column; e2e asserts pause controls visible without scrolling.
- [medium] focus manager: fallback when the restore target disappears (first field control or screen heading).
- [low] tests: measure focus-indicator contrast 3:1 directly (axe doesn't); axe with wcag22aa in every state (dialog, reminder, pause, notice) at 390 px; 44 px query covers native checkbox labels.
- [low] touch-action: manipulation on buttons (no double-tap zoom on fast taps).
- [low] <dialog> top layer and test-mode marker get their own safe-area margins and max-height.
Strengths: inline reminder never covers «Назад»; dialogs cancel-first with Escape/outside tap; no timers/penalties; hide → pause; rem sizing and iOS text size; reduced motion checked via getAnimations; icons always with names; targets measured at 5 viewports and 200% text.

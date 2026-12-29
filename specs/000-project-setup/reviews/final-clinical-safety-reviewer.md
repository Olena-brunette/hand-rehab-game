Verdict: PASS_WITH_NOTES

Independent final clinical-safety review of feature 000-project-setup, candidate `0f7cfdbd2acba341845337cd480ec576294e623f`. Nothing was changed.

**Basis for the SHA match.** I had no shell, so I could not run `git rev-parse HEAD` or a diff. `.git` shows `feat/000-project-setup` at `c1e38f4`. `specs/000-project-setup/verification.md:11-12` records that the diff from the candidate to that commit touches only `specs/features.json` and `specs/progress.md`. I rely on that and on the brief for "working tree code = candidate".

**Method.** I read the code. Runtime results below are the Verifier's or the Judge's, and are cited as such.

## Blockers (FAIL)
None.

## What I checked

**1. Pain/fatigue reminder: OK** (constitution I; D-06; AC-5, AC-17)
- The text is calm, has no numbers, tells the player to stop and rest, and says the game only complements the specialist's programme (`D:\pet\hand-rehab-game\src\i18n\uk.ts:66-70`).
- It opens on START (from ready or interrupted) and on every change from active to paused: player, hidden page or lost input (`D:\pet\hand-rehab-game\src\domain\app-state.ts:117-122`).
- After the restructure it still renders in the scrolling middle, outside the control area (`D:\pet\hand-rehab-game\src\view\frame\GameFrame.tsx:264-292`). It is a non-modal region with one button and no focus trap (`D:\pet\hand-rehab-game\src\view\frame\ReminderCard.tsx:15-33`).
- If the player pauses while the start reminder is open, the card remounts and takes focus again (`GameFrame.tsx:208-216`). The Verifier's case K5 confirms this at runtime.
- Input is ignored while it is open (`app-state.ts:214-215`), and the field is disabled (`GameFrame.tsx:255`).

**2. Pause and stop access: OK** (constitution I; `.claude/rules/rehab-safety.md` "Fatigue", "Stop signal"; AC-4, AC-7, AC-16)
- «Назад» is in the header in every lifecycle state, and «Пауза» is there whenever the task is active (`GameFrame.tsx:266-281`). «До станції» is always in the footer (`D:\pet\hand-rehab-game\src\view\frame\FrameControls.tsx:70-76`).
- The pause screen, now inside the shared `<main>`, keeps «Продовжити», «Назад», «Почати з першого рівня» and «До станції», each one action away (`GameFrame.tsx:282-286`; `FrameControls.tsx:33-34, 59-77`).
- The header and footer stay outside the scrolling middle in the stacked and wide layouts (`D:\pet\hand-rehab-game\src\view\frame\GameFrame.module.css:18-31, 89-96, 244-259`).
- Leaving marks the task `interrupted`, with progress kept and no history entry (`D:\pet\hand-rehab-game\src\domain\lifecycle.ts:219-220`; `D:\pet\hand-rehab-game\src\domain\persist-ops.ts:36-41`).
- A confirmation dialog can always be cancelled by button, Escape, a tap outside or browser Back. Initial focus is on cancel (`D:\pet\hand-rehab-game\src\view\components\ConfirmDialog.tsx:42-78`).

**3. Wording without pressure: OK** (constitution I; `docs/knowledge/clinical-constraints.md` "No pressure")
- I read every string in `uk.ts` and found no urgency, blame, loss, streak or norm.
- New texts: «Відпочинь скільки потрібно.» (`uk.ts:63`) sets no rest duration, so it invents no norm. «Не скидати» (`uk.ts:76`) is a clear, safe cancel label. «Не вдалося зберегти останні зміни…» (`uk.ts:87`) does not blame the player.
- The shared status region holds only progress and the completed or interrupted text (`GameFrame.tsx:199-205`). Neither text is punitive.
- There are no game timers. The only `setTimeout` calls outside unit tests are 0 ms plumbing (`D:\pet\hand-rehab-game\src\app\AppProvider.tsx:91`; `D:\pet\hand-rehab-game\src\test-mode\rehab-test-api.ts:329`).

**4. Progress and difficulty: OK** (constitution I, II, V; A-6; AC-6, AC-8)
- The level rises by one, only from a completed task and only on the player's action (`lifecycle.ts:249-261`). Reset returns that game to level 1 (`lifecycle.ts:163-180`).
- Repair progress is the sum of the best completed level per game, taken from history, so a reset cannot lower it. Zero is stated in words, with no target or percentage (`D:\pet\hand-rehab-game\src\domain\progress.ts:15-32`).
- Easing results that would be harder, or would re-enable a disabled movement, are rejected (`D:\pet\hand-rehab-game\src\domain\ease.ts:63-72`).
- No medical numbers appear. The "3 steps" task is test-only and is not a clinical parameter.

**5. Input loss: OK** (constitution I; rehab-safety "Input failure"; AC-7)
- Lost tracking pauses the task (`lifecycle.ts:195`). Hiding or leaving the page pauses it synchronously (`D:\pet\hand-rehab-game\src\platform\visibility.ts:26-37`). Neither path adds credit, and nothing resumes by itself.

**6. Data handling: OK** (constitution III; AC-9, AC-10, AC-14)
- My search of `src` found no network calls, external URLs or camera use. The production CSP is limited to the own origin, plus inline styles and `data:` images (`D:\pet\hand-rehab-game\vite.config.ts:5`).
- History holds only ids, game, level, seed, version, time and outcome (`persist-ops.ts:16-26`). There is no name, diagnosis or strength.
- The write-ahead journal holds the same records, on the device only. It is set before each write starts and shrinks after the commit (`D:\pet\hand-rehab-game\src\platform\storage\repository.ts:186-212`). Journal entries are validated at boot, and entries for quarantined keys are skipped (`repository.ts:247-257`).
- My earlier note N2 (a stale journal could overwrite a newer level) is resolved. The Verifier's K1 and K2 pass, and K1 fails on the old storage code as intended.
- Test mode needs a dev build plus `?input=sim`, and uses a separate database and journal key (`D:\pet\hand-rehab-game\src\test-mode\mode.ts:14-27`; `D:\pet\hand-rehab-game\src\main.tsx:51`).
- Log lines contain record kinds, game names, record keys, counts and error text. I found no medical data in them.

**7. Not applicable in this feature**
- Calibration, target range, camera consent and compensatory movements: no movement is measured here (spec "Edge cases", "Out of scope"; constitution "Deviations").
- Session limits are replaced by the reminder (D-06; constitution "Deviations").

## Notes (none block acceptance)
- **[N1] Record the owner's reminder decision in a durable place (documentation only).**
  - The owner decided on 2026-12-27 that no reminder is shown after a reload-restored pause (`specs/progress.md:110`). I treat this as decided.
  - It does not violate AC-5, whose triggers are the player starting or pausing. I also read constitution I "on pause" as the pause event.
  - However, D-06 says "on the pause screen" (`docs/knowledge/decisions.md:21`), and `contracts/game-module.md:138` lists the card on that screen. `rehab-safety.md` asks for deviations to be recorded in a spec, ADR or the constitution.
  - Suggestion: add the exception to `decisions.md` and the contract so later camera games do not inherit it unnoticed.
- **[N2] Rare loss of the last actions (Verifier O-10, O-11; low).**
  - Operations still queued behind a running write are not journaled (`repository.ts:380-385`). Two tabs also share one journal key.
  - Besides a lost completion, a just-confirmed reset could in principle be lost the same way, and the previous higher level would return after reload. This is my inference from the code; nobody has reproduced it for a reset.
  - The harm is limited: the task returns paused or not started, nothing starts by itself, and reset can be repeated.
  - Suggestion: include queued operations in the journal before games with real physical movement ship.
- **[N3] No immediate notice if the boot replay fails (Verifier O-8; low).** The records stay kept and journaled, but only a log line is written (`repository.ts:269-271`). The player is not told at once that saving is failing (AC-10). It affects trust in saved data, not physical safety.
- **[N4] Focus when the page is hidden with a dialog open (low, from code reading, not run).**
  - The task pauses and the reminder renders behind the still-open dialog. When the dialog closes, focus is restored to the opener or «Продовжити» (`GameFrame.tsx:99-111`), not to «Зрозуміло», which AC-17 names.
  - The reminder is still shown and every exit works, so this is not a safety failure. Suggestion: the UX reviewer or a later test should confirm it.
- **[N5] Future local data clearing.** When export and clearing are built (out of scope here), clearing must also remove the `localStorage` journal, not only IndexedDB (constitution III).

## What I could not check
- Live behaviour, screenshots and test runs. I rely on `verification.md`: 904 e2e and 322 unit tests passed, plus the live Chrome walkthrough.
- A real phone: safe areas, rotation, minimise and system Back, and screen readers. These remain on the owner's MANUAL list; AC-12 is MANUAL.
- `.source-docs/` directly. I used the digest in `docs/knowledge/` and the constitution's references.

## Questions for the user or clinician
None. The earlier Q1 is decided.

```json factory-verdict
{ "role": "reviewer:clinical-safety-reviewer", "candidate_sha": "0f7cfdbd2acba341845337cd480ec576294e623f", "verdict": "PASS_WITH_NOTES",
  "fingerprint": "", "summary": "No safety blockers: reminder, one-action pause and stop, pressure-free wording, non-decreasing repair progress and local-only data hold after the frame and journal changes; notes: record the reload-reminder decision, rare queued-write loss, silent boot-replay failure, reminder focus after hide with a dialog open" }
```

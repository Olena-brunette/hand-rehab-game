Verdict: PASS_WITH_NOTES

Independent clinical safety review of 000-project-setup. The branch ref reads `cb6c2b0de4f45f2d2e8fb92349d460da01d0cad2`. I had no shell, so I did not hash the spec or check the working tree against the commit. Findings come from reading code; runtime results are the Verifier's or the Judge's. File paths are under `D:\pet\hand-rehab-game\`.

## Blockers (FAIL)
None.

## Checked and OK
- **Pause and stop** (constitution I; AC-7, AC-16):
  - «Назад» is always in the header, and «Пауза» is there while a task is active (`src/view/frame/GameFrame.tsx:266-281`).
  - The large-text layouts keep the header out of the scrolling area or sticky (`src/view/frame/GameFrame.module.css:426-499, 570-574`). The Verifier's matrix G passed at 390×664 and 750×342, 200% text, 0–2 notices.
  - Leaving gives `interrupted`: progress kept, no history entry (`src/domain/lifecycle.ts:219-220`).
- **Reminder** (D-06, AC-5): calm, number-free, says stop and rest (`src/i18n/uk.ts:67-70`). It opens on start and on every pause (`src/domain/app-state.ts:117-122`), is not an overlay, and blocks input while open (`app-state.ts:215`).
- **No pressure** (constitution I): I read every string in `uk.ts` and found no urgency, blame, streak or norm. There are no game timers.
- **Levels and reset** (AC-6, AC-8): +1 only from a completed task on the player's action. Reset affects one game. Repair progress comes from history, so reset cannot lower it (`src/domain/progress.ts:15-21`). The ease rule rejects harder results (`src/domain/ease.ts:63-72`).
- **Saved data** (AC-9, AC-10): a failed boot read leaves the saved database and journal untouched (`src/app/boot-session.ts:58-66`). Entries judged unusable are marked and not replayed (`src/platform/storage/journal-recovery.ts:66-89`). I found no path that credits a task that was not completed.
- **Input loss** (constitution I): lost tracking or a hidden page pauses the task; nothing resumes by itself.
- **Privacy** (constitution III): my search of `src` found no network calls or camera use; the production CSP is own-origin.
- **Test mode** (AC-14): needs a dev build plus `?input=sim` (`src/test-mode/mode.ts:14-17`) and uses a separate database. The Verifier reports its code absent from production, apart from an unused marker text.
- **Not applicable here:** calibration, camera consent and compensatory movements (spec "Edge cases", "Out of scope"; constitution "Deviations").

## Notes (none block acceptance)
- **[N1] Input is still accepted behind an open confirmation dialog (new; fix before S3).**
  - `INPUT` is refused when the reminder is open, but not when a dialog is open (`app-state.ts:214-222`), and opening a dialog does not pause the task. `contracts/input-source.md:39` does not list dialogs either.
  - Today a player cannot reach the field behind the modal, so there is no current harm. With a camera, hand movement while reading the dialog could be credited, against constitution I (nothing credited "by guess").
  - Suggestion: ignore input, or pause, while a dialog is open.
- **[N2] After a failed boot read, the station can look as if progress is gone (new wording note).**
  - The session starts from defaults, so it shows level 1 and «Станцію ще не відремонтовано». The notice says only that new progress will not be saved (`uk.ts:85-86`), not that earlier data is untouched.
  - The data is safe and the shown level is lower, never harder. AC-10's required behaviour is met.
  - Suggestion: for this case, say that earlier progress could not be opened and was not changed.
- **[N3] Two notices can be untrue when the quarantine copy fails (retry part already recorded, `specs/progress.md:179`).**
  - `write-failed` promises a retry, but the key stays suspended for the session. `read-failed` is also sent and says the data was "set aside separately", although no copy was made (`src/platform/storage/repository.ts:305-316`).
  - The original is not deleted. This touches AC-10 clarity, not physical safety.
- **[N4] At 200% text in portrait, the reminder text can be scrolled above «Зрозуміло» on arrival (recorded and deferred, `progress.md:163`).**
  - The player can close it without seeing the pain and fatigue sentence. It is reachable by scrolling, so AC-5 and AC-12 hold.
  - I would fix this first among the deferred items, before the first game with real hand movement.
- **[N5] The "no reminder after a reload-restored pause" decision is only in `progress.md:110`.** D-06 still says "on the pause screen" (`docs/knowledge/decisions.md:21`). `rehab-safety.md` asks for deviations in a spec, ADR or the constitution. Documentation only; raised in the previous review.
- **[N6] History order after a reload (new, minor, not run).** `src/view/screens/HistoryScreen.tsx:17` reverses the list to show newest first, but restored entries come back in random-id order and I found no sort by `completedAt`. Entries and repair progress stay correct; only the order is wrong. No player-mode game writes history yet. Fix in 001.
- **[N7] Known storage limits (recorded).** Two tabs share one journal (O-11). Queued writes are not journaled (O-10). A back/forward-cache page could save older progress (`progress.md:179`). By inference, a just-confirmed reset could be lost the same way and the higher level return; the task would still not start by itself.

## Not checked
- Live behaviour, screenshots and test runs: I relied on `verification.md` (1021 e2e, 354 unit).
- Real phone, safe areas, iOS text size, screen readers: on the owner's MANUAL list; AC-12 is MANUAL.
- `.source-docs/` directly: I used the digest and the constitution's references.

## Questions for the user or clinician
None.

```json factory-verdict
{ "role": "reviewer:clinical-safety-reviewer", "candidate_sha": "cb6c2b0de4f45f2d2e8fb92349d460da01d0cad2", "spec_sha256": "0e9ef93c504ff9982e3c838dfba01ddd2ec82f8ebbdf14a22ae71d4e3bdf7c15", "verdict": "PASS_WITH_NOTES",
  "fingerprint": "", "summary": "No safety blockers: one-action pause and stop, calm reminder, no pressure, safe levels and reset, local-only data. Notes: input accepted behind an open dialog (fix before camera games), failed-read wording, reminder text scrolled at 200%, history order after reload" }
```

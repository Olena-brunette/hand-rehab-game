---
feature: 000-project-setup
verified_at: 2026-12-30 03:55
candidate_sha: cb6c2b0de4f45f2d2e8fb92349d460da01d0cad2
spec_sha256: 0e9ef93c504ff9982e3c838dfba01ddd2ec82f8ebbdf14a22ae71d4e3bdf7c15
verdict: ACCEPT
---

# Verification: Project skeleton — station shell, common game frame, local saving, test mode, quality checks

Verifier: `qa-evaluator`, fresh context. HEAD is the candidate; the only uncommitted tracked change is `specs/features.json`. `sha256sum spec.md`
matches the brief. Every task in tasks.md is ticked. Results of older candidates were not reused; the old attack scripts were run again.

**Result: 16 PASS, AC-12 MANUAL (real device part), 0 FAIL.** D-4 (controls lost at 200% text on iPhone Safari's visible area) is fixed. No
blocking defect found. Six minor observations are listed below.

Browser: Claude in Chrome, available. Own tab, nothing downloaded, no GIF. Steps L1–L20: `evidence/qa/live-chrome-a7.md`.

## Checks
Mine ran in a new `git archive cb6c2b0` export; logs `evidence/qa/a7-*.log`. The repo's e2e suite was not run by me (the dev server was up):
its result is the Judge's.

| Command | Result |
|---|---|
| `npm ci`, `npm run typecheck`, `npm run lint`, `npm run build` | ✅ exit 0 each |
| `npm run test` | ✅ 21 files, 354 passed |
| Judge `evidence/judge-cb6c2b0-a3.json` | ✅ PASS, clean checkout at the candidate; e2e 1021 passed, 23 skipped, 454 s (limit 900 s) |
| New negatives a7, chromium and webkit-touch | ✅ 116 passed (layout G, page zoom Z, journal H, boot faults F). S first failed in both browsers because of my script (waited for a button of another state, compared marker whitespace, counted Chrome's focusable scroller as a control); corrected: ✅ 10 passed |
| Earlier negatives a1, d2, a2 | ✅ 18, 2 and 10 passed (a2 also against my production preview) |
| Earlier negatives a3 | 14 passed, 8 failed, all explained: R3 looks for old wording; R7 corrupts a record that does not exist. Both pass when corrected (the last R7 run was only printed, no log). R4c, R4d: the second click of a double click lands outside the dialog and cancels it, nothing is lost |
| Earlier negatives a4, a5 | 31 passed, 1 failed (J15 webkit reads too early; passes with a 0.4 s wait); 13 passed, 1 failed (K3 webkit, known O-10) |

**Do the tests still prove the ACs after T-916?** Yes. `setViewport` waits until the page really has the size, layout is CSS only, and each
measurement forces layout; tests about reactions to `resize` still wait for frames. My matrix G waits two frames after every resize and agrees.
The 23 skips are three project conditions in `a11y.spec.ts` (touch or keyboard walk). A failure leaves the error, a screenshot and the DOM, no trace.

## Acceptance criteria
| AC | Verdict | Automated test (Judge e2e, my unit run, my scripts) | Live check in Chrome |
|---|---|---|---|
| AC-1 | PASS | `station.spec.ts`, `prod-build.spec.ts`, `no-hardcoded-text.test.ts`, `uk.test.ts`; T1, T2 | L1 |
| AC-2 | PASS | `station.spec.ts`, `room.spec.ts`, `progress.test.ts`; N1 | L1, L2, L10, L11 |
| AC-3 | PASS | `room.spec.ts`, `focus.spec.ts` | L2, L19 |
| AC-4 | PASS | `frame.spec.ts`, `lifecycle.test.ts` | L4, L5, L9, L20 |
| AC-5 | PASS | `reminder.spec.ts`, `frame.spec.ts`, `layout.spec.ts`; K5 | L4, L6, L8, L14 |
| AC-6 | PASS | `frame.spec.ts`, `status-region.spec.ts`; K1, K3b, N6 | L9 |
| AC-7 | PASS (device part MANUAL) | `frame.spec.ts`, `back.spec.ts`, `visibility.test.ts`; N4, N9 | L8 (hidden is emulated), L10 |
| AC-8 | PASS | `reset.spec.ts`, `back.spec.ts`; N5, K6 | L3, L7, L11 |
| AC-9 | PASS (phone part MANUAL) | `persistence.spec.ts`, `idb.test.ts`, `repository.test.ts`; K2, F1, H1–H4 | L10, L13 |
| AC-10 | PASS | `storage-failure.spec.ts`, `unusable-journal.test.ts`, `boot-session.test.ts`; F1–F3, H1–H5, J1–J15 | L12, L13, L15 |
| AC-11 | PASS | `history-settings.spec.ts`, `reduced-motion.test.ts` | L18 |
| AC-12 | MANUAL | `layout.spec.ts` ✅; matrix G ✅ at the five sizes, 100/150/200% text, 0, 1, 2 notices | L14. Safe areas and real rotation need a device |
| AC-13 | PASS (iOS text size MANUAL) | `a11y.spec.ts`, `layout.spec.ts`, `status-region.spec.ts`; G, S, Z also at 390x664 and 750x342 | L4, L14, L17 |
| AC-14 | PASS | `test-mode.spec.ts`, `prod-build.spec.ts`, `mode.test.ts`; N7, H5, J9 | L1, L16 |
| AC-15 | PASS | Judge (clean checkout) and my clean export; commands documented in CLAUDE.md | not a browser check |
| AC-16 | PASS | `frame.spec.ts`, `layout.spec.ts`; N3, R4b, K5 | L6, L14 |
| AC-17 | PASS | `focus.spec.ts`, `reset.spec.ts`, `reminder.spec.ts`, `room.spec.ts`; F4, S | L2–L7 |

Browser console: no errors live in L13–L20; the page loads of L1–L12 were not readable. My scripts assert no console errors on their flows.

## Own negative cases (`evidence/qa/negative-a7.spec.ts`, chromium and webkit-touch)
| # | Case | Actual | Result |
|---|---|---|---|
| G | 13 screen states x 0, 1, 2 notices x 100/150/200% text at the five AC-12 sizes, 390x664 and 750x342: controls on screen or reachable by scrolling, no overlap, labels inside buttons, every text line readable, 44 px targets, state kept | no problem | ✅ |
| G+ | the same at 375x553, 360x640, 667x331, 667x375, 320x568, 740x360, 932x430, 430x932 (report only) | only O-15 and O-16, at 200% | ✅ |
| Z | page zoom 200% as half the CSS viewport, the seven sizes, 0, 1, 2 notices; station, room, settings, active task | no problem | ✅ |
| S | accessibility tree, live regions and Tab order in 6 layouts with two notices; five screens | same names, order and status regions everywhere; in Chromium Tab reaches every control, uncovered, with a focus ring | ✅ |
| H1 | one bad and one good journal entry | good one restored, bad one raw in quarantine, one notice, not repeated | ✅ |
| H2 | unreadable journal (truncated, `v: 2`, empty, `null`, wrong shape), first copy fails | text stays through later saves; the next healthy boot copies it once and says so; saved level unchanged | ✅ |
| H3 | entry marked unusable that is valid now, older level (T-915); two failing boots | never replayed, level 3 stays, no nested marks, original raw kept | ✅ |
| H4 | ten kinds of garbage entries | boots, nothing applied, all kept | ✅ |
| H5 | test mode against the player's journal; `reset()`; player mode | player text untouched; sim journal cleared; player sees the notice once, no test features | ✅ |
| F1–F4 | failed boot reads, failed replay, both together, focus with notices | data and journal byte-identical, restored later; focus never moved by a notice | ✅ |

## Defects
None blocking. Observations, none fails an AC in my judgement:
- **O-15 (new, minor):** settings at 320x568, 200% text, with a notice: the heading «Налаштування» is 17–21 px wider than its area, so its
  last letter is cut. Reproduce: 320x568, root font 200%, make the boot read of `games` fail, open settings. Dismissing the notice removes
  it. AC-13 names no smallest screen; I did not fail it because one letter of a heading is lost, no control or message, and only on 320 px
  phones. The owner can decide otherwise. `a7-O15-settings-320x568-notice-200-webkit.png`
- **O-16 (new, cosmetic):** repeat dialog at 360x640 and 320x568, 200% text: «Продовжити» runs about 3–4 px over the button's border on each
  side at 360x640, still readable. `a7-O16-repeat-dialog-360x640-200-webkit.png`
- **O-10 (known, minor):** three steps and a reload inside one JS task lose the completion on WebKit (K3). Not possible by hand.
- **O-11 (known):** two tabs share one journal; a save in one clears the failed puts of the other (K4).
- **O-12 (known, cosmetic):** the focus outline can be clipped at the edges of the scrolling middle. Not re-measured.
- **O-13 (known, minor):** on touch WebKit, dismissing a notice by tap can leave focus on no element. Not re-measured.

## Requires manual human verification
On a real phone, `npm run dev -- --host` over LAN; open `http://<computer address>:5173/?input=sim`, «Перевірочне завдання (тестовий режим)»:
- [ ] Station, rooms and game frame in portrait and landscape: no horizontal scroll; nothing under the notch, corners or home indicator (AC-12).
- [ ] Open «Почати з першого рівня», rotate the phone: the dialog stays open, both buttons reachable, level and progress unchanged (AC-12).
- [ ] Safari zoom 200%, then iOS Text Size large, portrait and landscape, toolbars showing: start and pause the task; every button and the
  whole reminder can be reached (AC-13, D-4 on a device).
- [ ] Do one step, minimise the browser, return: pause screen, progress 1 of 3 (AC-7).
- [ ] Android system Back / iOS edge swipe works like «Назад» (AC-7).
- [ ] Close and reopen the tab: levels, task and history kept (AC-9).
- [ ] Optional: VoiceOver/TalkBack announces progress, completion, the interrupted text and a notice (AC-13, AC-17).

## Safety scenarios
| Scenario | Verdict | Evidence |
|---|---|---|
| Pause and stop | PASS | L6, L10, L14, K5, N3 |
| Input loss | PASS | L8: `loseTracking()` pauses, no credit, no auto-resume; N2 |
| Session limit | n/a | no session timer in this feature (constitution "Deviations") |
| Camera / input refusal | n/a | no camera in this feature |

## Reviews
- clinical-safety-reviewer, code-reviewer, ux-accessibility-reviewer: pending for this SHA.

## Unfinished tasks and issues
Unticked tasks: none. Not checked: a real device, real Safari toolbars, iOS Text Size, a real screen reader (only the accessibility tree and
live regions). Test-mode code is absent from the production build; only the unused marker text «ТЕСТОВИЙ РЕЖИМ» is in its dictionary.

## Recommendation
**Accept** for review. No task needs rework. The owner confirms the MANUAL checklist on a phone.

## Machine verdict (parsed by run.mjs — keep it last and exact)
```json factory-verdict
{
  "role": "verifier",
  "candidate_sha": "cb6c2b0de4f45f2d2e8fb92349d460da01d0cad2",
  "spec_sha256": "0e9ef93c504ff9982e3c838dfba01ddd2ec82f8ebbdf14a22ae71d4e3bdf7c15",
  "criteria": {
    "AC-1": "PASS",
    "AC-2": "PASS",
    "AC-3": "PASS",
    "AC-4": "PASS",
    "AC-5": "PASS",
    "AC-6": "PASS",
    "AC-7": "PASS",
    "AC-8": "PASS",
    "AC-9": "PASS",
    "AC-10": "PASS",
    "AC-11": "PASS",
    "AC-12": "MANUAL",
    "AC-13": "PASS",
    "AC-14": "PASS",
    "AC-15": "PASS",
    "AC-16": "PASS",
    "AC-17": "PASS"
  },
  "fingerprint": "",
  "summary": "16 PASS, AC-12 MANUAL (device). Judge PASS with 1021 e2e; 354 unit and all a7 negatives pass. D-4 fixed at 390x664 and 750x342, 200% text, 0-2 notices; unusable journal data kept and reported. Minor observations O-15, O-16"
}
```

---
feature: 000-project-setup
title: Project skeleton — station shell, common game frame, local saving, test mode, quality checks
version: 3
created: 2026-12-26
---

# Spec: Project skeleton — station shell, common game frame, local saving, test mode, quality checks

> WHAT and WHY. No technologies, libraries, files, APIs.

## Context and goal
«Космічна майстерня» is a browser game for adults practising fine motor skills after a hand injury, within a programme already
agreed with their specialist (src: .source-docs/space-workshop-harness.md#1; docs/knowledge/users.md). The final MVP has five
independent mini-games plus a station screen, settings and history (src: .source-docs/space-workshop-harness.md#1).

This feature builds the **shell every mini-game plugs into**, with no game mechanics yet: the station screen with all five rooms, the
common game-screen frame and its lifecycle (ready / active / paused / completed / interrupted), the pain/fatigue reminder, settings and
history screens, local per-game saving, layout that works on phones, tablets and desktops, a test mode for automated checks, and quality
checks that pass. Later features (001 Плата = slice S1, then the other rooms) then only add a game module
(src: .source-docs/space-workshop-harness.md#5, #6 step 1; specs/constitution.md "Constraints and stack").

Benefit: every later room gets working «Назад», pause, reset and saving for free and in the same way, so the safety guarantees
(stop any time, return to a comfortable level, nothing lost) are built once and checked once.

## Users
- **Player** (adult after a hand/finger injury; the only in-app role) (src: docs/knowledge/users.md; docs/knowledge/decisions.md D-01, D-10 Q-06).
- **Automated checker / QA** — drives the game in test mode without a camera or a hand (src: .source-docs/space-workshop-harness.md#5, #7 item 6).
- **Owner** — checks by hand on her phone and a computer (src: docs/knowledge/decisions.md D-09).

## User scenarios

### US1 — Station: see all rooms and enter any of them (P1)
The player opens the game and sees the station: the title «Космічна майстерня», station repair progress, five distinct rooms with each
room's current level, a start/continue button, and ways into history and settings. Any room can be entered from the start. A room whose
game is not built yet is labelled «Ремонтується» and opens an honest, encouraging "under repair" room screen with a working «Назад» —
never a fake game and never a dead button.
**Why P1:** it is the entry point and the navigation every other feature hangs on; without it nothing is demonstrable.
**How to verify independently:** open the app at each required viewport, use the start/continue button, enter every room, come back.

**Acceptance criteria:**
- **AC-1:** When the player opens the app, the system shall show the station screen titled «Космічна майстерня» with all interface text in Ukrainian, no untranslated or placeholder text, and every user-visible string taken from a single shared dictionary of interface texts. (src: .source-docs/space-workshop-harness.md#2; specs/constitution.md IV)
- **AC-2:** When the station screen is shown, the system shall display: the station repair progress derived only from real saved results per A-6 (on a fresh start stated in words as not yet repaired, never as "0%" or an invented number, and never decreasing after a reset or easing); the five rooms Плата, Пульт керування, Енергоконтакти, Маніпулятор and Вантажний відсік distinguishable by name and icon (not by colour alone), each with its current level (level 1 on a fresh start) and, for a room whose game is not built yet, the text label «Ремонтується»; a start/continue button («Почати ремонт» on a fresh start) that resumes the last active task if one exists or otherwise opens the first room, Плата; and entries to history and settings; every room shall be enterable and none locked. (src: .source-docs/space-workshop-harness.md#2, #4, #Appendix A; specs/constitution.md II; reviews/spec-ux-accessibility-reviewer.md; reviews/spec-clinical-safety-reviewer.md N5, Q1)
- **AC-3:** When the player enters a room whose game is not built yet, the system shall show that room's screen with its name, an encouraging, clearly worded "under repair / in development" message, keyboard focus placed on «Назад», a working «Назад» at the top and «До станції» at the bottom, both returning to the station, and shall show no game controls that do nothing. (src: .source-docs/space-workshop-harness.md#2, #7 item 2, #Appendix A; specs/constitution.md II, VI; reviews/spec-ux-accessibility-reviewer.md)

### US2 — Common game frame and its lifecycle (P1)
Every game screen has the same frame: «Назад», mode name, level, short task, field area, task progress, pause, repeat, next level,
a separate «Почати з першого рівня» and a bottom «До станції». The frame drives a common lifecycle: ready → active → paused / completed /
interrupted. In this feature the frame is exercised through a minimal, clearly labelled check task that exists only in test mode (no real
game exists yet).
**Why P1:** «Назад», pause, reset and non-punitive completion are safety requirements of every room (constitution I); building them once in
the frame is what lets game modules stay small.
**How to verify independently:** in test mode, open the check task, start it, pause, resume, repeat mid-task (confirm and cancel), complete,
go to the next level, repeat, reset with confirmation, leave with «Назад» and «До станції», hide the app and return.

**Acceptance criteria:**
- **AC-4:** When a game screen is open, the system shall show «Назад» at the top and «До станції» at the bottom, the mode name, the current level, a short task text, the field area, the current task progress, and the controls pause, «Повторити» and «Почати з першого рівня» while the task is in progress, and «Наступний рівень», «Повторити» and exit once it is completed, with «Почати з першого рівня» visually set apart from pause and «Повторити»; every shown control shall perform its action; when «Повторити» is activated mid-task, the system shall ask for confirmation before discarding in-task progress and change nothing if cancelled; when «Повторити» is activated after completion, the system shall start the same level again. (src: .source-docs/space-workshop-harness.md#2, #4, #Appendix A; specs/constitution.md I; reviews/spec-ux-accessibility-reviewer.md)
- **AC-5:** When the player starts a game, and again when the player pauses it, the system shall show a calm, number-free reminder that if pain or fatigue appears the player should stop and that the game only complements the programme agreed with their specialist; the reminder shall close with a single large button, require no other acknowledgement, never cover or disable «Назад» and never sit on top of the pause controls; when the player resumes from pause, the system shall return to the same task with its progress unchanged. (src: docs/knowledge/decisions.md D-06; specs/constitution.md I; reviews/spec-clinical-safety-reviewer.md N7, Q2; reviews/spec-ux-accessibility-reviewer.md; A-7)
- **AC-6:** When a task is completed, the system shall show warm, non-punitive feedback that is also given as text (so it is present when reduced motion is on) and record exactly one history entry; when the player then activates «Наступний рівень», including several fast repeated activations, the system shall raise that game's level by exactly one. (src: .source-docs/space-workshop-harness.md#2, #4, #7 item 5; specs/constitution.md IV, V; reviews/spec-ux-accessibility-reviewer.md)
- **AC-7:** When the player leaves an unfinished task with «Назад» or «До станції», the system shall mark it interrupted without any penalty, failure message or credit, and on return shall offer the same task at the same level with its in-task progress kept; when the app is hidden or minimised during an active task, the system shall put the task into the paused state with its in-task progress kept and show the pause screen on return, crediting nothing while hidden. (src: .source-docs/space-workshop-harness.md#2, #4, #5; specs/constitution.md I; reviews/spec-clinical-safety-reviewer.md N1; reviews/spec-ux-accessibility-reviewer.md)
- **AC-8:** When the player activates «Почати з першого рівня», the system shall ask for confirmation in a dialog that names the game and states that the level will become 1 and the history is kept, with verb-labelled confirm and cancel actions, initial focus on cancel, and Escape or a tap outside the dialog cancelling; if confirmed (once, even on repeated activation), only that game returns to level 1 with a new task variant while its history, the station repair progress and all other games stay unchanged; if cancelled, nothing changes. (src: .source-docs/space-workshop-harness.md#2, #4; docs/knowledge/technical-requirements.md "Per-game state"; reviews/spec-clinical-safety-reviewer.md N5; reviews/spec-ux-accessibility-reviewer.md)
- **AC-16:** When a task is paused, the system shall show a pause screen on which resume, «Назад» and «Почати з першого рівня» are each reachable with one action, and pause itself shall be reachable with one action from any active task. (src: .source-docs/space-workshop-harness.md#2; specs/constitution.md I; .claude/rules/rehab-safety.md "Fatigue"; reviews/spec-clinical-safety-reviewer.md N4)

### US3 — Progress survives reload; saving failures are visible and harmless (P1)
**Why P1:** "progress is saved" is a core promise to the player (src: .source-docs/space-workshop-harness.md#1); losing a level or
history silently would undo the player's sense of control.
**How to verify independently:** in test mode, change levels in two games, start a task and make partial progress, reload, check all;
simulate a write failure and unreadable data.

**Acceptance criteria:**
- **AC-9:** When the app is reloaded or reopened, the system shall restore each game's own level, active task together with its in-task progress, and history independently of the other games, and the station screen shall show the same levels and repair progress as before. (src: .source-docs/space-workshop-harness.md#4, #5, #7 item 5; reviews/spec-clinical-safety-reviewer.md N2)
- **AC-10:** When saving fails or saved data cannot be read or belongs to an unsupported data version, the system shall show a visible, plain-language Ukrainian notice with an icon and text that the player can dismiss and that is not shown again for the same problem in the same session, keep the app usable, and shall not delete or silently overwrite previously saved data. (src: .source-docs/space-workshop-harness.md#4, #5, #7 item 5; reviews/spec-ux-accessibility-reviewer.md)

### US4 — Settings and history screens (P2)
**Why P2:** both are required screens (src: .source-docs/space-workshop-harness.md#1); in this feature they carry little content
(no games yet), but navigation, the empty state and the "complements your specialist" statement must exist for later features to fill.
**How to verify independently:** open each from the station on a fresh start and return.

**Acceptance criteria:**
- **AC-11:** When the player opens history on a fresh start, the system shall show a calm empty-state message without numbers, norms or targets; when the player opens settings, the system shall show the statement that the game complements but does not replace the programme agreed with a specialist and a reduced-motion option that by default follows the device preference; both screens shall have a working «Назад» to the station. (src: .source-docs/space-workshop-harness.md#1, #2, #5; docs/knowledge/clinical-constraints.md "Not a medical device")

### US5 — Works on phone, tablet and desktop, for keyboard and touch (P1)
**Why P1:** iOS Safari on a phone is the main entry point and the player has limited hand mobility; service controls must be large,
reachable and never hidden off-screen (src: .source-docs/space-workshop-harness.md#2, #7 item 6).
**How to verify independently:** walk the station, a room screen, the check-task frame, the reminder, the reset dialog, settings and
history at each viewport, by keyboard only and by touch only, and with text enlarged.

**Acceptance criteria:**
- **AC-12:** When any screen, the reminder or a dialog of this feature is shown at 390×844, 844×390, 768×1024, 1024×768 or 1440×900, or the device is rotated or resized, the system shall keep every service control fully visible and reachable without horizontal scrolling or overlap and clear of the device's safe-area insets (notch, rounded corners, home indicator), shall let the reminder and dialogs fit or scroll within a 390 px tall viewport so all their buttons stay reachable, shall not lock orientation or require fullscreen, and shall keep the current screen, open dialog, level and task state. (src: .source-docs/space-workshop-harness.md#2, #7 item 6; specs/constitution.md IV, VII; reviews/spec-ux-accessibility-reviewer.md)
- **AC-13:** When the player uses any service control, the system shall present it with a target of at least 44×44 CSS px whose target area does not overlap any adjacent target, operable by touch, mouse and keyboard alone, never requiring drag, long-press, double-tap or press-and-hold, with a clearly visible focus indicator, text and controls meeting WCAG 2.2 AA contrast, state never conveyed by colour alone, and all text and controls still readable and usable without loss of content when text is enlarged to 200% by browser zoom or the device text-size setting; when reduced motion is requested, the system shall show no non-essential animation. (src: .source-docs/space-workshop-harness.md#2; specs/constitution.md IV; reviews/spec-ux-accessibility-reviewer.md)
- **AC-17:** When the screen changes, the system shall move keyboard and screen-reader focus to the new screen's heading (except where another AC names the initial focus); when a confirmation dialog opens, the system shall move focus into it and keep it there until it closes, then return focus to the control that opened it; when the pain/fatigue reminder opens (a non-modal part of the screen, not a dialog), the system shall move focus to its close button without trapping it and shall not move focus away from it while the reminder is open, so «Назад» stays reachable in one action; and every icon-only control shall have a text name announced by assistive technology. (src: .source-docs/space-workshop-harness.md#2; specs/constitution.md IV; reviews/spec-ux-accessibility-reviewer.md)

### US6 — Test mode for automated checking (P1)
An automated checker can open the game in a dedicated test mode, drive input, trigger the check task's completion, simulate storage
failure and lost input, and read the current screen and game state — without a camera or a hand.
**Why P1:** every AC of this and later features is verified live in a browser by an independent checker; without it nothing can be
accepted with evidence (src: .source-docs/space-workshop-harness.md#5, #7 items 2, 6; specs/constitution.md V).
**How to verify independently:** open with and without the test-mode switch; compare; complete a check task in test mode, then open
without the switch and confirm the player's history and repair progress are unchanged.

**Acceptance criteria:**
- **AC-14:** When the app is opened with the test-mode switch, the system shall show a visible "test mode" marker, let an automated checker drive input, complete the check task, simulate a storage failure, and read the current screen, game lifecycle state and per-game levels, while keeping its data separate from the player's normal data so that no test-mode completion ever enters the player's history or station repair progress; the test-mode switch shall never be remembered, so a later opening without the switch is normal use; when opened without the switch, none of these capabilities, the marker or the check task shall be available. (src: .source-docs/space-workshop-harness.md#5; specs/constitution.md V; reviews/spec-clinical-safety-reviewer.md N6)

### US7 — Project quality checks (P1)
**Why P1:** Definition of Done item 1; every later feature's acceptance depends on these checks existing and being green
(src: .source-docs/space-workshop-harness.md#7 item 1).
**How to verify independently:** from a clean checkout run the documented commands and record their output.

**Acceptance criteria:**
- **AC-15:** When the documented project checks are run from a clean checkout, the system shall complete a clean install from the committed dependency lock, type check, lint, unit tests and a production build, each succeeding, with the exact commands documented for the team. (src: .source-docs/space-workshop-harness.md#7 item 1; specs/constitution.md V, VI)

## Edge cases
- **Loss of input / tracking:** no camera in this feature. If the app is hidden or minimised during an active task, the task is
  **paused** with its in-task progress kept and the pause screen is shown on return; nothing is credited while hidden (AC-7)
  (src: .source-docs/space-workshop-harness.md#2; specs/constitution.md I).
- **Calibrated range exceeded:** not applicable — no movement is measured in this feature.
- **Interruption:** «Назад» or «До станції» during a task → interrupted, same task with its progress offered again, no penalty (AC-7).
  Closing the tab or reload during a task → the active task and its in-task progress are restored (AC-9).
- Double or repeated activation of «Наступний рівень» or of reset confirmation → exactly one effect (AC-6, AC-8).
- Reset or mid-task «Повторити» cancelled (button, Escape or tap outside) → nothing changes (AC-4, AC-8).
- Storage unavailable from the first launch (e.g. private browsing restrictions) → notice once, app still usable for the session (AC-10).
- Rotation in the middle of a reset confirmation or the reminder → the dialog stays open, readable and its buttons reachable (AC-12).
- Start/continue on a fresh start with no active task → opens Плата (in this feature its "under repair" screen) (AC-2, AC-3).
- The browser's or phone's back action (button or gesture) → acts exactly as the current screen's «Назад» (AC-3, AC-7, AC-11); with a
  confirmation dialog open it cancels the dialog and changes nothing (AC-4, AC-8); on the station screen it leaves the game's page as
  usual, with everything already saved (AC-9). No other behaviour is attached to it (src: docs/adr/0009-browser-back-history-entries.md;
  reviews/plan-ux-accessibility-reviewer.md).
- The pain/fatigue reminder is a non-modal part of the screen, not a dialog: while it is open «Назад» and pause controls stay reachable in
  one action by touch, mouse and keyboard (AC-5, AC-17) (src: reviews/plan-ux-accessibility-reviewer.md;
  reviews/plan-clinical-safety-reviewer.md).

## Patient safety
- **Stop at any time:** every game screen has «Назад», «До станції» and pause reachable with one action; the pause screen offers resume,
  «Назад» and «Почати з першого рівня» each in one action; stopping or leaving is never a failure, never penalised and never shown as a loss
  (src: specs/constitution.md I; .source-docs/space-workshop-harness.md#2) → AC-4, AC-7, AC-16.
- **Pain and fatigue:** a calm, number-free reminder at game start and on pause: stop if pain or fatigue appears; the game only
  complements the specialist's programme. It closes with one large button and never covers or disables «Назад» (A-7). No session timers,
  limits or norms are introduced (src: docs/knowledge/decisions.md D-06; specs/constitution.md "Deviations") → AC-5, AC-11.
- **Return to comfort:** per-game «Почати з першого рівня» with a clear confirmation; history and station repair progress are kept, other
  games untouched; the game contract lets every later game offer skip and easing (src: .source-docs/space-workshop-harness.md#2, #4;
  specs/constitution.md I) → AC-8, FR-11.
- **No pressure:** no mandatory timers, speed penalties, streaks or losing states in the frame; completion feedback is warm and
  non-punitive; repair progress never goes down (src: .source-docs/space-workshop-harness.md#2) → AC-2, AC-4, AC-6.
- **Tracking loss:** not applicable (no camera); app hidden/minimised → paused (AC-7).
- **No invented medicine:** this feature shows no medical numbers, ranges or targets; repair progress reflects only real saved results
  and is not a repetition count (A-6) (src: specs/constitution.md II) → AC-2, AC-11.
- **Honesty:** rooms not yet built say so («Ремонтується»); nothing pretends to be a game; test-mode results never mix with the player's
  (src: specs/constitution.md II, V, VI) → AC-2, AC-3, AC-14.

## Functional requirements
- **FR-1:** The system shall present all interface text in Ukrainian from a single dictionary of interface texts. (→ AC-1)
- **FR-2:** The system shall provide a station screen with repair progress, five rooms with levels and «Ремонтується» labels, a
  start/continue button, history and settings entries. (→ AC-2)
- **FR-3:** The system shall provide an honest, encouraging "under repair" room screen for rooms without a game module. (→ AC-3)
- **FR-4:** The system shall provide one common game-screen frame and lifecycle (ready, active, paused, completed, interrupted) with a
  pause screen, that every game module uses. (→ AC-4, AC-5, AC-6, AC-7, AC-16)
- **FR-5:** The system shall provide per-game reset to level 1 with confirmation, keeping history, repair progress and other games. (→ AC-8)
- **FR-6:** The system shall keep per-game state (including the active task and its in-task progress) and history locally on the device
  with a versioned data format. (→ AC-9, AC-10)
- **FR-7:** The system shall provide history and settings screens. (→ AC-11)
- **FR-8:** The system shall be responsive and accessible per constitution IV and VII. (→ AC-12, AC-13, AC-17)
- **FR-9:** The system shall provide a clearly marked, never-remembered test mode for automated checking, absent in normal use, whose data
  never mixes with the player's. (→ AC-14)
- **FR-10:** The project shall have install, type check, lint, unit test and production build checks that pass. (→ AC-15)
- **FR-11:** The system shall define, as a requirement for later features, a single contract by which a game module supplies its
  name, task text, field, progress and completion to the frame, by which each game can offer skip and easing of the current task through
  the frame, and by which levels are produced deterministically from game, level, seed, settings and generator version
  (src: .source-docs/space-workshop-harness.md#4; specs/constitution.md I, V; reviews/spec-clinical-safety-reviewer.md N3). No real level
  generator, skip or easing behaviour is built here. (→ AC-4, AC-6 through the check task)

## Data and privacy
- Stored locally on the device only: per-game level, active task with its in-task progress, task variant identifier, per-game settings,
  completion history entries (unique id, game, level, time, outcome) and app settings (reduced motion). No names, diagnosis, photos,
  strength or any medical data (src: specs/constitution.md III; .source-docs/space-workshop-harness.md#5).
- Nothing is sent off the device: no server, accounts, analytics or external telemetry; no runtime code from unknown sources
  (src: specs/constitution.md III, VI).
- Test-mode data is kept separate from the player's normal data, and the test-mode switch is never stored (AC-14).
- The app does not claim that browser storage cannot be cleared (src: .source-docs/space-workshop-harness.md#5).

## Success criteria (measurable, technology-free)
- **SC-1:** All five rooms are reachable from the station in one action and back in one action at each of the five required viewports.
- **SC-2:** Zero service controls smaller than 44×44 CSS px, overlapping, or clipped at any required viewport.
- **SC-3:** Repeated fast activation of «Наступний рівень» yields exactly one level increment and one history entry in 100% of automated runs.
- **SC-4:** After reload, per-game levels and active-task progress match the pre-reload values in 100% of automated runs.
- **SC-5:** The project checks (AC-15) pass from a clean checkout with recorded output.

## Out of scope
- Any real mini-game mechanics (Плата, Пульт керування, Енергоконтакти, Маніпулятор, Вантажний відсік), their real level generators and
  their actual skip/easing behaviour; only the contract is required (FR-11).
- Camera, hand tracking, calibration, camera permissions (S3).
- Offline/installable app behaviour (S5).
- Export and clearing of local data (later; must be confirmed and never mixed with reset — src: .source-docs/space-workshop-harness.md#4, #5).
- Sound and a mute control (no sounds exist yet; added with the first feature that introduces sound).
- English interface (dictionary prepared, translation later).
- Final visual polish beyond the reference palette and layout; Маніпулятор screen design (comes with its room).
- Accounts, server, analytics, social features (src: .source-docs/space-workshop-harness.md#1 «Не входит в MVP»).

## Assumptions (documented defaults, per .source-docs/space-workshop-harness.md#8)
- **A-1:** The common frame is demonstrated through a minimal check task available **only in test mode** and labelled as such; in normal
  use rooms without a game show the "under repair" screen (AC-3, AC-14). Reason: the constitution forbids fake games and dead buttons in
  the real UI, but the frame must be verifiable before 001.
- **A-2:** (v2: replaced by A-6.) v1 defined repair progress as a total of completed tasks; that is withdrawn.
- **A-3:** «Наступний рівень» is offered after completion. The frame itself offers no skip or easing control in this feature (no game
  exists yet), but the game contract must let every game offer skip and easing (FR-11); each game spec defines them.
- **A-4:** Unreadable or unsupported saved data is kept aside, not deleted; the app continues with defaults and shows a notice (AC-10).
  There is only one data version so far; migration rules start with the first format change.
- **A-5:** Settings in this feature hold only the reduced-motion option and the "complements your specialist" statement; per-game settings
  come with each game.
- **A-6 (Q1):** Station repair progress reflects rooms/levels reached (for example, the highest level reached in each room), never a raw
  count of repetitions; it never decreases on reset or easing; no maximum, target or norm is shown or invented. The exact presentation is
  for the plan. (src: reviews/spec-clinical-safety-reviewer.md Q1, N5; specs/constitution.md II)
- **A-7 (Q2):** The pain/fatigue reminder is shown at each game start and on each pause, closes with one large button, never blocks
  «Назад»; no mandatory acknowledgement beyond that single tap. (src: reviews/spec-clinical-safety-reviewer.md Q2, N7;
  docs/knowledge/decisions.md D-06)

## Open questions
None blocking. Assumptions A-1…A-7 are listed for the owner to confirm or correct at the design gate.

## Acceptance for features.json
```json
[
  { "id": "AC-1", "text": "When the player opens the app, the system shall show the station screen titled «Космічна майстерня» with all interface text in Ukrainian, no untranslated or placeholder text, and every user-visible string taken from a single shared dictionary of interface texts.", "passes": false },
  { "id": "AC-2", "text": "When the station screen is shown, the system shall display: the station repair progress derived only from real saved results per A-6 (on a fresh start stated in words as not yet repaired, never as \"0%\" or an invented number, and never decreasing after a reset or easing); the five rooms Плата, Пульт керування, Енергоконтакти, Маніпулятор and Вантажний відсік distinguishable by name and icon (not by colour alone), each with its current level (level 1 on a fresh start) and, for a room whose game is not built yet, the text label «Ремонтується»; a start/continue button («Почати ремонт» on a fresh start) that resumes the last active task if one exists or otherwise opens the first room, Плата; and entries to history and settings; every room shall be enterable and none locked.", "passes": false },
  { "id": "AC-3", "text": "When the player enters a room whose game is not built yet, the system shall show that room's screen with its name, an encouraging, clearly worded \"under repair / in development\" message, keyboard focus placed on «Назад», a working «Назад» at the top and «До станції» at the bottom, both returning to the station, and shall show no game controls that do nothing.", "passes": false },
  { "id": "AC-4", "text": "When a game screen is open, the system shall show «Назад» at the top and «До станції» at the bottom, the mode name, the current level, a short task text, the field area, the current task progress, and the controls pause, «Повторити» and «Почати з першого рівня» while the task is in progress, and «Наступний рівень», «Повторити» and exit once it is completed, with «Почати з першого рівня» visually set apart from pause and «Повторити»; every shown control shall perform its action; when «Повторити» is activated mid-task, the system shall ask for confirmation before discarding in-task progress and change nothing if cancelled; when «Повторити» is activated after completion, the system shall start the same level again.", "passes": false },
  { "id": "AC-5", "text": "When the player starts a game, and again when the player pauses it, the system shall show a calm, number-free reminder that if pain or fatigue appears the player should stop and that the game only complements the programme agreed with their specialist; the reminder shall close with a single large button, require no other acknowledgement, never cover or disable «Назад» and never sit on top of the pause controls; when the player resumes from pause, the system shall return to the same task with its progress unchanged.", "passes": false },
  { "id": "AC-6", "text": "When a task is completed, the system shall show warm, non-punitive feedback that is also given as text (so it is present when reduced motion is on) and record exactly one history entry; when the player then activates «Наступний рівень», including several fast repeated activations, the system shall raise that game's level by exactly one.", "passes": false },
  { "id": "AC-7", "text": "When the player leaves an unfinished task with «Назад» or «До станції», the system shall mark it interrupted without any penalty, failure message or credit, and on return shall offer the same task at the same level with its in-task progress kept; when the app is hidden or minimised during an active task, the system shall put the task into the paused state with its in-task progress kept and show the pause screen on return, crediting nothing while hidden.", "passes": false },
  { "id": "AC-8", "text": "When the player activates «Почати з першого рівня», the system shall ask for confirmation in a dialog that names the game and states that the level will become 1 and the history is kept, with verb-labelled confirm and cancel actions, initial focus on cancel, and Escape or a tap outside the dialog cancelling; if confirmed (once, even on repeated activation), only that game returns to level 1 with a new task variant while its history, the station repair progress and all other games stay unchanged; if cancelled, nothing changes.", "passes": false },
  { "id": "AC-9", "text": "When the app is reloaded or reopened, the system shall restore each game's own level, active task together with its in-task progress, and history independently of the other games, and the station screen shall show the same levels and repair progress as before.", "passes": false },
  { "id": "AC-10", "text": "When saving fails or saved data cannot be read or belongs to an unsupported data version, the system shall show a visible, plain-language Ukrainian notice with an icon and text that the player can dismiss and that is not shown again for the same problem in the same session, keep the app usable, and shall not delete or silently overwrite previously saved data.", "passes": false },
  { "id": "AC-11", "text": "When the player opens history on a fresh start, the system shall show a calm empty-state message without numbers, norms or targets; when the player opens settings, the system shall show the statement that the game complements but does not replace the programme agreed with a specialist and a reduced-motion option that by default follows the device preference; both screens shall have a working «Назад» to the station.", "passes": false },
  { "id": "AC-12", "text": "When any screen, the reminder or a dialog of this feature is shown at 390×844, 844×390, 768×1024, 1024×768 or 1440×900, or the device is rotated or resized, the system shall keep every service control fully visible and reachable without horizontal scrolling or overlap and clear of the device's safe-area insets (notch, rounded corners, home indicator), shall let the reminder and dialogs fit or scroll within a 390 px tall viewport so all their buttons stay reachable, shall not lock orientation or require fullscreen, and shall keep the current screen, open dialog, level and task state.", "passes": false },
  { "id": "AC-13", "text": "When the player uses any service control, the system shall present it with a target of at least 44×44 CSS px whose target area does not overlap any adjacent target, operable by touch, mouse and keyboard alone, never requiring drag, long-press, double-tap or press-and-hold, with a clearly visible focus indicator, text and controls meeting WCAG 2.2 AA contrast, state never conveyed by colour alone, and all text and controls still readable and usable without loss of content when text is enlarged to 200% by browser zoom or the device text-size setting; when reduced motion is requested, the system shall show no non-essential animation.", "passes": false },
  { "id": "AC-14", "text": "When the app is opened with the test-mode switch, the system shall show a visible \"test mode\" marker, let an automated checker drive input, complete the check task, simulate a storage failure, and read the current screen, game lifecycle state and per-game levels, while keeping its data separate from the player's normal data so that no test-mode completion ever enters the player's history or station repair progress; the test-mode switch shall never be remembered, so a later opening without the switch is normal use; when opened without the switch, none of these capabilities, the marker or the check task shall be available.", "passes": false },
  { "id": "AC-15", "text": "When the documented project checks are run from a clean checkout, the system shall complete a clean install from the committed dependency lock, type check, lint, unit tests and a production build, each succeeding, with the exact commands documented for the team.", "passes": false },
  { "id": "AC-16", "text": "When a task is paused, the system shall show a pause screen on which resume, «Назад» and «Почати з першого рівня» are each reachable with one action, and pause itself shall be reachable with one action from any active task.", "passes": false },
  { "id": "AC-17", "text": "When the screen changes, the system shall move keyboard and screen-reader focus to the new screen's heading (except where another AC names the initial focus); when a confirmation dialog opens, the system shall move focus into it and keep it there until it closes, then return focus to the control that opened it; when the pain/fatigue reminder opens (a non-modal part of the screen, not a dialog), the system shall move focus to its close button without trapping it and shall not move focus away from it while the reminder is open, so «Назад» stays reachable in one action; and every icon-only control shall have a text name announced by assistive technology.", "passes": false }
]
```

## Changelog
- 2026-12-26 — v2 (pre-approval): resolved all notes of reviews/spec-clinical-safety-reviewer.md (N1–N8, Q1–Q2) and
  reviews/spec-ux-accessibility-reviewer.md. Changed AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-10, AC-12, AC-13, AC-14; added
  AC-16 (pause screen) and AC-17 (focus management, icon names); FR-11 now requires skip and easing in the game contract; A-2 replaced by
  A-6; A-3 reworded; A-6, A-7 added.
- 2026-12-26 — v3 (pre-approval): recorded the plan's "Spec interpretation". AC-17 reworded: focus is held only inside confirmation
  dialogs; the pain/fatigue reminder is a non-modal part of the screen that gets initial focus on its close button without trapping it,
  so it no longer conflicts with AC-5 («Назад» never disabled). Edge cases: added the browser's/phone's back action (= the screen's
  «Назад»; cancels an open dialog; leaves the page on the station) and the non-modal reminder line (src:
  docs/adr/0009-browser-back-history-entries.md; reviews/plan-*.md). AC IDs unchanged; AC-17 text updated in "Acceptance for features.json".

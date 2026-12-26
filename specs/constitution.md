---
status: ratified
version: 1.0.0
ratified: 2026-12-26
last_amended: null
---

# Космічна майстерня (Hand Rehab Game) Constitution

> Immutable principles. A plan or code that violates them is not accepted without an entry in "Complexity Tracking" and the owner's consent.
> Each principle: statement (MUST/SHOULD), rationale and source. Primary source: `.source-docs/space-workshop-harness.md` (SW);
> digest: `docs/knowledge/`; owner decisions: `docs/knowledge/decisions.md` (D-NN).

## I. Player safety over game mechanics
- MUST NOT prescribe or increase physical load. Game difficulty and physical load are separate variables: difficulty grows through
  number of elements, sequences, variation and coordination, never through weight, amplitude or repetitions the player did not set
  (src: SW#1, SW#3 intro, SW#3 G5, docs/knowledge/clinical-constraints.md).
- MUST NOT pressure: no mandatory timers, speed penalties, streaks, losing states or "push through pain"; an error never resets the session;
  every task can be paused, skipped, repeated, eased or ended without penalty, and stopping is never a failure (src: SW#2, SW#3 G2, G5, SW#4).
- Every game screen MUST have working «Назад» and pause controls reachable with one action, and the player can return to a comfortable
  level on their own («Почати з першого рівня» per game) (src: SW#1, SW#2, .claude/rules/rehab-safety.md).
- Hard levels MUST NOT become endless in time: a challenge has a bounded size, and easing, repeat and pause are always offered (src: SW#4).
- Changing the movement profile MUST NOT by itself assign a treatment regime; if the current task becomes incompatible, history is kept
  and a safe replacement is offered (src: SW#4).
- MUST show a calm, number-free reminder at game start and on pause: stop if pain or fatigue appears; the game only complements the
  programme agreed with the player's specialist. No session limits or norms are invented (src: D-06, SW#5).
- Camera games (G3, G4) MUST work only within the player's **voluntary self-calibrated** range; never require a full fist, maximal extension
  or touching fingers the player cannot reach; G3/G4 do not start a challenge until a calibration exists or a saved one is loaded
  (src: SW#3 G3, G4). Touch games (G1, G2) need no calibration; their precision limits (minimum target size etc.) come from settings
  (src: SW#3 G1, SW#4).
- In G4, individual-finger tasks, finger spreading and wrist movements MUST be off by default and enabled per movement in settings
  (src: SW#3 G4, D-07, D-08). In G2 and G3 the available fingers/contacts are configurable; their defaults are fixed in the feature spec.
  In every game, disabled movements, fingers and objects are never generated (src: SW#3 G2, G3, G4, G5).
- G5 MUST use only objects and parameters the player entered; with an empty list it shows the settings and never substitutes a load
  (src: SW#3 G5 AC).
- On tracking loss, low confidence, several hands or occlusion the game MUST pause and nothing is credited "by guess";
  one stable gesture = exactly one completion; a new repetition requires leaving the gesture (src: SW#3 G3, G4 AC).
- Rationale: the player has a hand injury and works under a specialist's programme; the app is a game, not a treatment.

## II. Honest grounding, no invented medicine
- MUST NOT state or use medical parameters (ranges of motion, durations, repetitions, weights, contraindications) that are not in
  `.source-docs/` or given by the owner. Missing → a question, not an implementation (src: SW#6 step 2, docs/knowledge/clinical-constraints.md).
- MUST NOT claim measurement: relative camera signals are not clinical amplitude and never strength; touch results in G2 are trust-based
  and labelled so; the app explains it does not replace a rehabilitation specialist (src: SW#3 G2, G3, G4, SW#5).
- Every fallback is explicit: «Ручний режим» or a touch variant, never pretended recognition; wrist movements are manual-only in v1 (src: SW#3 G3, D-08).

## III. Privacy: everything stays on the device
- Camera is requested only after an explicit action in G3/G4; refusal never blocks the app; the stream is released on exit, pause or minimise
  (src: SW#1, SW#3 G3 AC).
- Camera frames and landmarks MUST NOT leave the device and MUST NOT be stored; no server, no accounts, no external telemetry or analytics,
  no runtime code from unknown CDNs; hand-tracking assets self-hosted (src: SW#1 out of MVP, SW#3 G3, SW#5).
- Settings and history are local (IndexedDB) and contain no diagnosis, photos, names or strength; local export/clearing only with
  confirmation (src: SW#3 G5, SW#5).
- No personal or medical data in the repository, fixtures, prompts, logs or demos; test landmarks are synthetic (src: SW#1, SW#3 G3 AC, SW#5).

## IV. Accessibility and comfort
- Service buttons ≥ 44×44 CSS px; small targets only inside games as an adjustable difficulty with a configurable lower bound (src: SW#2, SW#3 G1).
- Touch/pointer, mouse and keyboard; meaningful focus states; WCAG 2.2 AA contrast; state never by colour or sound alone; reduced motion
  and mute respected; tap-to-select/tap-to-place as an alternative to dragging (src: SW#2, .claude/rules/accessibility.md).
- Responsive: phone portrait/landscape, tablet portrait/landscape, desktop; orientation never locked, fullscreen never required;
  rotation, resize, safe-area and minimise keep the current seed, parts and progress (src: SW#2).
- UI language Ukrainian, strings in a dictionary (EN later); engineering documentation in English (src: SW#2).

## V. Determinism, test-first and evidence
- Levels come from a pure deterministic `generate(gameId, level, seed, settings, generatorVersion) → validated Challenge`;
  no LLM or network; validated for solvability and distinctness with bounded retries and a guaranteed fallback; ≥ 1000 seeds per game
  in automated tests (src: SW#4, SW#7 item 4).
- State changes are idempotent: one completion = one history record and exactly one level increment, even on double taps or re-delivery;
  per-game reset changes only that game and keeps history (src: SW#4, SW#7 item 5).
- Test for each AC first (red), then implementation. Camera logic is tested with synthetic landmark sources behind an adapter;
  the mock source exists only in tests or a clearly marked dev mode (`?input=sim`), never silently in the real UI (src: SW#5, .claude/rules/code-and-tests.md).
- Done = evidence: real command output, browser screenshots/traces; emulation is never reported as a physical device, mocked camera never
  as a real one; unchecked items are `UNVERIFIED`/`MANUAL`, not PASS (src: SW#7, D-09).

## VI. Simplicity
- Minimal dependencies with a committed lockfile and checked licences; no backend, accounts, payments, ads, social features, AI level
  generation or external SDKs in the MVP (src: SW#1 out of MVP, SW#5).
- Build only what the spec of the current feature asks for; all five rooms are in the final MVP, delivered in slices S1–S5, Плата first (src: SW#6 step 1, SW#8).

## VII. Platforms and performance
- Main entry iOS Safari; also Android Chrome and desktop Chrome/Firefox/Safari where available. Owner checks by hand on her phone
  (web) and a computer (src: SW#2, D-09).
- Viewports verified: 390×844, 844×390, 768×1024, 1024×768, 1440×900; no overflow of service elements (src: SW#7 item 6).
- Generation never hangs: bounded time with graceful fallback (src: SW#4, SW#7 item 4). Other numeric performance targets are set only when a
  spec defines them with a reproducible benchmark (src: .source-docs/agent-factory-spec/04-roles-and-workflows.md WF-DEV step 5).
- PWA with manifest, icon and offline shell of own assets; camera only in a secure context (HTTPS/localhost) (src: SW#5).

## Deviations from `.claude/rules/rehab-safety.md` (recorded per its last rule)
- "Calibration mandatory before play" applies to camera games G3/G4 only; touch games G1/G2 use settings-based limits (src: SW#3 G1, G3, G4).
- "Session length limits and mandatory breaks configurable" is replaced by the number-free pain/fatigue reminder: no session timers or norms
  (src: D-06, SW#2).
- "Compensatory movements are not rewarded": not detectable in v1 (relative camera signal, wrist manual-only). Known limitation, not a
  requirement (src: SW#3 G3, G4, D-08).

## Constraints and stack
React + TypeScript (strict) + Vite SPA, CSS and original SVG/CSS art, IndexedDB with a versioned schema, PWA; layers: domain
(generators, validators, state) · view/components · platform (storage, camera, pointer, PWA) · game modules; common state machine
ready / active / paused / completed / interrupted (src: SW#5, D-10). Concrete versions, the test runner, e2e tool and camera library are fixed
in ADRs of `000-project-setup` and S3.

## Amendment procedure
Changes go through /sdd-constitution: semver version (MAJOR — a principle removed or redefined,
MINOR — added, PATCH — clarification), a Changelog entry, an impact check on existing specs and plans. The owner confirms every change.

## Changelog
- 1.0.0 (2026-12-26): initial ratification from SW v1.0 and owner decisions D-01…D-10.

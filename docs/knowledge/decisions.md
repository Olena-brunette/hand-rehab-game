# Owner decisions

Answers from the owner, 2026-12-26 (relayed by the orchestrator).

## D-01. Target users
Adults after a hand/finger injury (src: user, 2026-12-26). Consistent with the document's "adult who practises fine motor skills and hand movements after an injury" (src: .source-docs/space-workshop-harness.md#1).

## D-02. Input method
Both touch/pointer and webcam hand tracking (src: user, 2026-12-26). Consistent with the document: G1/G2 touch/pointer, G3/G4 camera, camera never required for the whole app (src: .source-docs/space-workshop-harness.md#1, #3).

## D-03. Movements for v1
Fist clench / open hand, finger spreading, pinch / thumb opposition, wrist movements (src: user, 2026-12-26). Mapping to the document's mini-games is in `exercises.md`; finger spreading has no explicit mechanic in the document (open-questions.md Q-07); wrist movements are conditional in G4 (src: .source-docs/space-workshop-harness.md#3 G4).

## D-04. Who sets medical parameters
Owner does not know (src: user, 2026-12-26). Resolved by the document: the app does not prescribe loads (src: .source-docs/space-workshop-harness.md#1, #5); the player configures permitted fingers, movements and objects according to their specialist-approved programme (src: .source-docs/space-workshop-harness.md#3 G2, G4, G5); camera games use voluntary self-calibration of the available movement range (src: .source-docs/space-workshop-harness.md#3 G3, G4). Resolution recorded by combining both sources (src: user, 2026-12-26; .source-docs/space-workshop-harness.md#1, #3, #5).

## D-05. Merging
Merging overrides .source-docs/space-workshop-harness.md §6 Step 2 / §8 ('the user performs the final merge herself'): after the owner's /sdd-approve <id> result, the Lead opens a PR from feat/<id> and merges it; nothing is ever committed or pushed to main directly (src: user, 2026-12-26).

## D-06. Pain / fatigue prompt (resolves Q-05)
A calm, number-free reminder at the start of a game and on the pause screen: if pain or fatigue appears, stop; the game only complements the programme agreed with your specialist. No timers, session limits or norms (src: user, 2026-12-26).

## D-07. Finger spreading (resolves Q-07)
Finger spreading (abduction/adduction) is an optional task type in G4 Маніпулятор: camera, within the player's own calibrated range, enabled in settings, with manual mode as fallback (src: user, 2026-12-26).

## D-08. Wrist movements (resolves Q-08)
All three: flexion/extension, radial/ulnar deviation, pronation/supination, enabled per movement in settings. In v1 they are confirmed in manual mode only; camera detection of wrist movements is deferred until tracking is proven reliable (src: user, 2026-12-26; .source-docs/space-workshop-harness.md#3 G4).

## D-09. Physical devices (resolves Q-13)
The owner checks the MVP by hand as a web version on her phone and on a computer. Anything not checked on a physical device is reported as "not verified on a device", never PASS (src: user, 2026-12-26; .source-docs/space-workshop-harness.md#7 item 6).

## D-10. Defaults taken from the document without asking (resolves Q-02, Q-03, Q-04, Q-06, Q-09, Q-10, Q-11, Q-12, Q-01 partially)
The document instructs: do not re-ask decided points, choose the minimal implementation that passes the criteria, record assumptions (src: .source-docs/space-workshop-harness.md#8). Assumptions recorded by the Lead, 2026-12-26:
- Q-12: the stack in §5 (React + TypeScript strict + Vite SPA, IndexedDB, PWA) is adopted as-is.
- Q-11: harness artefacts (`specs/`, `features.json`, `docs/adr/`, `docs/knowledge/`) are the SPEC/decision log/backlog; no separate SPEC.md.
- Q-06: no caregiver or therapist role in v1; the player enters all settings.
- Q-09: G1/G2 are framed as precision/coordination games, with no claims about measured movements.
- Q-10: G1 rotation by buttons is primary; the two-finger gesture is an option, off by default.
- Q-03/Q-04: Appendix A is the visual reference; the Маніпулятор screen is designed by analogy with Енергоконтакти.
- Q-02: if offline caching of the hand-tracking model proves impossible, G3/G4 work online-only with manual mode offline, stated explicitly.
- Q-01: the camera library is chosen after a local feasibility spike inside S3 (self-hosted assets, licence and version checked), recorded in an ADR.

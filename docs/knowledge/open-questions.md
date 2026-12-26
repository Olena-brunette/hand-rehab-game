# Open questions

**Status 2026-12-26:** Q-05, Q-07, Q-08, Q-13 resolved by the owner (decisions.md D-06…D-09); Q-01 (partially), Q-02, Q-03, Q-04, Q-06, Q-09, Q-10, Q-11, Q-12 resolved by documented defaults (D-10). Kept below for history.

Merge responsibility (§6 step 2 / §8) is **resolved**, not open: see decisions.md D-05 (src: user, 2026-12-26).

## Q-01. Camera library not chosen
Source: the library is chosen only after a small proof of feasibility on supported browsers, with licence and version check (src: .source-docs/space-workshop-harness.md#3 G3, #6 step 1 S3).
Question for the owner: may a feasibility spike (local, self-hosted assets, no external services) be run as part of S3 before the camera ADR, and which physical devices (iPhone/tablet) can you provide for it?

## Q-02. Offline camera models
Source: offline inference only if models are actually cached and the licence allows; otherwise an explicit limitation (src: .source-docs/space-workshop-harness.md#5).
Question: is it acceptable for v1 if G3/G4 work online-only (with manual mode offline), should the feasibility spike show offline caching is impossible?

## Q-03. ChatGPT visual concept link inaccessible
Source: official concept at a chatgpt.com link; use the textual description if unavailable (src: .source-docs/space-workshop-harness.md#1). Agents cannot open it.
Question: is Appendix A sufficient as the visual reference, or can you export the five screens as images into `.source-docs/`?

## Q-04. No Manipulator mock-up
Source: the Manipulator screen is missing from Appendix A and must be added (src: .source-docs/space-workshop-harness.md#Appendix A).
Question: should the Manipulator screen be designed by analogy with the Енергоконтакти screen, or do you have a reference?

## Q-05. No pain/fatigue signs or stop criteria
Source: only "no pressure through pain" and "the player can stop" (src: .source-docs/space-workshop-harness.md#2). No session duration, rest, fatigue signs or explicit stop prompts are defined.
Question: should the game show any pain/fatigue prompt or session-length reminder, and if so, what text and from which source (your specialist)?

## Q-06. Caregiver / specialist role in the app
Source: only the player configures settings; doctor's dashboard is out of MVP (src: .source-docs/space-workshop-harness.md#1, #3).
Question: confirm there is no caregiver or therapist role in v1 (settings are entered by the player only).

## Q-07. Finger spreading not covered by a mini-game
Source: owner lists finger spreading for v1 (src: user, 2026-12-26); the document has no explicit spreading mechanic: G4 covers open/close, G3 thumb opposition, G4 "individual fingers" only with explicit permission (src: .source-docs/space-workshop-harness.md#3 G3, G4).
Question: should finger spreading be a G4 option (camera, with manual mode), a G5 real-object action, or a new mechanic?

## Q-08. Wrist movements reliability
Source: wrist movements in G4 only with explicit setting and a sufficiently reliable sensor, otherwise manual mode (src: .source-docs/space-workshop-harness.md#3 G4); G1 must not require physical twisting of the hand (src: .source-docs/space-workshop-harness.md#3 G1). Owner lists wrist movements for v1 (src: user, 2026-12-26).
Question: which wrist movements exactly (the document does not specify), and is manual mode acceptable as the v1 answer if tracking is unreliable?

## Q-09. Which anatomical movement G1 and G2 train
Source: G1 describes interactions (drag, tap, two-finger rotate) but not the trained hand movement; G2 trains individual fingers but results are trust-based (src: .source-docs/space-workshop-harness.md#3 G1, G2).
Question: is it acceptable that G1/G2 are framed as precision/coordination games without claims about specific movements?

## Q-10. Two-finger rotation gesture vs limitations
Source: G1 rotation via buttons and/or two-finger gesture (src: .source-docs/space-workshop-harness.md#3 G1); user context: limited thumb opposition (src: .source-docs/space-workshop-harness.md#1).
Question: should the two-finger rotation gesture be off by default with buttons as the primary method?

## Q-11. Harness-format artefacts vs document's SPEC.md/backlog
Source: the document asks for SPEC.md/PRD "or the existing format", a decision log and a backlog with IDs, without duplicating structures (src: .source-docs/space-workshop-harness.md#6 step 1).
Question: confirm the harness `specs/` + `features.json` + `docs/adr/` satisfy this, with no separate SPEC.md.

## Q-12. Stack stated by the document vs harness constitution
Source: React + TypeScript strict + Vite SPA "if no existing checkout" (src: .source-docs/space-workshop-harness.md#5); the project rules say the stack is fixed in the constitution/ADRs (src: CLAUDE.md).
Question: confirm the document's stack is to be adopted as-is in the constitution.

## Q-13. Physical-device verification
Source: iOS Safari is the main entry; emulation is not physical verification; physical iPhone/tablet checks only if the user has access (src: .source-docs/space-workshop-harness.md#2, #7 item 6).
Question: which physical devices and browsers will you check by hand, and should items without them be marked UNVERIFIED?

# Clinical and safety constraints

The document contains **no** numeric medical parameters (session duration, ranges of motion, repetitions, rest). None are added here (src: .source-docs/space-workshop-harness.md#1–#5, whole document reviewed 2026-12-26).

## Not a medical device
- The game is not a medical trainer prescribing treatment; it is a game about repairing a space station, used within a programme already agreed with a specialist (src: .source-docs/space-workshop-harness.md#1).
- The app must explain that it only complements a specialist-approved programme; it does not set permitted physical loads, does not measure strength or clinical amplitude, and does not replace a rehabilitation specialist (src: .source-docs/space-workshop-harness.md#5).
- Out of MVP: medical diagnosis, personalised treatment prescriptions, a doctor's dashboard (src: .source-docs/space-workshop-harness.md#1 «Не входит в MVP»).
- Agents must make no self-initiated medical decisions (src: .source-docs/space-workshop-harness.md#6 step 2, BA/Architect).

## No prescribed loads
- The app does not assign new loads; real-object and resistance tasks stay in the MVP but follow the player's permitted programme (src: .source-docs/space-workshop-harness.md#1).
- G5: never suggest a weight/diameter not in the configuration; no automatic increase of physical load; harder = combinations/sequences, not more weight, amplitude or repetitions (src: .source-docs/space-workshop-harness.md#3 G5).
- Game difficulty and physical load are separate variables (src: .source-docs/space-workshop-harness.md#3 intro).
- Precision and amplitude limits come from settings (src: .source-docs/space-workshop-harness.md#4).
- Changing the movement profile does not itself assign a treatment regime; incompatible current task → keep history, offer a safe replacement (src: .source-docs/space-workshop-harness.md#4).
- G1 must not require physical twisting of the hand or non-permitted movements (src: .source-docs/space-workshop-harness.md#3 G1).
- G3: do not force touching fingers the player cannot reach; calibrate voluntarily available movement (src: .source-docs/space-workshop-harness.md#3 G3).
- G4: do not require a full fist or maximal extension; wrist and individual-finger movements only with explicit permission in settings (src: .source-docs/space-workshop-harness.md#3 G4).
- G2/G5: disabled fingers/combinations/objects/movements are not generated (src: .source-docs/space-workshop-harness.md#3 G2, G5).

## No pressure
- No mandatory timers, speed penalties, streaks, or pressure to "push through pain" (src: .source-docs/space-workshop-harness.md#2).
- Rhythm and repetitions are set manually (src: .source-docs/space-workshop-harness.md#2).
- Feedback after a level is non-punitive; an error does not reset the whole session; the player can stop at any time (src: .source-docs/space-workshop-harness.md#2).
- G2: no speed pressure (src: .source-docs/space-workshop-harness.md#3 G2).
- G5: any task can be skipped or ended without penalty (src: .source-docs/space-workshop-harness.md#3 G5).
- Hard levels must not become endless in time; easing, repeat, pause are always available (src: .source-docs/space-workshop-harness.md#4).
- Player can return to a comfortable level on their own (src: .source-docs/space-workshop-harness.md#1); per-game «Почати з першого рівня» (src: .source-docs/space-workshop-harness.md#2).

## Pain, fatigue and stop criteria
- The document does not define signs of fatigue or pain, nor explicit stop criteria beyond "no pressure through pain" and "the player can stop" (src: .source-docs/space-workshop-harness.md#2). Gap recorded in `open-questions.md` (Q-05).

## Tracking-loss behaviour (camera games)
- Tracking loss, finger occlusion, several hands, poor lighting/detection → pause, prompt to correct position, not counted by default (src: .source-docs/space-workshop-harness.md#3 G3).
- Low confidence / hand disappearance are not counted; one stable gesture = exactly one completion; a new repetition requires leaving the gesture (src: .source-docs/space-workshop-harness.md#3 G3 AC).
- Noise must not cause false repetitions; holding one state the whole time cannot pass (src: .source-docs/space-workshop-harness.md#3 G4 AC).
- Camera disconnection and app minimise must be handled (src: .source-docs/space-workshop-harness.md#2); stream released on exit/minimise (src: .source-docs/space-workshop-harness.md#3 G3 AC).
- Fallback is an explicit «Ручний режим» or touch variant; never pretend to recognise (src: .source-docs/space-workshop-harness.md#3 G3).

## Measurement honesty
- Pixel distances are not absolute amplitude; relative signal is not a medical measurement and does not measure strength (src: .source-docs/space-workshop-harness.md#3 G3).
- No grip-strength or medical-precision estimates from video (src: .source-docs/space-workshop-harness.md#3 G4).
- G2 touch results are trust-based, not labelled as measured movement (src: .source-docs/space-workshop-harness.md#3 G2).
- Appendix A captions: «Демонстрація взаємодії, не лікувальний режим», «Камера не вимірює силу хвату» (src: .source-docs/space-workshop-harness.md#Appendix A).

## Camera privacy and personal data
- Camera requested only after explicit user action; denial does not block the app; whole app must not require a camera (src: .source-docs/space-workshop-harness.md#1, #3 G3 AC).
- Frames stay on the device, never sent to a server, LLM or cloud (src: .source-docs/space-workshop-harness.md#3 G3, #5).
- Raw frames/landmarks are not stored (src: .source-docs/space-workshop-harness.md#5).
- No injury details, names, photos or medical data in the repository, telemetry, prompts to external services or demos (src: .source-docs/space-workshop-harness.md#1).
- Test landmark fixtures are synthetic; real movements checked only on a volunteer, without patient data (src: .source-docs/space-workshop-harness.md#3 G3 AC). No personal medical data in testing (src: .source-docs/space-workshop-harness.md#5).
- G5 history must not contain diagnosis, photos, strength (src: .source-docs/space-workshop-harness.md#3 G5).

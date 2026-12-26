# Exercise catalogue: mini-games G1–G5

Source: `.source-docs/space-workshop-harness.md` (abbreviated `S`). The document defines no medical numbers (amplitudes, repetitions, tempo, rest); these are set manually by the player per their programme (src: S#2, #3 G5, #4). See `open-questions.md` for gaps.

## Common rules for all mini-games
- Each game has its own generator, progress, settings, completion rules, safe limits and saving (src: .source-docs/space-workshop-harness.md#3 intro).
- Level count is infinite, not ten fixed screens; level 1 is simple, later levels may be genuinely hard within the available movements (src: .source-docs/space-workshop-harness.md#3 intro).
- Game difficulty and physical load are different variables (src: .source-docs/space-workshop-harness.md#3 intro).
- Difficulty bands: начальный / умеренный / сложный / экспертный; growth via number of elements, sequences, obstacles, variability, coordination; precision and amplitude limits come from settings; after the ceiling difficulty need not grow, new combinations remain practically infinite (src: .source-docs/space-workshop-harness.md#4).
- Hard levels must not become endless in time (src: .source-docs/space-workshop-harness.md#4).
- Every game allows easing, repeat, pause and changing the available parameters (src: .source-docs/space-workshop-harness.md#4).
- Changing the movement profile must not itself assign a treatment regime; if the current task becomes incompatible, keep history and offer to safely generate a replacement (src: .source-docs/space-workshop-harness.md#4).
- Rhythm and number of repetitions are set manually; no mandatory timers, speed penalties, streaks (src: .source-docs/space-workshop-harness.md#2).
- Any room is accessible from the start, none locked (src: .source-docs/space-workshop-harness.md#2).

---

## G1. «Плата» — circuit-board assembly
- **Purpose:** player assembles a working board from parts, connects contacts, routes a wire to the matching socket (src: .source-docs/space-workshop-harness.md#3 G1).
- **Input:** touch/pointer, no camera (src: .source-docs/space-workshop-harness.md#3 G1).
- **Movement trained:** drag, or tap a part → tap the socket; optional rotation via buttons and/or two-finger gesture (src: .source-docs/space-workshop-harness.md#3 G1). The document does not name an anatomical movement for G1 (see open-questions.md).
- **Starting level:** three large, distinct elements and three matching places, with hints and wide tolerance (src: .source-docs/space-workshop-harness.md#3 G1).
- **Feedback:** correct part locks in with visual reaction; wrong part returns to an accessible position; after assembly the next board is generated (src: .source-docs/space-workshop-harness.md#3 G1).
- **Progression:** more parts, similar shapes, smaller targets with a configurable lower limit, part rotation, wire routing, obstacles, connection in a set order (src: .source-docs/space-workshop-harness.md#3 G1).
- **Generation:** generate the correct solution first and validate it before shuffling (src: .source-docs/space-workshop-harness.md#3 G1).
- **Safety limits:** must not require physical twisting of the hand or non-permitted movements (src: .source-docs/space-workshop-harness.md#3 G1). Small game targets allowed only as configurable difficulty (src: .source-docs/space-workshop-harness.md#2).
- **Orientation:** especially convenient in rotated (landscape) orientation; seed, parts, step and done actions survive rotation (src: .source-docs/space-workshop-harness.md#2).
- **AC (from the doc):**
  1. Cannot complete with a wrong part.
  2. One element is not counted twice.
  3. A cancelled pointer releases the part without false progress.
  4. Position is preserved across rotation/reload.
  5. Two consecutive levels have different solvable configurations.
  (src: .source-docs/space-workshop-harness.md#3 G1 AC)
- **DoD checks:** drag, tap-to-place, errors, rotation, reload, new seed after completion (src: .source-docs/space-workshop-harness.md#7 item 3).

## G2. «Пульт керування» — finger sequences
- **Purpose:** press large keys in a given finger order (src: .source-docs/space-workshop-harness.md#3 G2).
- **Input:** touch/pointer; multitouch via independent pointerId (src: .source-docs/space-workshop-harness.md#3 G2).
- **Layout:** large keys in an ergonomic layout matching the selected hand (src: .source-docs/space-workshop-harness.md#3 G2).
- **Starting level:** one indicated key, then a short sequence (src: .source-docs/space-workshop-harness.md#3 G2).
- **Progression:** finger alternation, sequences with little and ring finger in an accessible mode, combinations, holding one key while touching another, varying layout and order (src: .source-docs/space-workshop-harness.md#3 G2).
- **Settings:** list of fingers/combinations; disabled tasks are not generated (src: .source-docs/space-workshop-harness.md#3 G2).
- **Measurement honesty:** a touchscreen cannot tell which anatomical finger pressed; UI shows the required finger; the result is trust-based and must not be labelled as a measured movement; camera may be a future verification method and must not block the MVP (src: .source-docs/space-workshop-harness.md#3 G2).
- **Safety/robustness:** track up/cancel; no virtual key left held on focus loss; no speed pressure (src: .source-docs/space-workshop-harness.md#3 G2).
- **AC (from the doc):**
  1. A wrong sequence is not counted.
  2. The managed hold/combination mode passes with correct touches.
  3. An interrupted hold resets correctly.
  4. Keyboard/mouse mode is available but explicitly distinct from training touch mode.
  (src: .source-docs/space-workshop-harness.md#3 G2 AC)
- **DoD checks:** single taps, sequences, multitouch/hold/cancel (src: .source-docs/space-workshop-harness.md#7 item 3).

## G3. «Енергоконтакти» — thumb opposition
- **Purpose:** light energy contacts by bringing the thumb towards a finger (src: .source-docs/space-workshop-harness.md#3 G3).
- **Input:** camera; enabled only by explicit press and browser permission; choose a hand (src: .source-docs/space-workshop-harness.md#3 G3).
- **Signal:** local hand recognition: finger landmarks, normalised proximity of the thumb to the corresponding finger, confidence, multi-frame signal stability check (src: .source-docs/space-workshop-harness.md#3 G3).
- **Calibration:** player first calibrates the **voluntarily available** movement via UI; must not force touching fingers the player cannot yet reach (src: .source-docs/space-workshop-harness.md#3 G3).
- **Starting level:** a contact lights from available closeness of thumb and index finger (src: .source-docs/space-workshop-harness.md#3 G3).
- **Progression:** sequence of permitted contacts, holding within a configured window, transitions and combinations; availability of each finger set separately (src: .source-docs/space-workshop-harness.md#3 G3).
- **Measurement honesty:** pixel distances are not absolute amplitude; the relative game signal is not a medical measurement and does not measure strength (src: .source-docs/space-workshop-harness.md#3 G3).
- **Tracking problems:** tracking loss, finger occlusion, multiple hands, poor lighting/detection → pause, prompt to adjust position, do not count by default (src: .source-docs/space-workshop-harness.md#3 G3).
- **Fallback:** on denial/absence of camera: manual confirmation by prompt, explicitly «Ручний режим», or an accessible touch variant; never pretend to recognise (src: .source-docs/space-workshop-harness.md#3 G3).
- **AC (from the doc):**
  1. Camera is not requested before the user action.
  2. Denial does not block the app.
  3. One stable gesture gives exactly one completion.
  4. A new repetition requires leaving the gesture.
  5. Low confidence / hand disappearance are not counted.
  6. On exit/minimise the stream is released.
  7. Test landmark fixtures are synthetic; real movements are checked only on a volunteer, without patient data.
  (src: .source-docs/space-workshop-harness.md#3 G3 AC)
- **DoD checks:** permission denial, pause, tracking loss, repeated gesture, manual mode; with a real camera prove locality and behaviour on permitted test movements, otherwise mark «камера не проверена» and do not count as passed (src: .source-docs/space-workshop-harness.md#7 item 3).

## G4. «Маніпулятор» — hand opening and grip
- **Purpose:** a virtual claw follows an approximate hand-openness indicator to pick up/release virtual crystals (src: .source-docs/space-workshop-harness.md#3 G4).
- **Input:** camera (src: .source-docs/space-workshop-harness.md#3 G4 title).
- **Calibration:** manual calibration of the available open/closed position; signal normalised within this range (src: .source-docs/space-workshop-harness.md#3 G4).
- **Safety limits:** do not require a full fist or maximal extension (src: .source-docs/space-workshop-harness.md#3 G4).
- **Progression:** simple open → close, then several intermediate positions, holding, state changes, sequences (src: .source-docs/space-workshop-harness.md#3 G4).
- **Wrist / individual fingers:** available only with explicit permission in settings and a sufficiently reliable sensor; if precise recognition is impossible use manual mode and explain the limitation (src: .source-docs/space-workshop-harness.md#3 G4).
- **Measurement honesty:** no grip-strength or medical-precision estimates from video (src: .source-docs/space-workshop-harness.md#3 G4).
- **Note:** this screen is absent from the Appendix A mock-up and must be added (src: .source-docs/space-workshop-harness.md#Appendix A).
- **AC (from the doc):**
  1. Cannot pass by holding one state the whole time.
  2. Correct transitions are counted once.
  3. Noise does not cause false repetitions.
  4. Cancel/pause and camera denial are safe.
  5. Manual mode is available.
  (src: .source-docs/space-workshop-harness.md#3 G4 AC)
- **DoD checks:** same as G3 (src: .source-docs/space-workshop-harness.md#7 item 3).

## G5. «Вантажний відсік» — tasks with real objects
- **Purpose:** player performs real permitted actions with objects; cargo opens on the station (src: .source-docs/space-workshop-harness.md#3 G5).
- **Settings:** manually entered available objects (e.g. balls, hand expander, small weights, small safe objects), their permitted parameters and movement type (src: .source-docs/space-workshop-harness.md#3 G5).
- **Actions:** take/hold/move, rotate an object, work with permitted small objects; the exact list is set by the player per their programme (src: .source-docs/space-workshop-harness.md#3 G5).
- **Progression:** start simple; harder via combinations and sequences of actions, **not** by automatically increased weight, amplitude or repetitions (src: .source-docs/space-workshop-harness.md#3 G5).
- **Safety limits:** never suggest a weight/diameter absent from the configuration; never auto-increase physical load (src: .source-docs/space-workshop-harness.md#3 G5).
- **Confirmation:** reliable manual confirmation is mandatory in MVP; camera optional for approximate counting only if actually verified, never required (src: .source-docs/space-workshop-harness.md#3 G5).
- **History:** object type, manually set characteristics, fact of completion, source (manual/camera-estimate); no diagnosis, photos, strength (src: .source-docs/space-workshop-harness.md#3 G5).
- **AC (from the doc):**
  1. Generator uses only enabled objects and movements.
  2. If the list is empty, show settings; do not substitute an unentered load.
  3. Any task can be skipped or ended without penalty.
  4. Completed / skipped / repeated are distinguished in history.
  (src: .source-docs/space-workshop-harness.md#3 G5 AC)
- **DoD checks:** list of permitted objects, completion and skip (src: .source-docs/space-workshop-harness.md#7 item 3).

## Mapping to owner-named v1 movements
Owner listed v1 movements: fist clench/open hand, finger spreading, pinch/thumb opposition, wrist movements (src: user, 2026-12-26). Document coverage:
- Fist/open hand → G4 open/close (src: .source-docs/space-workshop-harness.md#3 G4).
- Pinch/thumb opposition → G3 (src: .source-docs/space-workshop-harness.md#3 G3).
- Wrist movements → G4 only with explicit setting and reliable sensor, otherwise manual mode (src: .source-docs/space-workshop-harness.md#3 G4).
- Finger spreading → not named as a mechanic in the document (src: .source-docs/space-workshop-harness.md#3; see open-questions.md Q-07).

# Glossary

| Term | Definition | Source |
|---|---|---|
| «Космічна майстерня» / Space Workshop | UI name of the game: a browser game about repairing a space station, used to practise fine motor skills and hand movements. | (src: .source-docs/space-workshop-harness.md#header, #1, #2) |
| Station / main screen (Станція) | Home screen showing station repair progress, five rooms, each room's current level, start/continue, history and settings. | (src: .source-docs/space-workshop-harness.md#2) |
| Room / mini-game | One of five independent mini-games: Плата, Пульт керування, Енергоконтакти, Маніпулятор, Вантажний відсік. | (src: .source-docs/space-workshop-harness.md#2, #3) |
| G1 «Плата» | Circuit-board assembly mini-game (touch/pointer, no camera). | (src: .source-docs/space-workshop-harness.md#3 G1) |
| G2 «Пульт керування» | Control-panel finger-sequence mini-game (touch/pointer). | (src: .source-docs/space-workshop-harness.md#3 G2) |
| G3 «Енергоконтакти» | Energy-contacts thumb-opposition mini-game (camera). | (src: .source-docs/space-workshop-harness.md#3 G3) |
| G4 «Маніпулятор» | Robot-manipulator open/grip mini-game (camera). | (src: .source-docs/space-workshop-harness.md#3 G4) |
| G5 «Вантажний відсік» | Cargo-bay mini-game with tasks using real objects. | (src: .source-docs/space-workshop-harness.md#3 G5) |
| Challenge | Validated task produced by the generator for a given game, level, seed, settings and generator version. | (src: .source-docs/space-workshop-harness.md#4) |
| Seed | Reproducible value driving generation; stored and not changed by render, resize, reload or an unfinished action. | (src: .source-docs/space-workshop-harness.md#4) |
| generatorVersion | Stored version of the generator; same parameters and version give the same challenge. | (src: .source-docs/space-workshop-harness.md#4) |
| Difficulty bands | начальный / умеренный / сложный / экспертный (initial / moderate / hard / expert). | (src: .source-docs/space-workshop-harness.md#4) |
| Game difficulty vs physical load | Explicitly separate variables. | (src: .source-docs/space-workshop-harness.md#3 intro) |
| «Почати з першого рівня» | Per-game reset button: level back to 1, active task replaced, history and other games unchanged. | (src: .source-docs/space-workshop-harness.md#2, #4) |
| «Наступний рівень» | Next-level button; a fast double press must be tested separately. | (src: .source-docs/space-workshop-harness.md#7 item 5) |
| «Ручний режим» (manual mode) | Fallback where the player manually confirms completion; must be explicitly labelled and must not pretend to be recognition. | (src: .source-docs/space-workshop-harness.md#3 G3, G4, G5) |
| Tap-to-select / tap-to-place | Alternative to drag: select a part by tap, then tap the target socket. | (src: .source-docs/space-workshop-harness.md#2, #3 G1) |
| Self-calibration (voluntary) | In camera games the player calibrates the movement they can voluntarily do; the signal is normalised inside this range. | (src: .source-docs/space-workshop-harness.md#3 G3, G4) |
| Handedness | Which hand is tracked; logic uses it, preview mirroring is visual only. | (src: .source-docs/space-workshop-harness.md#3 G3) |
| Landmarks / landmark fixtures | Finger landmarks from local hand recognition; test fixtures are synthetic. | (src: .source-docs/space-workshop-harness.md#3 G3) |
| MockLandmarkSource | Mock landmark source allowed only in tests or a marked dev mode, never silently in the production UI. | (src: .source-docs/space-workshop-harness.md#5) |
| Game state machine | Minimal shared states: ready, active, paused, completed, interrupted. | (src: .source-docs/space-workshop-harness.md#5) |
| Source (history field) | Completion source: manual / camera-estimate. | (src: .source-docs/space-workshop-harness.md#3 G5) |
| Slices S1–S5 | Vertical delivery slices of the MVP. | (src: .source-docs/space-workshop-harness.md#6 step 1) |
| Lead / Orchestrator, BA/Architect, UI/UX, Builder, QA, Reviewer | Roles in the document's mandatory loop. | (src: .source-docs/space-workshop-harness.md#6 step 2) |

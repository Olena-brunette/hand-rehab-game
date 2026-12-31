# Spec review — ux-accessibility-reviewer — 2026-12-26
Verdict: PASS_WITH_NOTES (spec only).
- [high] AC-11/A-3: wire by taps = tap contact, then socket, the game routes through free cells; waypoints optional with "undo last segment"; route in progress survives pause and stray taps; each tap target ≥ lower bound; cap taps per wire.
- [medium] AC-9/AC-18/A-5: if parts at the lower bound don't fit 390×844, reduce part count, never size; minimum gap between game targets; level-1 targets ≥ 44 px.
- [medium] AC-10/AC-4: right slot, wrong orientation → part stays selected near the slot, «Поверни деталь»; hints show required orientation; rotate works after drag.
- [medium] AC-3/AC-4: tap hit area ≥ tolerance; wrong slot keeps the part selected with a reason («інше гніздо»); return goes to the part's tray spot.
- [medium] AC-18: keyboard focus after lock/return → next unplaced part; name keys for rotate and wire.
- [medium] AC-1: task text «Перетягни деталь або торкнись її, потім гнізда» + static picture of both methods.
- [medium] AC-15: easing wording «Нова, простіша плата»; define the floor and repeated easing.
- [low] AC-18: landscape = field and panel side by side, rotate controls next to the tray.
- [low] AC-4/AC-6: reduced motion covers return and snap animations too.
Strengths: tap-to-place without drag/long-press/hold, full keyboard path, button rotation, neutral errors, player-set lower bound, no penalties, colour-independent state, survives rotation and reload.

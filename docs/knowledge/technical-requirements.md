# Technical requirements

## Out of MVP scope
- Accounts, server, social features, competitions, leaderboards, ads, payments, doctor's dashboard, medical diagnosis, personalised treatment prescriptions, AI level generation, external analytics SDKs, App Store publishing (src: .source-docs/space-workshop-harness.md#1 «Не входит в MVP»).
- No service backend just for the game; the whole app must not require a camera (src: .source-docs/space-workshop-harness.md#1).

## Stack (as stated in the document)
- For a new project without an existing checkout: React + TypeScript strict + Vite SPA, minimal dependencies, CSS (or Tailwind if already used), SVG/CSS for original visuals, browser APIs (src: .source-docs/space-workshop-harness.md#5).
- Do not add Nest, a server database, account SDKs (src: .source-docs/space-workshop-harness.md#5).
- Default to the minimal implementation able to pass the criteria and record assumptions (src: .source-docs/space-workshop-harness.md#8).
- Stack is to be formalised in `specs/constitution.md` / ADRs, not here (src: CLAUDE.md).

## Input methods
- Touch/pointer, mouse and keyboard; meaningful focus states (src: .source-docs/space-workshop-harness.md#2).
- G1, G2: touch/pointer; G2 multitouch via independent pointerId, tracking up/cancel and focus loss (src: .source-docs/space-workshop-harness.md#3 G1, G2).
- G3, G4: webcam with local hand recognition; G5: manual confirmation, camera optional (src: .source-docs/space-workshop-harness.md#3 G3–G5).
- Owner confirms both touch/pointer and webcam hand tracking (src: user, 2026-12-26).

## Camera / hand tracking
- Local runtime with self-hosted assets preferred; no frames sent to an LLM/cloud (src: .source-docs/space-workshop-harness.md#3 G3).
- Library chosen only after a small proof of feasibility on supported browsers, checking licence and a specific version (src: .source-docs/space-workshop-harness.md#3 G3). In S3 the real technical feasibility is checked first; do not promise reliability if tracking does not work (src: .source-docs/space-workshop-harness.md#6 step 1).
- Camera only for G3/G4; secure context (HTTPS/localhost), clear permission explanation; do not promise a phone gets the camera over plain-http LAN (src: .source-docs/space-workshop-harness.md#5).
- Offline inference only if models/resources are actually cached and the licence allows; otherwise an explicit limitation and working manual mode (src: .source-docs/space-workshop-harness.md#5).
- Preview mirroring is visual only; logic uses handedness (src: .source-docs/space-workshop-harness.md#3 G3).
- Camera adapter separated from movement/decision logic; MockLandmarkSource only in tests or a marked dev mode (src: .source-docs/space-workshop-harness.md#5).

## Storage
- IndexedDB for history/active sessions (or a justified simpler store if sufficient), versioned schema, atomic write of result and new level, handling of errors/quota/corrupted data (src: .source-docs/space-workshop-harness.md#5).
- Do not store raw frames/landmarks; settings and history local; no external telemetry (src: .source-docs/space-workshop-harness.md#5).
- Do not claim browser storage cannot be cleared (src: .source-docs/space-workshop-harness.md#5).
- Local export/clear of data with confirmation, if it does not block the main MVP (src: .source-docs/space-workshop-harness.md#5). A delete-history function must be named explicitly, confirmed, and not mixed with reset (src: .source-docs/space-workshop-harness.md#4).

## Per-game state and progress
- Separate state per game: currentLevel, seed, activeChallenge, progress, settings, completed history (src: .source-docs/space-workshop-harness.md#4).
- On Challenge completion: one history record with a unique id; redelivered events do not duplicate the record/transition (src: .source-docs/space-workshop-harness.md#4).
- «Почати з першого рівня» affects only the selected game: level → 1, active task replaced, history and other games unchanged (src: .source-docs/space-workshop-harness.md#4).
- Active state saved so the same task restores even after a generator update; provide migration or safe recovery (src: .source-docs/space-workshop-harness.md#4).
- Level increment exactly once; fast double press of «Наступний рівень» tested separately; storage failure and schema migration tested (src: .source-docs/space-workshop-harness.md#7 item 5).

## Generator contract
- No LLM, external API or hand-authored hundreds of levels (src: .source-docs/space-workshop-harness.md#4).
- Pure deterministic function `generate(gameId, level, seed, settings, generatorVersion) -> validated Challenge` (src: .source-docs/space-workshop-harness.md#4).
- Seed reproducible; generator version stored; same parameters and version → same challenge (src: .source-docs/space-workshop-harness.md#4).
- Level 1 after reset uses a new seed (the previous variant can be repeated before reset) (src: .source-docs/space-workshop-harness.md#4).
- Level and seed do not change on render, viewport resize, reload or unfinished action (src: .source-docs/space-workshop-harness.md#4).
- Validation: solvability, no coinciding/impossible targets, parameter admissibility, sufficient distinguishability; bounded attempts, fallback to a guaranteed-correct template; no hangs at high levels (src: .source-docs/space-workshop-harness.md#4).
- Tests: at least 1000 seeds per game over representative levels/edge settings; check constraints, solution existence, determinism, no hang, variety (src: .source-docs/space-workshop-harness.md#4). Generation time limit and graceful fallback (src: .source-docs/space-workshop-harness.md#7 item 4).
- Contract and seed versions must be fixed (src: .source-docs/space-workshop-harness.md#6 step 1).

## Architecture split
- domain (challenge/state/progress generators and validators), view/components, platform (storage, camera, pointer, PWA), game modules (src: .source-docs/space-workshop-harness.md#5).
- Minimal shared state machine: ready, active, paused, completed, interrupted (src: .source-docs/space-workshop-harness.md#5).

## PWA
- Manifest, icon, offline shell and cache of own assets; verifiable scenario after first load; standard web launch without install possible (src: .source-docs/space-workshop-harness.md#5).

## Platforms, browsers, responsive sizes
- Phone, tablet, PC (src: .source-docs/space-workshop-harness.md#1).
- Check iOS Safari (main entry), Android Chrome, desktop Chrome/Firefox/Safari where available; mobile emulation is not physical verification (src: .source-docs/space-workshop-harness.md#2).
- Viewports: 390×844, 844×390, 768×1024, 1024×768, 1440×900 (src: .source-docs/space-workshop-harness.md#7 item 6).
- Playwright (Chromium, WebKit where possible), screenshots and evidence; do not substitute Chromium for a Safari test; physical iPhone/tablet checked separately if the user has access (src: .source-docs/space-workshop-harness.md#7 item 6).
- Handle resize, safe-area, viewport changes, camera disconnect, minimise; no orientation lock, no required fullscreen (src: .source-docs/space-workshop-harness.md#2).

## Privacy and security
- Camera frames on-device only; check dependencies and licences, commit a lockfile; no unknown CDN code at runtime; no third-party tracking (src: .source-docs/space-workshop-harness.md#5).
- Network inspection must confirm no external transfer of frames/history; no secret-bearing environment; camera closed on exit; list dependency/asset licences (src: .source-docs/space-workshop-harness.md#7 item 7).
- No personal/medical data in repo, telemetry, prompts or demos (src: .source-docs/space-workshop-harness.md#1).

## Localisation
- UI Ukrainian; engineering docs may be English; strings in a dictionary to add EN later, without an unnecessary localisation process (src: .source-docs/space-workshop-harness.md#2).

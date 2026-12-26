# Delivery: slices, Definition of Done, orchestrator instructions

## Orchestrator instructions from the document
- Implement the whole project to a working local MVP; not just a plan, mock-up or new instructions (src: .source-docs/space-workshop-harness.md#header box, #8).
- Use the user's existing harness, roles and skills; do not build a parallel harness; map roles by purpose if names differ (src: .source-docs/space-workshop-harness.md#header box, #6 step 0).
- Cycle: specification → implementation → independent testing → independent review → fixes → re-check (src: .source-docs/space-workshop-harness.md#header box).
- Do not re-ask decisions already in the document; ask only on a real blocker or for external, paid or irreversible actions; record assumptions (src: .source-docs/space-workshop-harness.md#8).
- Playable Плата first, then all other modes; publish nothing, merge nothing automatically (src: .source-docs/space-workshop-harness.md#8). On merging, see the superseding owner decision below.
- At the end: run commands, list of really working features, honest verification report (src: .source-docs/space-workshop-harness.md#header box).

### What must stop for the owner
- Public publishing (src: .source-docs/space-workshop-harness.md#header box, #8; README must not be published automatically, #7 item 8).
- Connecting external services; purchases; paid extra inference without consent (src: .source-docs/space-workshop-harness.md#header box, #6 step 0).
- Passing secrets; no secrets for automatic merge (src: .source-docs/space-workshop-harness.md#header box, #6 step 2).
- Merge into protected branches (src: .source-docs/space-workshop-harness.md#header box). **Superseded in part:** the source says "the final merge is performed by the user herself" (src: .source-docs/space-workshop-harness.md#6 step 2, #8); the owner decided that after `/sdd-approve <id> result` the Lead opens a PR from `feat/<id>` and merges it, never committing or pushing to main directly (src: user, 2026-12-26; decisions.md D-05).
- Connecting GitHub remotely, changing permission policy, installing global tools, bypassing the sandbox (src: .source-docs/space-workshop-harness.md#6 step 0).
- When a new external/paid service is needed: stop only the affected branch, explain, continue local tasks (src: .source-docs/space-workshop-harness.md#6 step 0).

### Step 0: entry and safety
- Read CLAUDE.md, project skills/rules, config and git status only in the permitted workspace; do not overwrite the working harness; no competing agents (src: .source-docs/space-workshop-harness.md#6 step 0).
- Do not read home dirs, .ssh, tokens, other repos, env secrets; never print secrets; check licences and dependencies; do not run unverified downloaded scripts (src: .source-docs/space-workshop-harness.md#6 step 0).

## Slices (step 1)
- **S1:** working Плата end-to-end, main navigation, generator, state/saving, reset, tablet/desktop, rotation, base tests (src: .source-docs/space-workshop-harness.md#6 step 1).
- **S2:** Пульт, multitouch, independent history for all modes, testing (src: .source-docs/space-workshop-harness.md#6 step 1).
- **S3:** camera adapter, permissions, synthetic fixtures, Енергоконтакти and Маніпулятор with manual fallback; feasibility check first; do not promise reliability if tracking fails (src: .source-docs/space-workshop-harness.md#6 step 1).
- **S4:** Вантажний відсік, permitted-object management, manual confirmations, polish (src: .source-docs/space-workshop-harness.md#6 step 1).
- **S5:** PWA/offline, integration, accessibility, regression, security review, final instructions (src: .source-docs/space-workshop-harness.md#6 step 1).
- All five modes are in the final MVP; S1 is not the whole MVP; parallelise independent tasks only without conflicts, agree shared interfaces first; if something is impossible, record the limitation and keep a working fallback, do not drop a mode without explanation (src: .source-docs/space-workshop-harness.md#6 step 1).
- Repository must contain an up-to-date SPEC/PRD (or existing format), decision log, small backlog with IDs and verifiable ACs, test/build commands; no duplicate structures; fix contract/seed versions; Builder gets only needed requirements; QA writes its own negative/edge checks from the spec (src: .source-docs/space-workshop-harness.md#6 step 1).

## Roles and loop (step 2)
- Orchestrator/Lead: decomposition, dependencies, assignment, recording SHAs, stopping conflicts, overall result (src: .source-docs/space-workshop-harness.md#6 step 2).
- BA/Architect: clear requirements, honest limits, edge cases, no self-initiated medical decisions (src: .source-docs/space-workshop-harness.md#6 step 2).
- UI/UX: agreed design, all screens, mobile gestures and error states, real browser screenshots (src: .source-docs/space-workshop-harness.md#6 step 2).
- Builder: implements a task, unit/integration tests, short diff description and what was checked (src: .source-docs/space-workshop-harness.md#6 step 2).
- QA (separate context): checks ACs, real UI scenarios in a browser, tests, negative cases; does not change tests to go green; developer claims are not evidence (src: .source-docs/space-workshop-harness.md#6 step 2).
- Reviewer (independent of Builder): code review against ACs, state errors, generator, privacy, camera/permissions, accessibility, security; does not approve own diff (src: .source-docs/space-workshop-harness.md#6 step 2).
- Task loop: SPEC+AC → Builder → QA → Reviewer → on failure concrete mismatch + repro to Builder → independent re-check of the same new revision; criteria are not lowered; after two fixes still failing, Lead changes approach/decomposes, records the reason, continues others (src: .source-docs/space-workshop-harness.md#6 step 2).
- Context passed via spec, git diff/SHA, evidence commands, exact errors; reports contain no keys, unnecessary logs or personal data (src: .source-docs/space-workshop-harness.md#6 step 2).
- If the harness uses PRs: separate branch / local commits per task; remote PR only in an explicitly permitted repository per established rules; without remote, a local diff (src: .source-docs/space-workshop-harness.md#6 step 2).

## Definition of Done (section 7)
1. Clean install from lockfile, typecheck/lint, unit/integration, production build pass; actual commands and results documented (src: .source-docs/space-workshop-harness.md#7 item 1).
2. Browser game opens, all five rooms independently accessible, each mode's loop really works with stated fallbacks, no static placeholder buttons; main UI actions checked (src: .source-docs/space-workshop-harness.md#7 item 2).
3. Per-game scenarios (G1 drag/tap-to-place/errors/rotation/reload/new seed; G2 taps/sequences/multitouch/hold/cancel; G3/G4 denial/pause/tracking loss/repeat gesture/manual mode, real camera proven local or marked «камера не проверена» and not passed; G5 object list, completion, skip) (src: .source-docs/space-workshop-harness.md#7 item 3).
4. Seeded parser/generator: determinism, validity, edge levels, settings, rejection of impossible tasks, no hangs; hundreds/thousands of seeds per game automatically; generation time limit and graceful fallback (src: .source-docs/space-workshop-harness.md#7 item 4).
5. Saving: same seed/board/actions after reload; level increment exactly once; reset of one game does not change others or delete history; pause/cancel, repeat, storage failure, schema migration; separate test for fast double press of «Наступний рівень» (src: .source-docs/space-workshop-harness.md#7 item 5).
6. Responsive at 390×844, 844×390, 768×1024, 1024×768, 1440×900; real browser test for touch simulation; physical iPhone/tablet separately if available; Playwright (Chromium, WebKit where possible), screenshots and evidence; Chromium does not replace Safari (src: .source-docs/space-workshop-harness.md#7 item 6).
7. Privacy/security: network inspection shows no external transfer of frames/history; no secret-bearing env; dependencies and permissions checked; camera closes on exit; no hidden tracking; list dependency/asset licences (src: .source-docs/space-workshop-harness.md#7 item 7).
8. README: what was done, setup/dev/build/test commands, local URL, opening on a phone considering secure context, PWA/offline limits, configuring permitted exercises, resetting a level, where history is stored; no personal data; not published automatically (src: .source-docs/space-workshop-harness.md#7 item 8).
9. Final Lead report: version/commit, passed ACs per mode, browsers and sizes checked, real test results, screenshots, failed/unverified items, known limitations, run commands and local path; separate browser emulation from real device and mocked camera from physical camera; no check passes without evidence (src: .source-docs/space-workshop-harness.md#7 item 9).

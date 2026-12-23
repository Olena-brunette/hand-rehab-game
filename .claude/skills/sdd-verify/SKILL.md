---
name: sdd-verify
description: Independent feature acceptance - qa-evaluator walks through all ACs end-to-end and writes verification.md, alongside final safety, code and UX reviews; based on the evidence, passes are set in features.json and the status becomes done or the feature goes back to work. Run when all of a feature's tasks are done.
argument-hint: "[NNN-slug]"
---

# /sdd-verify

Feature: $ARGUMENTS, otherwise `specs/.active`.

1. **Browser preparation.** Start the dev server in the background: `devServer.command` from `.claude/harness.json` (Bash with `run_in_background`).
   Wait until `devServer.url` responds. Check that Claude in Chrome is available: the `mcp__claude-in-chrome__*` tools
   or `enable__mcp__claude-in-chrome` exist. If not, warn the user: "Open Chrome with the Claude in Chrome extension connected
   and allow localhost in it, otherwise the live check will be UNVERIFIED". Ask whether to wait.
2. Brief `qa-evaluator` for acceptance. Inputs: spec, tasks, plan (the "Browser verification" section), project commands,
   the dev server URL with `devServer.testQuery`, browser availability.
3. Reviews. In parallel (one message): `clinical-safety-reviewer` (code and behavior) and `code-reviewer`
   (diff of the whole feature since its start). **After** qa-evaluator finishes — `ux-accessibility-reviewer` on the running build in Chrome.
   Two browser agents never run at the same time: they share one Chrome. Reports go to `specs/<id>/reviews/final-*.md`.
4. Read `verification.md` and the reviews. Re-run at least one key check yourself: trust, but verify.
   Pass the "Requires manual human verification" section to the user as a short checklist: what to do with the camera and what to see.
   An AC on that list gets `passes: true` only after the user confirms.
5. In `specs/features.json` set `passes: true` **only** for ACs whose verdict in verification.md is PASS with evidence.
6. Stop the dev server you started (by its background task id).
7. Decision:
   - all ACs PASS and no review has FAIL → `status: done`, clear `specs/.active`, offer a commit and
     show the user the result (what the game can do now, how to try it);
   - otherwise → `status: in_progress`, add a "Fixes after verify" section to tasks.md with tasks `T-9xx`
     and return to `/sdd-implement`.
8. Append an entry to `specs/progress.md`.

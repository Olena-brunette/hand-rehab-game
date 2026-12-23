---
name: browser-check
description: Procedure for checking the running game in a real Chrome through the Claude in Chrome extension (mcp__claude-in-chrome__* tools) - open your own tab on the local dev server, walk a scenario with simulated input, read the console, record a GIF as evidence and close the tab. Use for AC acceptance, UX walkthroughs and the smoke check after a phase.
argument-hint: "[scenario or AC-N] [url — defaults to devServer.url from .claude/harness.json]"
---

# Browser check (Claude in Chrome)

The extension works in the **user's real Chrome**, where they are signed in to their accounts. So act narrowly:
your own tab and the application's address only.

## 0. Preparation
1. URL: the argument or `devServer.url` from `.claude/harness.json`. Only origins in `browser.allowedOrigins` are allowed
   (localhost and 127.0.0.1 by default). Don't open other sites.
2. The dev server must be running. The **orchestrator** starts it with `devServer.command` in the background before the brief.
   If the server doesn't respond, return that as the result; don't start it yourself.
3. Load the tools in **one** ToolSearch call (if they are deferred):
   `select:mcp__claude-in-chrome__tabs_context_mcp,mcp__claude-in-chrome__tabs_create_mcp,mcp__claude-in-chrome__tabs_close_mcp,mcp__claude-in-chrome__navigate,mcp__claude-in-chrome__computer,mcp__claude-in-chrome__read_page,mcp__claude-in-chrome__read_console_messages,mcp__claude-in-chrome__javascript_tool,mcp__claude-in-chrome__gif_creator`
   If only `enable__mcp__claude-in-chrome` exists, call it first.
   If the tools are missing entirely or the extension doesn't respond, **don't retry**: return the verdict `UNVERIFIED (browser unavailable)`.

## 1. Tab
1. `tabs_context_mcp` — see which tabs are available. Don't touch the user's tabs.
2. `tabs_create_mcp` — a new tab, then `navigate` to the application URL with the test parameters (see section 2).
3. Never reuse tab ids from earlier sessions. If a tab "doesn't exist", call `tabs_context_mcp` again.
4. If the extension asks for site permission (localhost), tell the orchestrator that the user must grant it, and wait.
   Don't work around a refusal.

## 2. Input: simulation instead of a hand
An agent can't show a patient's hand to the camera. The game must have a test mode (an architecture requirement, see
`.claude/rules/code-and-tests.md`):
- URL parameter `?input=sim` (or as specified in `plan.md` → "Browser verification") replaces the input source with a simulator;
- the `window.__rehabTest` object lets `javascript_tool` feed a gesture or pose (for example "clench to 60%"),
  lose tracking, and read the game state (score, repetitions, pause, current screen).

Work like this: a step via `javascript_tool` or clicks via `computer` → check via `read_page` (DOM, accessibility tree)
and a screenshot → compare with the expected result from the AC. Only a human checks the real camera. If an AC needs
a real camera, mark it `UNVERIFIED — manual check needed` and describe the steps for the user.

## 3. Evidence
- For each AC: what you did, what was expected, what you saw (a quote from `read_page` or the `__rehabTest` state).
- Record multi-step scenarios with `gif_creator` using a meaningful name: `<feature>-AC-3-pause.gif`. Capture a few frames
  before and after each action. Say in the report where the file was saved.
- Console: `read_console_messages` with a `pattern` (for example `error|warn|\[rehab\]`). Console errors are a finding
  even if the AC passed.

## 4. Forbidden and dangerous
- Don't trigger `alert`, `confirm` or `prompt`: a modal dialog blocks the extension. If one appears, dismiss it via
  `javascript_tool`; if the browser hangs, report that the user must close the dialog by hand.
- Don't open other sites, sign in to accounts or enter personal data. Test profiles only.
- Don't grant access to the real camera during an automated check.
- Don't run two browser agents at once: browser checks run strictly one at a time.

## 5. Finishing
Close the tabs you created (`tabs_close_mcp`). If a tool returns an error 2–3 times in a row, a page doesn't load
or elements don't respond, stop. Return what you managed to check and what exactly failed. Don't repeat the same action in a loop.

## Report format
```
Browser: Claude in Chrome | unavailable
URL: …
| AC / scenario | Steps | Expected | Observed | Verdict | Evidence |
Console: <errors or "clean">
Needs manual human verification: …
```

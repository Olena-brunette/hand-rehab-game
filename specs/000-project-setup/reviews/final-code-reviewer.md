Verdict: REQUEST_CHANGES

HEAD = 6a2c3cccf2a60dc917d013e4161a3b40fcf379da, which matches the candidate SHA. I reviewed `git diff 44c9446..6a2c3cc`, concentrating on storage (repository and journal), the boot wiring and the test-mode gating.

Issues:
- [major] D:\pet\hand-rehab-game\src\platform\storage\repository.ts:175-191 (with :242 and :330-341). The journal only drops a superseded put after the newer write has committed. At boot that stale put is replayed over the committed newer record. This is a normal player path (O-7).
  - **Trace:** a save fails, so `retry = [games:X v1]` and the journal holds `[X v1]`. Storage recovers. The player completes the next task, so `completeTask(H2, X v2)` is enqueued. In `apply`, `replay = notReplacedBy(retry, allowed) = []`, so `await store.write([H2, X v2])` runs while the journal still says `[X v1]`. `keep([])` only runs in the continuation after the commit.
  - **How it breaks:** the player reloads or closes the tab right after completing (the very case T-905 exists for). If the IndexedDB transaction commits but the page is gone before the continuation runs, the journal keeps `X v1`. The next boot's `replayJournal` writes `X v1` over the stored `X v2` with no freshness check. Then `restore` merges it at :330-333. Result: history contains completion H2, but the game record goes back to the older level or task. Saved data is silently overwritten (AC-10), and history and game no longer agree (AC-6).
  - **Same bug, mixed case:** with `retry = [H1, X v1]` and a new `putGame X v2`, the combined write `[H1, X v2]` is in flight while the journal still holds `X v1`.
  - **Against the design:** data-model.md "Write journal" says the journal is updated whenever kept puts are "dropped because a newer put of the same key superseded them". The code only does that after the commit. The test at repository.test.ts:945 ("superseded by a newer committed put … leaves the journal") checks only the state after the commit, so the in-flight window is never tested.
  - **Assumption:** that browsers can commit an IndexedDB transaction whose completion callback never runs because of navigation. The code path itself is confirmed by reading.
  - **Fix:** mirror the journal synchronously before each `store.write` in `apply` and `replay`. Write-ahead the full set being written (`[...replay, ...allowed]`) together with any kept puts not in it. Clear or shrink the journal only after the commit, and on failure keep it as now. That way the journal never holds an older value for a key than a write that may have committed. Add a unit test that holds the store write pending (deferred promise), checks the journal no longer contains `X v1` (or contains `X v2`), and then simulates a "boot" from that journal.
- [minor] D:\pet\hand-rehab-game\src\platform\storage\repository.ts:255-258. If the boot replay of the journal fails, there is no `write-failed` notice; `onError` is not called (O-8).
  - **Where it breaks:** in this session the player sees no notice until the next write fails. If they only look at history and leave, they never learn saves are failing.
  - **Data loss:** none; the puts stay journaled and counted in `pendingWrites`.
  - **Fix:** call `options.onError` (or `notify('write-failed')`) from that catch.
- [minor] O-7, two tabs. A tab that keeps a failed put can replay it later over another tab's newer commit. This is the same last-writer-wins behaviour as T-902's in-memory retry without the journal, so the journal does not add it, and nothing in the spec covers multiple tabs. Not blocking. If you want to remove it, add a version or timestamp freshness check on replay.
- [minor] O-9, test mode only. `openCheckTask` accepts unknown game ids. It is unreachable in production because the test API is DEV-only. Not blocking. Validate the id against `GAME_IDS` and the registered modules.
- [minor] D:\pet\hand-rehab-game\src\platform\storage\journal.ts:47-53. If `setItem` fails and `removeItem` then throws, a stale journal can survive. This is only theoretical: `removeItem` practically never throws. Not blocking.

Other checks:
- **Test-mode gating:** `main.tsx` only imports test mode inside an `import.meta.env.DEV && mode === 'sim'` branch.
- **CSP:** the production CSP meta is injected on build only, at D:\pet\hand-rehab-game\vite.config.ts.
- **External URLs:** I found none in `index.html` or the non-test `src` files.
- **Not checked:** I did not build, so I did not grep `dist/` for `__rehabTest`; that part rests on the Verifier's report. Assumption.
- **Rest of the storage code:** retry and replay ordering, suspended keys, the quarantine order and the test-mode `reset()` journal clear all match the data model as I read them.

Checks: `npm run check` → exit 0 (typecheck OK, eslint and prettier OK, Vitest 19 files and 314 tests passed). I ran no Playwright, as the brief said.

```json factory-verdict
{ "role": "reviewer:code-reviewer", "candidate_sha": "6a2c3cccf2a60dc917d013e4161a3b40fcf379da", "verdict": "FAIL",
  "fingerprint": "journal-superseded-put-not-cleared-before-inflight-write-stale-boot-overwrite", "summary": "The write journal keeps a superseded put until the newer write commits; a reload in that window makes the boot replay silently overwrite the newer saved game record (AC-10/AC-6). Also minor: no notice on a failed boot replay, and openCheckTask accepts unknown ids." }
```

Verdict: REQUEST_CHANGES (FAIL)

I reviewed candidate 0f7cfdbd2acba341845337cd480ec576294e623f. HEAD is c1e38f4, and `git diff 0f7cfdb HEAD` shows no change in `src`, `e2e` or `package.json`. The sha256 of spec.md matches the brief.

**The previous blocking finding is fixed.** The superseded put left in the journal during an in-flight write no longer occurs. `mirror([...replay, ...allowed])` runs synchronously before every write in `apply` (repository.ts:192), and `keep()` shrinks the journal only after the write settles. The new T-906 tests hold the write pending, inspect the journal, and boot from it, so they would catch a regression.

**The candidate still fails.** I found a different AC-10 data-loss path at boot that neither earlier report mentions, and O-8 is a literal AC-10 breach.

## Issues

### 1. [major, blocking] A failed read at boot lets the app overwrite the saved data it could not read
Location: D:\pet\hand-rehab-game\src\main.tsx:95-99, with D:\pet\hand-rehab-game\src\platform\storage\repository.ts:305-315 and :186-212.

**What is wrong**
- `restore()` starts with `load()`, a `Promise.all` of three `getAll` calls. If any one rejects, `restore` throws before it suspends a key, quarantines anything or reads the journal.
- `hydrate` catches this, shows `read-failed` and starts with empty state. It keeps the same repository, still attached to the real IndexedDB and the real journal.
- Every later write is then a normal write of default-based records.
- The notice says «Їх відкладено окремо, нічого не видалено» (set aside, nothing deleted). On this path nothing is set aside.

**Requirements broken**
- AC-10: when saved data cannot be read, the system "shall not delete or silently overwrite previously saved data".
- AC-9 (levels and history restored).
- The data-model.md principle "the original is never overwritten first".

**Scenario A: connection lost once at boot**
1. Плата is stored at level 5. The database opens, but the connection closes before the first read. `idb.ts:35` does this itself on `versionchange`, and a browser can also drop the connection.
2. `getAll` throws `InvalidStateError`, so the state is empty and the room shows level 1.
3. The player opens the task. `putGame(level 1)` fails on the dead connection and goes into the journal.
4. The next, healthy boot replays the journal and writes level 1 over the stored level 5.

Result of my reproduction: `{"threw":"InvalidStateError","storedAfterPage1":5,"storedAfterPage2":1,"restoredLevel":1}`. One temporary failure becomes permanent loss, and the write journal is what carries it into the next session.

**Scenario B: one store unreadable, writes still work**
1. `games` holds level 5, and the journal holds a completion the previous page could not save. `getAll('games')` rejects.
2. The player opens the task.

Result: stored level is 1, `suspendedKeys` is `[]`, history is `[]` and the journal is `[]`. The level is overwritten. The journaled completion is also lost, because the first `mirror()` replaces a journal nobody has read.

**How I reproduced it**
- I ran the real `createRepository`, `openRecordStore`, `appReducer`, `derivePersistOps` and check module on fake-indexeddb.
- The body of `hydrate`'s catch was copied into the script, because `main.tsx` cannot be imported there.
- Scenario A uses a really closed connection. Scenario B injects the rejection.
- I did not reproduce it in a browser. How often real browsers fail this way is an assumption.

**Reach today**
- In test mode, all game data is affected.
- In player mode, 000 registers no game modules, so only the `app` record can be overwritten (reduced-motion choice and last active game).
- From 001 on, the same shell code would overwrite real levels.

**Test gap:** no existing test makes `getAll` or `load()` reject.

**Fix**
- When `load()` fails, write nothing to that database or its journal for the rest of the session. For example, build the session's repository on `createMemoryStore()` without a journal, as the `VersionError` path already does.
- Show a notice that is true for this case. `storage-unavailable` already says progress will not be saved.
- Add tests for both scenarios: stored records and journal are unchanged after further play, and a following healthy boot restores level 5 and the journaled completion.

### 2. [major, blocking under a literal reading of AC-10] O-8: a failed boot replay shows no notice
Location: D:\pet\hand-rehab-game\src\platform\storage\repository.ts:269-271, and also :222-224.

**What is wrong**
- The catch in `replayJournal` only logs. AC-10 says "when saving fails … the system shall show a visible … notice". The data-model.md "Notices" table lists `write-failed` for any transaction that aborts, including `QuotaExceededError`.
- The comment at :214 says the failure was "already reported when they first failed". That is untrue in a new session. Since T-906 it can be untrue altogether, because the journal may come from a page that closed mid-write and never saw a failure.

**Scenario (reachable in player mode)**
1. Storage is full. The player turns on «Зменшити анімацію» and the save fails.
2. They reload. The setting looks saved, the replay fails, and no notice appears.
3. If they change nothing else, every later session is silent too.

Result of my reproduction: `notices: []`, `onError` calls 0, `pendingWrites: 1`, nothing stored. The Verifier's J15 shows the same in a browser.

**Severity**
- No data is lost; the puts stay in the journal.
- On its own I would rate this low in harm. It is still a real AC-10 non-conformance, it sits in the same function area as issue 1, and it is a very small fix.

**Fix:** pass `notify` into `replayJournal` and send `write-failed` from its catch. The notice port already queues notices until the provider connects. Do not await it: `restore` finishes before the provider mounts, so awaiting would deadlock the boot. Add a unit test.

### 3. [minor] O-11: two tabs share one journal
Location: repository.ts:166-176.
- **Confirmed:** tab A's journal had 2 failed puts; after one ordinary save in tab B it had 0. T-906 widened this, because before it a tab with nothing kept never touched the journal.
- **Loss requires** A's writes failing while B's succeed, and A then closing before a successful retry. The spec does not cover several tabs, so this breaks no AC.
- **Fix later:** one journal key per tab or session with all keys merged at boot, or a single-writer lock.

### 4. [minor] O-10: queued writes are not in the journal
Location: repository.ts:380-385.
- **Confirmed:** while a `putGame` write is running, a `completeTask` queued behind it is not in the journal.
- **Loss requires** the page to die while an earlier write is still in flight. The Verifier's K3b shows an ordinary last step followed by a reload is safe. This matches data-model.md, which promises write-ahead per write, not per queue. It is not an AC failure in realistic use.
- **Fix later:** journal the kept puts plus all queued puts, newest per key, at `enqueue`. Take care that a multi-op queue never leaves an older value for a key.

### 5. [minor, assumption] The status message may cover scrolled content in the wide layout
Location: D:\pet\hand-rehab-game\src\view\frame\GameFrame.module.css:132-141 and :304-310.
- `.message` is a float overflowing a sticky title row with `z-index: 1`. When the field column scrolls, the completed or interrupted text should stay pinned and cover the content beneath it.
- I derived this from the CSS and did not check it in a browser. It is for the UX reviewer to judge.

Already deferred and not grounds for this verdict: O-9 (`openCheckTask` accepts unknown ids, test mode only).

## What I checked
- **T-906:** `apply`, `replay`, `replayJournal`, the combined-write failure branch, never-storable values, suspended keys and the test-mode generation guard. I found no other defect in them.
- **T-907:** the status region sits at a stable position in one `<main>` through every lifecycle state. The dialog is no longer remounted when a task pauses. Focus restore still targets «Продовжити» on the pause screen. `status-region.spec.ts` pins the DOM node, so it does test for remounting.
- **T-908:** the strings match the owner's decision and come from the dictionary.
- **Lifecycle and cleanup:** idempotency of completion, next level and reset; removal of the input, visibility and popstate listeners. No defects found.
- **Privacy:** no network calls or external URLs in `src`, `index.html` or `vite.config.ts`. The production CSP is injected at build. Test mode loads only behind `import.meta.env.DEV`.

## What I did not check
- I ran no Playwright and no browser, as the brief said.
- I did not build. The existing `dist/` has no `__rehabTest`, but it is older than the candidate commit, so that point rests on the Judge and Verifier.
- For code unchanged since 6a2c3cc I concentrated on storage, boot, state and the frame. I did not re-read every e2e spec or the station and history screens line by line.

Checks:
- `npm run check` → typecheck, ESLint and Prettier OK; Vitest 19 files, 322 tests passed.
- Throwaway reproduction: `npx vitest run --config C:/Users/olena/AppData/Local/Temp/claude/s/609551724275/scratchpad/vitest.config.mjs` → 5 scripts ran. They print observed values and assert nothing, so "passed" there is not a verdict. Script: C:\Users\olena\AppData\Local\Temp\claude\s\609551724275\scratchpad\review.test.ts; output: C:\Users\olena\AppData\Local\Temp\claude\s\609551724275\scratchpad\out.txt.
- `specs/000-project-setup/evidence/judge-0f7cfdb-a3.json` → I read only its tail: e2e 904 passed, 23 skipped.

```json factory-verdict
{ "role": "reviewer:code-reviewer", "candidate_sha": "0f7cfdbd2acba341845337cd480ec576294e623f", "verdict": "FAIL",
  "fingerprint": "boot-read-failure-keeps-writable-store-and-journal-overwrites-unread-saved-data", "summary": "The T-906 stale-journal defect is fixed, but when the boot read fails the app keeps writing default-based records to the same database and journal, so an unread level 5 becomes level 1 and a journaled completion can be lost (AC-10, AC-9; reproduced). Also AC-10: a failed boot replay of the journal shows no write-failed notice (O-8). O-10 and O-11 are minor." }
```

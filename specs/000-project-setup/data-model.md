---
feature: 000-project-setup
spec_version: 3
version: 2
created: 2026-12-26
---

# Data model: 000-project-setup (persistence schema v1)

Scope: what the skeleton stores and keeps in memory. No patient profile, calibration or repetition entities exist in this feature
(no camera, no movements; calibration arrives in S3). Nothing here is medical data: no names, diagnosis, photos, strength, ranges
(src: spec "Data and privacy"; specs/constitution.md III). Storage decision: docs/adr/0005-local-storage-indexeddb.md.

## Identifiers
| Type | Values / format | Rule |
|---|---|---|
| `GameId` | `'plata' \| 'pult' \| 'energokontakty' \| 'manipuliator' \| 'vantazhnyi'` | Fixed order = station order (Плата first, AC-2). |
| `ModuleId` | `GameId \| 'check'` | `'check'` = test-only check module (A-1), registered only in test mode. |
| `TaskId` | 22-char base64url from 16 random bytes (`crypto.getRandomValues`) | Unique per generated task instance; also the history entry id. |
| `Seed` | integer `0 … 2^32-1` | From `crypto.getRandomValues` in platform; passed into pure `generate`. |
| `LifecycleState` | `'ready' \| 'active' \| 'paused' \| 'completed' \| 'interrupted'` | Constitution "Constraints and stack". |

## Databases
| Mode | IndexedDB name | IDB version |
|---|---|---|
| Normal | `kosmichna-maisternia` | 1 |
| Test (`?input=sim`, dev build) | `kosmichna-maisternia-sim` | 1 |

The mode is decided once at boot from the URL and never stored (AC-14).

## Stores (schema v1)

### `games` — keyPath `gameId` — one record per game (`GameRecord`)
| Field | Type | Validation |
|---|---|---|
| `v` | `1` | must equal a supported record version; newer → unsupported (AC-10) |
| `gameId` | `GameId` | one of the five |
| `level` | integer | `>= 1`; no upper bound is invented |
| `seed` | `Seed` | integer in range |
| `generatorVersion` | integer `>= 1` | of the module that generated `activeTask.challenge` |
| `activeTask` | `ActiveTask \| null` | see below |
| `settings` | `Record<string, unknown>` | per-game settings; `{}` in 000 (A-5); validated by the game module later |
| `updatedAt` | ISO-8601 string | informational |

Absent record = defaults: `level 1`, fresh seed, `activeTask null`, `settings {}` (fresh start shows level 1, AC-2).

### `ActiveTask` (embedded in `GameRecord`)
| Field | Type | Validation |
|---|---|---|
| `taskId` | `TaskId` | non-empty |
| `moduleId` | `ModuleId` | registered module, else the task is unrestorable → safe recovery (below) |
| `level` | integer `>= 1` | equals `GameRecord.level` |
| `seed`, `generatorVersion` | as above | inputs that produced `challenge` |
| `challenge` | JSON | snapshot of the generated challenge; restored as-is, never regenerated on reload, so the same task survives a generator update (SW#4) |
| `taskState` | JSON | module's in-task progress (AC-7, AC-9) |
| `lifecycle` | `LifecycleState` | persisted value; `active` is restored as `paused` (nothing runs while the app was closed) |
| `progress` | `{ done: int >= 0, total: int >= 1, done <= total }` | for the frame's progress display |

Restore rule: `module.isChallenge(challenge) && module.validate(challenge, settings) && module.isTaskState(taskState, challenge)` must pass
(`validate` also rejects a challenge that needs a disabled movement, contracts/game-module.md); otherwise the record goes through
**safe recovery** (below): a new task of the **same level** is generated with a new seed and the read-failure notice is shown
(A-4, AC-10). The level is never lowered by recovery.

### `history` — keyPath `id`, index `byGame` on `gameId` (`HistoryEntry`)
| Field | Type | Validation |
|---|---|---|
| `v` | `1` | |
| `id` | `TaskId` | = `ActiveTask.taskId` of the completed task → `put` is idempotent (AC-6, SW#4) |
| `gameId` | `GameId` | |
| `moduleId` | `ModuleId` | `'check'` only ever appears in the sim database |
| `level` | integer `>= 1` | level at completion |
| `seed`, `generatorVersion` | | reproducibility |
| `completedAt` | ISO-8601 | |
| `outcome` | `'completed'` | only outcome in 000; interrupted tasks are not history (AC-7: no credit) |

Entries are never updated or deleted in 000 (no delete-history feature; reset keeps history, AC-8).
Restored history (stored and journaled entries together) is ordered by `completedAt`, then `id`, ascending; the history screen shows it
newest first (T-920).

### `app` — keyPath `key`, single record `key: 'app'` (`AppRecord`)
| Field | Type | Validation |
|---|---|---|
| `v` | `1` | |
| `key` | `'app'` | |
| `reducedMotionOverride` | `boolean \| null` | `null` = follow device `prefers-reduced-motion` (AC-11 default) |
| `lastActiveGameId` | `GameId \| null` | game of the last task that was started; preferred target of «Продовжити ремонт» if it is a continue target (AC-2) |

### `quarantine` — autoIncrement (`QuarantineEntry`)
| Field | Type |
|---|---|
| `store` | `'games' \| 'history' \| 'app'`; `'journal'` for write-journal data that belongs to no store (T-913) |
| `key` | the original key; `null` for `'journal'` |
| `raw` | the original value, structured-cloned unchanged; for an unreadable write journal its raw text (string) |
| `reason` | `'invalid' \| 'unsupported-version' \| 'unknown-module'`; `'suspended'` for a valid journal entry whose stored record is itself unusable. An unreadable journal is always `'invalid'` |
| `at` | ISO-8601 |

Written only by recovery; never read back or cleared in 000 (kept for a future export).

### Safe recovery order (AC-10) — the original is never overwritten first
For a record that fails validation (`invalid`, `unknown-module`):
1. The app uses in-memory defaults for that key at once (UI is usable); the key is marked `suspended` — **no write to the original key
   is allowed while suspended**.
2. A transaction `put`s the `QuarantineEntry` with the original value unchanged.
3. Only after that transaction has **committed** is the `read-failed` notice dispatched; only after the notice is in state is the key
   un-suspended, so the next normal save may replace the original record.
4. If step 2 fails, the key stays suspended for the whole session (the original record is left as it was), and the `write-failed`
   notice is shown in addition; the app keeps working from memory.
For `unsupported-version` (record `v > 1` or IDB `VersionError`) the original is **never** overwritten or deleted in that session: the key
(or the whole DB) stays suspended, a quarantine copy is attempted only for single records, and the `unsupported-version` notice is shown.
Write-journal data that cannot be used at boot (T-913) is copied in the same transaction. It leaves the journal only after that
transaction has committed, and then `read-failed` is dispatched. It never suspends a key and never releases one: a key whose only unusable
value was in the journal is saved as usual. If the copy fails, the data stays in the journal for the next boot and `write-failed` is shown.
Unit tests (fake-indexeddb) assert the order: raw store contents equal the original until the quarantine tx has committed and the notice
is in state; with a failing quarantine tx the original is still byte-for-byte present after further gameplay.

## Derived values (not stored)
- **Station repair progress (A-6):** `repairPoints = Σ over games of bestCompletedLevel(game)`, where
  `bestCompletedLevel = max(level of that game's history entries)` or `0`. History is never deleted and reset does not touch it,
  so the value never decreases on reset or easing (AC-2, AC-8). Presentation: `0` → words «Станцію ще не відремонтовано» (exact text in
  the dictionary, no "0%"); `> 0` → text with the number of restored levels; **no maximum, bar, percent or target** is shown (constitution II).
- **Start/continue label:** «Почати ремонт» when there is no history and no continue target in any game; otherwise «Продовжити ремонт».
  A continue target is a game whose `activeTask.lifecycle` is `interrupted` or `paused` (a restored `active` counts as `paused`); a left
  `ready` (never started) or `completed` task is not one (contracts/game-module.md "LEAVE"). Target = `lastActiveGameId` if it is a
  continue target, else the first continue target in station order, else (history exists, no target) the first room, Плата.
- **Room "under repair":** a room whose `GameId` has no registered module in the current mode shows «Ремонтується» (AC-2, AC-3).
- **Effective reduced motion:** `reducedMotionOverride ?? matchMedia('(prefers-reduced-motion: reduce)').matches`.

## Session-only state (memory, never persisted)
| Item | Why |
|---|---|
| `mode: 'normal' \| 'sim'` | AC-14: never remembered |
| `screen`, `dialog`, `reminderOpen`, `focusReturnTarget` | survive rotation/resize because they live in React state, not layout (AC-12); not restored after reload (ADR 0006) |
| `nav: { depth: 0 \| 1, expectPop: boolean }` | mirror of `screen` in browser history (ADR 0009); history entry state is `{ km: 1, depth }` only, no data |
| `dismissedNotices: Set<NoticeKind>` | AC-10: not shown again in the same session |
| `storageHealth: { backend: 'indexeddb' \| 'memory', suspendedKeys: string[], pendingWrites: number }` | AC-10, `__rehabTest.getState()` |
| `consumedTokens: Set<string>` | idempotency of confirm dialogs and «Наступний рівень» (AC-6, AC-8) |

## Notices (`NoticeKind`)
| Kind | Trigger | Data effect |
|---|---|---|
| `storage-unavailable` | `indexedDB.open` throws/errors (private mode, blocked), or the database opens but the boot read (`restore`) fails | app runs on memory store for the session; after a failed read it starts from defaults and writes nothing to the unread database or its journal, and the next boot tries them again (T-909) |
| `write-failed` | a transaction aborts/errors (incl. `QuotaExceededError`) | in-memory state kept; the failed puts are kept (and mirrored in the write journal) and retried with the next write, on page hide and at the next boot; nothing deleted. A failed boot replay of the write journal is such a failure and shows this notice in the new session (T-910); a failed retry of puts already reported in the session adds none |
| `read-failed` | a record fails validation / unknown module | defaults for that key; original kept until the quarantine copy has committed and this notice is shown (safe recovery order). Also write-journal data that cannot be used at boot, including a newer version (saving goes on, so `unsupported-version` would be untrue): shown at the boot that copies it to `quarantine`; saved records are not changed (T-913) |
| `unsupported-version` | IDB `VersionError` or stored record `v > 1` | DB not written (memory store) / record quarantined |

Each notice: icon + plain Ukrainian text + dismiss button; dismissal hides that kind for the session (AC-10).

### Write journal (T-905, T-906, AC-10, AC-6)
An IndexedDB write started while the page is being closed or reloaded may never commit, so the puts about to be written and the puts
kept after a failed write are also set, synchronously, in `localStorage` under `<database name>:write-journal` (separate keys for the player and the sim
database), as `{ v: 1, puts: [{ store, value }, …] }`, oldest first, at most one put per key.
- Write-ahead: before each write of an op or a replay starts, the journal is set to exactly the puts of that write plus the kept puts
  not in it, so it never holds an older value for a key than a write that may have committed. After the commit it shrinks to the puts
  still kept (removed when none are left). After a failure it holds the kept puts, now including those of the failed write; a value
  that can never be stored is not kept and leaves it. If the page dies after a commit but before it hears of it, the next boot writes
  the same values again, which changes nothing.
- At boot, before the restored state is used: each journal put is validated with the same validator as a stored record of its store;
  invalid ones (also of a newer version) and those on a suspended (quarantined) key are set aside (below) and logged, never applied, and
  never delete stored data. The rest
  are written in their original order in one transaction; only after it commits is the journal removed. If it fails, they stay kept and
  journaled (counted in `storageHealth.pendingWrites`) and go with the next write. The restored state includes them.
- Unusable data (T-913): each unusable entry, or the raw text of a journal that cannot be read as a whole (broken JSON, `puts` not a list,
  another `v`), is copied to `quarantine`; until that has committed it stays in the journal through every update. If an update cannot be
  stored, the journal is reduced to the unusable entries alone; if that fails too, it is left as it was. An unreadable journal cannot
  take entries, so until its text is copied (the whole session if the copy fails) puts are not journaled, as without `localStorage`.
- Unusable stays unusable (T-915): as soon as an entry is judged unusable, before its copy is tried and before any later save, it is
  stored in the journal as `{ unusable: <the entry as it was> }`. A marked entry is set aside at every later boot and never replayed, even
  if that app version accepts it, because newer saves may have landed since. Its quarantine `raw` is the original value without the mark;
  `reason` is what that boot finds, or `invalid` if it finds nothing wrong any more. Unmarked entries are read as before (`v` stays 1).
  Limit: if `localStorage` refuses even the marked entries alone, the older text stays without marks, and a later version that accepts
  such an entry would replay it.
- Rule for whoever adds a newer journal format (another `v`): an older app version finds that journal unreadable, cannot mark it, and if
  the copy fails it leaves the text as it was while newer saves land in the database. So the version that adds the format must
  (1) never replay a put of it over a saved record that may be newer: the format must carry what is needed to tell (for example, compare
  `updatedAt` of a game; the `app` record has no time yet), and a put that is older, or cannot be compared, is set aside in `quarantine`
  with `read-failed`; (2) still read `v: 1`, including the marks above, and never replay a marked entry; (3) test both, with a save made
  by the older version in between.
- If the saved records cannot be read at boot, the session runs on a memory store without a journal: the journal is neither replayed
  nor changed, so the next healthy boot still finds it (T-909).
- Used only on the IndexedDB backend. No `localStorage`, or one that throws (private mode, quota): behaviour is as without the journal,
  with no new notice; a journal update that cannot be stored removes the older journal, so a stale put is never replayed (exception: unusable data without a
  copy, above). No timers.
- Test-mode `reset()` clears the sim journal together with the sim database.

## Migrations
`schema.ts` exports `upgrades: Array<(db, tx) => void>` indexed by target version; v1 = create the four stores and the index.
Record-level `migrateRecord(store, raw)` is an identity for `v: 1`; any other `v` is "unsupported" until a migration exists.
A unit test opens a v1 database, re-opens it with the same code (no-op upgrade), and opens a database pre-created at version 2 to assert
`VersionError` → memory store + notice + database untouched.

## Idempotency rules (domain)
- `COMPLETE(taskId)` is accepted only when the current task has that `taskId` and is `active`; a second delivery is a no-op.
- `NEXT_LEVEL(taskId)` is accepted only from `completed` with matching `taskId`; it sets `level + 1` and a new task, so a repeated
  activation finds a different `taskId` and is ignored (AC-6, SC-3).
- `RESET_CONFIRMED(gameId, token)` is accepted once per dialog token (AC-8).
- Persisted writes are derived from accepted transitions only, so a rejected event writes nothing.

## Changelog
- 2026-12-26 — v1: initial data model for spec v2.
- 2026-12-26 — v2 (plan reviews): safe recovery order (original never overwritten before the quarantine copy has committed and the notice
  is shown; unsupported versions never overwritten); restore rule uses contract names and the disabled-movement check; continue target
  excludes left `ready`/`completed` tasks; session `nav` state for ADR 0009.
- 2026-12-27 — v3 (T-905, verification a3 D-3, owner decision): write journal in `localStorage` for kept puts; write-failed row updated.
- 2026-12-29 — v4 (T-909, final code review of 0f7cfdb, issue 1): a failed boot read leaves the unread database and its journal untouched.

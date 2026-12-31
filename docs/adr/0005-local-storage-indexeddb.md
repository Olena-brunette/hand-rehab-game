# ADR 0005: Local storage — IndexedDB via an own thin promise wrapper, schema v1, separate test database, non-destructive quarantine

- Status: proposed
- Date: 2026-12-26
- Feature: 000-project-setup

## Context
IndexedDB with a versioned schema, atomic write of result + new level, handling of errors/quota/corrupted data, no server
(src: SW#5; specs/constitution.md III, "Constraints and stack"). Per-game state and history, idempotent completion (SW#4, constitution V).
Unreadable or unsupported data is kept aside, never deleted (spec A-4, AC-10). Test-mode data never mixes with the player's (AC-14).
The owner opens the dev build on her phone over plain-http LAN, which is not a secure context (SW#5).

## Options considered
1. **Raw IndexedDB + own ~100-line wrapper** (`openDb`, `tx(stores, mode, fn)` returning a promise resolved on `complete`) — zero deps; we need
   only open/upgrade, get/getAll, put, a multi-store readwrite transaction, and `versionchange` handling.
2. **idb 8.0.4** (ISC, ~1 kB) — nicer API, well tested; one more runtime dependency for a handful of calls.
3. **localStorage** — synchronous, no transactions across keys (no atomic result + level), 5 MB, string-only.
4. **Dexie** — heavy, far beyond need.

## Decision
- Option 1. Module `src/platform/storage/` with `idb.ts` (wrapper), `schema.ts` (versions + upgrade steps), `repository.ts` (domain-facing API),
  `memory-store.ts` (same interface, used when IndexedDB is unavailable or unsupported).
- Databases: player `kosmichna-maisternia`; test mode `kosmichna-maisternia-sim`. The name is chosen once at boot from the URL; the sim flag
  is never persisted.
- Schema v1 (details in specs/000-project-setup/data-model.md): stores `games` (key `gameId`), `history` (key `id`, index `byGame`),
  `app` (key `'app'`), `quarantine` (autoIncrement). Every record carries `v: 1`.
- Atomicity: completion writes `history` + `games` in one `readwrite` transaction; history `id` = the task's `taskId`, written with `put`,
  so re-delivery is idempotent.
- Writes are serialised through one queue; the domain state is the source of truth for the session, storage mirrors it.
- Recovery (A-4): a record that fails validation or has `v` newer than the code is copied **unchanged** into `quarantine` before that key is
  ever written again; if the copy fails, writes to that key are suspended for the session. A database whose version is newer than the code
  (`VersionError`) is never opened for writing or deleted: the app runs on `memory-store` and shows the notice. No code path calls
  `deleteDatabase` or `clear` on the player database.
- IDs use `crypto.getRandomValues` (available in insecure contexts), not `crypto.randomUUID` (secure-context only).

## Consequences
- Migrations: `schema.ts` holds an ordered list of upgrade steps; v1 has one step (create stores). Record-level migrations start with v2.
- Quarantined data is retained for a future export feature; nothing reads it back in 000.
- Rollback to `idb` is local to `idb.ts`.

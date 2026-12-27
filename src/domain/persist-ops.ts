// PersistOps derived from accepted lifecycle transitions (plan "Architecture"; data-model.md "Idempotency rules").
// A rejected event returns the same model, so it yields no op. Dialog state is session-only and is never persisted.
// A completion is one op that the repository applies in one transaction: history `put(id = taskId)` + game save (AC-6).
import type { GameId, ModuleId, Seed, TaskId } from './ids';
import type { GameRecord, LifecycleModel } from './lifecycle';
import { GAME_IDS } from './ids';

/** `GameRecord` as stored in the `games` store. */
export interface StoredGameRecord extends GameRecord {
  readonly updatedAt: string;
}

/** data-model.md `HistoryEntry`. */
export interface HistoryEntry {
  readonly v: 1;
  readonly id: TaskId;
  readonly gameId: GameId;
  readonly moduleId: ModuleId;
  readonly level: number;
  readonly seed: Seed;
  readonly generatorVersion: number;
  readonly completedAt: string;
  readonly outcome: 'completed';
}

export type PersistOp =
  | { readonly type: 'putGame'; readonly record: StoredGameRecord }
  | { readonly type: 'completeTask'; readonly record: StoredGameRecord; readonly history: HistoryEntry };

function isNewCompletion(before: GameRecord | undefined, after: GameRecord): boolean {
  const task = after.activeTask;
  if (task?.lifecycle !== 'completed') return false;
  const prev = before?.activeTask;
  return !(prev?.taskId === task.taskId && prev.lifecycle === 'completed');
}

/** Ops for the transition `before → after`; `at` is the ISO-8601 time of the transition. */
export function derivePersistOps(before: LifecycleModel, after: LifecycleModel, at: string): PersistOp[] {
  if (before === after || before.games === after.games) return [];
  const ops: PersistOp[] = [];
  for (const gameId of GAME_IDS) {
    const prev = before.games[gameId];
    const next = after.games[gameId];
    if (next === undefined || next === prev) continue;
    const record: StoredGameRecord = { ...next, updatedAt: at };
    const task = next.activeTask;
    if (task !== null && isNewCompletion(prev, next))
      ops.push({
        type: 'completeTask',
        record,
        history: {
          v: 1,
          id: task.taskId,
          gameId,
          moduleId: task.moduleId,
          level: task.level,
          seed: task.seed,
          generatorVersion: task.generatorVersion,
          completedAt: at,
          outcome: 'completed',
        },
      });
    else ops.push({ type: 'putGame', record });
  }
  return ops;
}

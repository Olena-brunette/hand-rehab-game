// Station repair progress and the start/continue button (AC-2; spec A-6; data-model.md "Derived values").
// Repair derives only from history (Σ over games of the best completed level), so reset and easing never lower it;
// 0 is stated in words and no maximum, percent or target exists. Text is returned as dictionary references (AC-1).
import type { AppState } from './app-state';
import { GAME_IDS, type GameId, type MessageRef } from './ids';
import type { GameRecord } from './lifecycle';
import type { HistoryEntry } from './persist-ops';

export interface Repair {
  readonly points: number;
  readonly text: MessageRef;
}

/** Σ over games of `max(level)` of that game's history entries; `0` without history. */
export function repairPoints(history: readonly HistoryEntry[]): number {
  const best = new Map<GameId, number>();
  for (const entry of history) best.set(entry.gameId, Math.max(best.get(entry.gameId) ?? 0, entry.level));
  let points = 0;
  for (const level of best.values()) points += level;
  return points;
}

export function repairOf(state: Pick<AppState, 'history'>): Repair {
  const points = repairPoints(state.history);
  return {
    points,
    text:
      points === 0
        ? { key: 'station.repair.none' }
        : { key: 'station.repair.restored', params: { count: points } },
  };
}

/** Only a task left `interrupted` or `paused` (a restored `active` is `paused`) can be continued. */
function isContinueTarget(record: GameRecord | undefined): boolean {
  const lifecycle = record?.activeTask?.lifecycle;
  return lifecycle === 'interrupted' || lifecycle === 'paused';
}

export interface ContinueTarget {
  readonly gameId: GameId;
  /** `true`: re-open the game's task; `false`: open the room (Плата). */
  readonly resume: boolean;
}

type ProgressState = Pick<AppState, 'games' | 'history' | 'app'>;

/** `lastActiveGameId` if it is a continue target, else the first one in station order, else the first room, Плата. */
export function continueTarget(state: ProgressState): ContinueTarget {
  const last = state.app.lastActiveGameId;
  if (last !== null && isContinueTarget(state.games[last])) return { gameId: last, resume: true };
  const first = GAME_IDS.find((gameId) => isContinueTarget(state.games[gameId]));
  return first === undefined ? { gameId: GAME_IDS[0], resume: false } : { gameId: first, resume: true };
}

/** «Почати ремонт» with no history and no continue target; otherwise «Продовжити ремонт». */
export function ctaLabelKey(state: ProgressState): 'station.start' | 'station.continue' {
  return state.history.length === 0 && !continueTarget(state).resume ? 'station.start' : 'station.continue';
}

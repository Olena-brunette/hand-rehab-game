// AC-2: station repair progress (A-6), the start/continue label and the continue target (data-model.md "Derived values").
// Repair derives only from history: Σ over games of the best completed level, stated in words when 0, never a percent,
// a maximum or a target, and never lower after a reset or easing. The continue target is only an `interrupted` or
// `paused` task; `lastActiveGameId` is preferred, then station order, otherwise the first room, Плата.
import { describe, expect, test } from 'vitest';

import { t } from '../i18n/t';
import {
  appReducer,
  initialAppState,
  lifecycleStep,
  type AppEvent,
  type AppState,
  type Modules,
} from './app-state';
import type { GameId, LifecycleState } from './ids';
import type { GameRecord } from './lifecycle';
import type { HistoryEntry } from './persist-ops';
import { continueTarget, ctaLabelKey, repairOf, repairPoints } from './progress';
import { makeDoubleModule } from './testing/doubles';

const AT = '2026-12-27T10:00:00.000Z';
let counter = 0;

function entry(gameId: GameId, level: number): HistoryEntry {
  counter += 1;
  return {
    v: 1,
    id: `h-${String(counter)}`,
    gameId,
    moduleId: gameId,
    level,
    seed: counter,
    generatorVersion: 1,
    completedAt: AT,
    outcome: 'completed',
  };
}

function record(gameId: GameId, lifecycle: LifecycleState | null, level = 1): GameRecord {
  return {
    v: 1,
    gameId,
    level,
    seed: 7,
    generatorVersion: 1,
    settings: {},
    activeTask:
      lifecycle === null
        ? null
        : {
            taskId: `t-${gameId}`,
            moduleId: gameId,
            level,
            seed: 7,
            generatorVersion: 1,
            challenge: null,
            taskState: null,
            lifecycle,
            progress: { done: 0, total: 3 },
          },
  };
}

function stateWith(
  games: Partial<Record<GameId, GameRecord>>,
  history: readonly HistoryEntry[] = [],
  lastActiveGameId: GameId | null = null,
): AppState {
  const base = initialAppState();
  return { ...base, games, history, app: { ...base.app, lastActiveGameId } };
}

function shownText(state: AppState): string {
  const { text } = repairOf(state);
  return t(text.key, text.params);
}

describe('repair progress (A-6)', () => {
  test('AC-2: a fresh start has 0 points and states in words that the station is not repaired yet, never "0%"', () => {
    const s = initialAppState();
    expect(repairPoints(s.history)).toBe(0);
    expect(repairOf(s)).toEqual({ points: 0, text: { key: 'station.repair.none' } });
    const text = shownText(s);
    expect(text).toBe(t('station.repair.none'));
    expect(text).not.toMatch(/\d|%/);
  });

  test('AC-2: points are the sum over games of the best completed level, not the number of completions', () => {
    const history = [
      entry('plata', 1),
      entry('plata', 1),
      entry('plata', 2),
      entry('pult', 1),
      entry('pult', 1),
    ];
    expect(repairPoints(history)).toBe(3);
    const s = stateWith({}, history);
    expect(repairOf(s)).toEqual({
      points: 3,
      text: { key: 'station.repair.restored', params: { count: 3 } },
    });
    expect(shownText(s)).toBe(t('station.repair.restored', { count: 3 }));
  });

  test('AC-2: the text shows no percent, maximum or target', () => {
    for (const count of [1, 2, 5, 11, 21, 25]) {
      const history = Array.from({ length: count }, (_, i) => entry('plata', i + 1));
      const text = shownText(stateWith({}, history));
      expect(text).toContain(String(count));
      expect(text).not.toMatch(/%|\/|макс/i);
    }
  });

  test('AC-2: repair never decreases after a reset (level back to 1) or easing (lower level); history is kept', () => {
    const double = makeDoubleModule(); // id 'plata'
    const modules: Modules = { plata: lifecycleStep(double) };
    const history = [entry('plata', 1), entry('plata', 2), entry('plata', 3)];
    const before = stateWith({ plata: record('plata', 'ready', 4) }, history);
    const events: AppEvent[] = [
      { type: 'OPEN', gameId: 'plata', moduleId: 'plata', fresh: { taskId: 'x1', seed: 1 } },
      { type: 'RESET_REQUEST', gameId: 'plata', token: 'r1' },
      { type: 'RESET_CONFIRMED', gameId: 'plata', token: 'r1', fresh: { taskId: 'x2', seed: 2 } },
    ];
    const reset = events.reduce((s, e) => appReducer(s, e, modules), before);
    expect(reset.games.plata?.level).toBe(1);
    expect(repairOf(reset).points).toBe(repairOf(before).points);

    const eased = stateWith({ plata: record('plata', 'ready', 2) }, history);
    expect(repairOf(eased).points).toBe(3);
  });
});

describe('start/continue label and target', () => {
  test('AC-2: fresh start → «Почати ремонт», target is the Плата room (no task to resume)', () => {
    const s = initialAppState();
    expect(ctaLabelKey(s)).toBe('station.start');
    expect(t(ctaLabelKey(s))).toBe('Почати ремонт');
    expect(continueTarget(s)).toEqual({ gameId: 'plata', resume: false });
  });

  test('AC-2: a left `ready` or `completed` task is not a continue target', () => {
    const s = stateWith({
      pult: record('pult', 'ready'),
      energokontakty: record('energokontakty', 'completed'),
    });
    expect(continueTarget(s)).toEqual({ gameId: 'plata', resume: false });
    expect(ctaLabelKey(s)).toBe('station.start');
  });

  test('AC-2: history without a continue target → «Продовжити ремонт», target is the Плата room', () => {
    const s = stateWith({ pult: record('pult', 'completed') }, [entry('pult', 1)]);
    expect(ctaLabelKey(s)).toBe('station.continue');
    expect(t(ctaLabelKey(s))).toBe('Продовжити ремонт');
    expect(continueTarget(s)).toEqual({ gameId: 'plata', resume: false });
  });

  test('AC-2: an `interrupted` or `paused` task is a target; without lastActiveGameId the first in station order wins', () => {
    const s = stateWith({
      manipuliator: record('manipuliator', 'paused'),
      pult: record('pult', 'interrupted'),
    });
    expect(continueTarget(s)).toEqual({ gameId: 'pult', resume: true });
    expect(ctaLabelKey(s)).toBe('station.continue');
  });

  test('AC-2: lastActiveGameId is preferred when it is a continue target', () => {
    const games = { pult: record('pult', 'interrupted'), vantazhnyi: record('vantazhnyi', 'paused') };
    expect(continueTarget(stateWith(games, [], 'vantazhnyi'))).toEqual({
      gameId: 'vantazhnyi',
      resume: true,
    });
  });

  test('AC-2: lastActiveGameId that is not a continue target falls back to station order', () => {
    const games = { pult: record('pult', 'completed'), vantazhnyi: record('vantazhnyi', 'interrupted') };
    expect(continueTarget(stateWith(games, [entry('pult', 1)], 'pult'))).toEqual({
      gameId: 'vantazhnyi',
      resume: true,
    });
  });

  test('AC-2: START records lastActiveGameId, so leaving the task makes it the target', () => {
    const double = makeDoubleModule(); // id 'plata'
    const modules: Modules = { plata: lifecycleStep(double) };
    const before = stateWith({ pult: record('pult', 'interrupted') });
    const events: AppEvent[] = [
      { type: 'OPEN', gameId: 'plata', moduleId: 'plata', fresh: { taskId: 'y1', seed: 1 } },
      { type: 'START', gameId: 'plata' },
      { type: 'BACK' },
    ];
    const s = events.reduce((acc, e) => appReducer(acc, e, modules), before);
    expect(s.app.lastActiveGameId).toBe('plata');
    expect(s.games.plata?.activeTask?.lifecycle).toBe('interrupted');
    expect(continueTarget(s)).toEqual({ gameId: 'plata', resume: true });
  });
});

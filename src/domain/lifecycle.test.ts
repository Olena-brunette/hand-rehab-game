// AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-16: the pure lifecycle machine (contracts/game-module.md "Lifecycle state machine")
// and the PersistOps derived from accepted transitions (data-model.md "Idempotency rules"). Rejected events return the
// very same model object, so nothing is written.
import { describe, expect, test } from 'vitest';

import type { GameId } from './ids';
import {
  emptyLifecycle,
  transition,
  type Fresh,
  type GameRecord,
  type LifecycleEvent,
  type LifecycleModel,
} from './lifecycle';
import { derivePersistOps, type PersistOp } from './persist-ops';
import { createRng } from './rng';
import { makeDoubleModule } from './testing/doubles';

const module = makeDoubleModule(); // level 1 → 3 reps, input `{ type: 'action', name: 'rep' }`
const AT = '2026-12-27T10:00:00.000Z';
const GAME: GameId = 'plata';
const OTHER: GameId = 'pult';
const REP = { type: 'action', name: 'rep' } as const;

let counter = 0;
function fresh(): Fresh {
  counter += 1;
  return { taskId: `task-${String(counter)}`, seed: 100 + counter };
}

interface Run {
  model: LifecycleModel;
  ops: PersistOp[];
}

/** Applies events in order and collects the PersistOps of every transition. */
function run(start: LifecycleModel, events: readonly LifecycleEvent[]): Run {
  let model = start;
  const ops: PersistOp[] = [];
  for (const event of events) {
    const next = transition(model, event, module);
    ops.push(...derivePersistOps(model, next, AT));
    model = next;
  }
  return { model, ops };
}

function game(model: LifecycleModel, gameId: GameId = GAME): GameRecord {
  const record = model.games[gameId];
  if (record === undefined) throw new Error(`no record for ${gameId}`);
  return record;
}

function task(model: LifecycleModel, gameId: GameId = GAME) {
  const active = game(model, gameId).activeTask;
  if (active === null) throw new Error(`no task for ${gameId}`);
  return active;
}

const historyOps = (ops: readonly PersistOp[]) => ops.filter((op) => op.type === 'completeTask');

const open = (gameId: GameId = GAME): LifecycleEvent => ({ type: 'OPEN', gameId, fresh: fresh() });
const start: LifecycleEvent = { type: 'START', gameId: GAME };
const rep: LifecycleEvent = { type: 'INPUT', gameId: GAME, input: REP };

/** A model with an opened task in `ready`. */
function ready(): LifecycleModel {
  return run(emptyLifecycle(), [open()]).model;
}
function active(reps = 0): LifecycleModel {
  return run(ready(), [start, ...Array.from({ length: reps }, () => rep)]).model;
}
function paused(reps = 1): LifecycleModel {
  return run(active(reps), [{ type: 'PAUSE', gameId: GAME, reason: 'player' }]).model;
}
function completed(): LifecycleModel {
  return run(active(), [rep, rep, rep]).model;
}
function interrupted(): LifecycleModel {
  return run(active(1), [{ type: 'LEAVE', gameId: GAME }]).model;
}

/** Asserts the event is rejected: same object back and nothing to persist. */
function expectRejected(model: LifecycleModel, event: LifecycleEvent): void {
  const next = transition(model, event, module);
  expect(next).toBe(model);
  expect(derivePersistOps(model, next, AT)).toEqual([]);
}

describe('OPEN and START', () => {
  test('AC-4: OPEN with no task generates a ready task at level 1 and saves the game', () => {
    const f = fresh();
    const { model, ops } = run(emptyLifecycle(), [{ type: 'OPEN', gameId: GAME, fresh: f }]);
    const t = task(model);
    expect(t.lifecycle).toBe('ready');
    expect(t.taskId).toBe(f.taskId);
    expect(t.seed).toBe(f.seed);
    expect(t.level).toBe(1);
    expect(t.moduleId).toBe(module.id);
    expect(t.challenge).toEqual(module.generate(GAME, 1, f.seed, module.defaultSettings, 1));
    expect(t.progress).toEqual({ done: 0, total: 3 });
    expect(game(model).level).toBe(1);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ type: 'putGame', record: { gameId: GAME, updatedAt: AT } });
  });

  test('AC-4: OPEN when a task already exists keeps that task (no write)', () => {
    expectRejected(ready(), open());
    expectRejected(paused(), open());
  });

  test('AC-5: START moves ready → active and saves', () => {
    const { model, ops } = run(ready(), [start]);
    expect(task(model).lifecycle).toBe('active');
    expect(ops).toHaveLength(1);
    expect(ops[0]?.type).toBe('putGame');
  });

  test('AC-7: START continues an interrupted task with its progress kept', () => {
    const { model } = run(interrupted(), [start]);
    expect(task(model).lifecycle).toBe('active');
    expect(task(model).progress.done).toBe(1);
  });

  test('AC-4: START from active, paused or completed is ignored', () => {
    expectRejected(active(), start);
    expectRejected(paused(), start);
    expectRejected(completed(), start);
  });
});

describe('INPUT and COMPLETE', () => {
  test('AC-4: INPUT runs the module reducer, updates progress and saves the task state', () => {
    const { model, ops } = run(active(), [rep]);
    expect(task(model).taskState).toEqual({ done: 1 });
    expect(task(model).progress).toEqual({ done: 1, total: 3 });
    expect(ops).toEqual([expect.objectContaining({ type: 'putGame' })]);
  });

  test('AC-6: the completing INPUT completes the task once, in one atomic history + game op', () => {
    const before = active(2);
    const id = task(before).taskId;
    const { model, ops } = run(before, [rep]);
    expect(task(model).lifecycle).toBe('completed');
    expect(ops).toHaveLength(1);
    const op = ops[0];
    if (op?.type !== 'completeTask') throw new Error('expected completeTask');
    expect(op.history).toEqual({
      v: 1,
      id,
      gameId: GAME,
      moduleId: module.id,
      level: 1,
      seed: task(before).seed,
      generatorVersion: 1,
      completedAt: AT,
      outcome: 'completed',
    });
    expect(op.record.activeTask?.lifecycle).toBe('completed');
    expect(op.record.updatedAt).toBe(AT);
  });

  test('AC-6: COMPLETE delivered twice (and extra INPUT) yields exactly one history op', () => {
    const before = active(2);
    const id = task(before).taskId;
    const { ops } = run(before, [
      { type: 'COMPLETE', gameId: GAME, taskId: id },
      { type: 'COMPLETE', gameId: GAME, taskId: id },
      rep,
    ]);
    expect(historyOps(ops)).toHaveLength(1);
  });

  test('AC-6: COMPLETE with a stale taskId is ignored', () => {
    expectRejected(active(1), { type: 'COMPLETE', gameId: GAME, taskId: 'stale' });
  });

  test('AC-4: INPUT outside active is ignored (ready, paused, completed, interrupted)', () => {
    expectRejected(ready(), rep);
    expectRejected(paused(), rep);
    expectRejected(completed(), rep);
    expectRejected(interrupted(), rep);
  });

  test('AC-4: INPUT the module does not apply changes nothing', () => {
    expectRejected(active(1), { type: 'INPUT', gameId: GAME, input: { type: 'action', name: 'other' } });
  });
});

describe('PAUSE and RESUME', () => {
  test.each(['player', 'hidden', 'input-lost'] as const)(
    'AC-5, AC-7, AC-16: PAUSE(%s) moves active → paused and saves',
    (reason) => {
      const { model, ops } = run(active(1), [{ type: 'PAUSE', gameId: GAME, reason }]);
      expect(task(model).lifecycle).toBe('paused');
      expect(task(model).taskState).toEqual({ done: 1 });
      expect(ops).toEqual([expect.objectContaining({ type: 'putGame' })]);
    },
  );

  test('AC-16: tracking loss reported as input pauses an active task', () => {
    const { model } = run(active(1), [
      { type: 'INPUT', gameId: GAME, input: { type: 'tracking', status: 'lost' } },
    ]);
    expect(task(model).lifecycle).toBe('paused');
    expect(task(model).taskState).toEqual({ done: 1 });
  });

  test('AC-7: PAUSE outside active is ignored (hide while ready, paused, completed)', () => {
    expectRejected(ready(), { type: 'PAUSE', gameId: GAME, reason: 'hidden' });
    expectRejected(paused(), { type: 'PAUSE', gameId: GAME, reason: 'hidden' });
    expectRejected(completed(), { type: 'PAUSE', gameId: GAME, reason: 'hidden' });
  });

  test('AC-5: RESUME keeps the task state', () => {
    const before = paused(2);
    const { model } = run(before, [{ type: 'RESUME', gameId: GAME }]);
    expect(task(model).lifecycle).toBe('active');
    expect(task(model).taskState).toBe(task(before).taskState);
    expect(task(model).taskId).toBe(task(before).taskId);
  });

  test('AC-5: RESUME outside paused is ignored', () => {
    expectRejected(active(), { type: 'RESUME', gameId: GAME });
    expectRejected(ready(), { type: 'RESUME', gameId: GAME });
  });
});

describe('REPEAT', () => {
  test.each([
    ['active', () => active(2)],
    ['paused', () => paused(2)],
  ] as const)(
    'AC-4: REPEAT_REQUEST then REPEAT_CONFIRMED from %s restarts the same challenge',
    (_s, make) => {
      const before = make();
      const requested = run(before, [{ type: 'REPEAT_REQUEST', gameId: GAME, token: 'r1' }]);
      expect(requested.model.dialog).toEqual({ kind: 'repeat', gameId: GAME, token: 'r1' });
      expect(requested.ops).toEqual([]);
      expect(requested.model.games).toBe(before.games);

      const { model, ops } = run(requested.model, [{ type: 'REPEAT_CONFIRMED', gameId: GAME, token: 'r1' }]);
      expect(model.dialog).toBeNull();
      expect(task(model).lifecycle).toBe('ready');
      expect(task(model).challenge).toBe(task(before).challenge);
      expect(task(model).taskState).toEqual({ done: 0 });
      expect(task(model).progress.done).toBe(0);
      expect(ops).toEqual([expect.objectContaining({ type: 'putGame' })]);
      expect(historyOps(ops)).toEqual([]);

      expectRejected(model, { type: 'REPEAT_CONFIRMED', gameId: GAME, token: 'r1' });
    },
  );

  test('AC-4: REPEAT_REQUEST outside active/paused is ignored', () => {
    expectRejected(ready(), { type: 'REPEAT_REQUEST', gameId: GAME, token: 'r1' });
    expectRejected(completed(), { type: 'REPEAT_REQUEST', gameId: GAME, token: 'r1' });
  });

  test('AC-4: REPEAT_CONFIRMED without its dialog is ignored', () => {
    expectRejected(active(1), { type: 'REPEAT_CONFIRMED', gameId: GAME, token: 'never-opened' });
  });

  test('AC-4: REPEAT after completion: same level and seed, new taskId, ready, no history', () => {
    const before = completed();
    const old = task(before);
    const f = fresh();
    const { model, ops } = run(before, [{ type: 'REPEAT', gameId: GAME, taskId: old.taskId, fresh: f }]);
    const t = task(model);
    expect(t.lifecycle).toBe('ready');
    expect(t.level).toBe(old.level);
    expect(t.seed).toBe(old.seed);
    expect(t.taskId).toBe(f.taskId);
    expect(t.taskId).not.toBe(old.taskId);
    expect(t.challenge).toEqual(old.challenge);
    expect(t.progress.done).toBe(0);
    expect(historyOps(ops)).toEqual([]);
    expectRejected(model, { type: 'REPEAT', gameId: GAME, taskId: old.taskId, fresh: fresh() });
  });
});

describe('NEXT_LEVEL', () => {
  test('AC-6: NEXT_LEVEL ×5 with the same taskId → level +1 once and one history op in total', () => {
    const before = active(2);
    const id = task(before).taskId;
    const next = (): LifecycleEvent => ({ type: 'NEXT_LEVEL', gameId: GAME, taskId: id, fresh: fresh() });
    const { model, ops } = run(before, [rep, next(), next(), next(), next(), next()]);
    expect(game(model).level).toBe(2);
    expect(task(model).level).toBe(2);
    expect(task(model).lifecycle).toBe('ready');
    expect(task(model).taskId).not.toBe(id);
    expect(task(model).progress).toEqual({ done: 0, total: 4 });
    expect(historyOps(ops)).toHaveLength(1);
  });

  test('AC-6: NEXT_LEVEL uses a new seed', () => {
    const before = completed();
    const f = fresh();
    const { model } = run(before, [
      { type: 'NEXT_LEVEL', gameId: GAME, taskId: task(before).taskId, fresh: f },
    ]);
    expect(task(model).seed).toBe(f.seed);
    expect(game(model).seed).toBe(f.seed);
  });

  test('AC-6: NEXT_LEVEL before completion is ignored', () => {
    const model = active(1);
    expectRejected(model, { type: 'NEXT_LEVEL', gameId: GAME, taskId: task(model).taskId, fresh: fresh() });
  });
});

describe('LEAVE and NAV_BACK', () => {
  test.each([
    ['active', () => active(2)],
    ['paused', () => paused(2)],
  ] as const)('AC-7: LEAVE from %s → interrupted, progress kept, no history', (_s, make) => {
    const before = make();
    const { model, ops } = run(before, [{ type: 'LEAVE', gameId: GAME }]);
    expect(task(model).lifecycle).toBe('interrupted');
    expect(task(model).taskId).toBe(task(before).taskId);
    expect(task(model).taskState).toEqual({ done: 2 });
    expect(task(model).progress.done).toBe(2);
    expect(game(model).level).toBe(1);
    expect(ops).toEqual([expect.objectContaining({ type: 'putGame' })]);
    expect(historyOps(ops)).toEqual([]);
  });

  test.each([
    ['ready', ready],
    ['interrupted', interrupted],
    ['completed', completed],
  ] as const)('AC-6, AC-7: LEAVE from %s leaves the task unchanged with no write', (_s, make) => {
    expectRejected(make(), { type: 'LEAVE', gameId: GAME });
  });

  test('AC-7: LEAVE with no task is ignored', () => {
    expectRejected(emptyLifecycle(), { type: 'LEAVE', gameId: GAME });
  });

  test.each([
    ['ready', ready],
    ['active', () => active(1)],
    ['paused', paused],
    ['interrupted', interrupted],
    ['completed', completed],
  ] as const)('AC-7: NAV_BACK with no dialog ≡ LEAVE from %s', (_s, make) => {
    const before = make();
    const viaLeave = transition(before, { type: 'LEAVE', gameId: GAME }, module);
    const viaBack = transition(before, { type: 'NAV_BACK', gameId: GAME }, module);
    expect(viaBack).toEqual(viaLeave);
    expect(viaBack === before).toBe(viaLeave === before);
  });

  test('AC-6: leaving a completed task and returning keeps it completed with one history entry', () => {
    const before = active(2);
    const id = task(before).taskId;
    const { model, ops } = run(before, [
      rep,
      { type: 'LEAVE', gameId: GAME },
      open(),
      { type: 'NAV_BACK', gameId: GAME },
      { type: 'NEXT_LEVEL', gameId: GAME, taskId: id, fresh: fresh() },
      { type: 'NEXT_LEVEL', gameId: GAME, taskId: id, fresh: fresh() },
    ]);
    expect(game(model).level).toBe(2);
    expect(historyOps(ops)).toHaveLength(1);
  });
});

describe('RESET', () => {
  function twoGames(): LifecycleModel {
    return run(active(2), [open(OTHER), { type: 'START', gameId: OTHER }]).model;
  }

  test('AC-8: RESET_REQUEST opens a dialog naming the game and writes nothing', () => {
    const before = twoGames();
    const { model, ops } = run(before, [{ type: 'RESET_REQUEST', gameId: GAME, token: 'x1' }]);
    expect(model.dialog).toEqual({ kind: 'reset', gameId: GAME, token: 'x1' });
    expect(model.games).toBe(before.games);
    expect(ops).toEqual([]);
  });

  test('AC-8: RESET_CONFIRMED twice with the same token → one effect, other games untouched, new seed', () => {
    const done = completed();
    const levelled = run(done, [
      { type: 'NEXT_LEVEL', gameId: GAME, taskId: task(done).taskId, fresh: fresh() },
    ]).model;
    const before = run(levelled, [open(OTHER), { type: 'START', gameId: OTHER }]).model;
    expect(game(before).level).toBe(2);

    const oldSeed = game(before).seed;
    const other = game(before, OTHER);
    const f1 = fresh();
    const f2 = fresh();
    const { model, ops } = run(before, [
      { type: 'RESET_REQUEST', gameId: GAME, token: 'x1' },
      { type: 'RESET_CONFIRMED', gameId: GAME, token: 'x1', fresh: f1 },
      { type: 'RESET_CONFIRMED', gameId: GAME, token: 'x1', fresh: f2 },
    ]);
    expect(game(model).level).toBe(1);
    expect(game(model).seed).toBe(f1.seed);
    expect(game(model).seed).not.toBe(oldSeed);
    expect(task(model).taskId).toBe(f1.taskId);
    expect(task(model).lifecycle).toBe('ready');
    expect(task(model).level).toBe(1);
    expect(model.games[OTHER]).toBe(other);
    expect(model.dialog).toBeNull();
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ type: 'putGame', record: { gameId: GAME, level: 1 } });
    expect(historyOps(ops)).toEqual([]);
  });

  test('AC-8: RESET_CONFIRMED for another game than the dialog, or a consumed token, is ignored', () => {
    const opened = run(twoGames(), [{ type: 'RESET_REQUEST', gameId: GAME, token: 'x1' }]).model;
    expectRejected(opened, { type: 'RESET_CONFIRMED', gameId: OTHER, token: 'x1', fresh: fresh() });
    expectRejected(opened, { type: 'RESET_CONFIRMED', gameId: GAME, token: 'x2', fresh: fresh() });
  });

  test('AC-8: a token consumed by cancel cannot confirm later', () => {
    const { model } = run(twoGames(), [
      { type: 'RESET_REQUEST', gameId: GAME, token: 'x1' },
      { type: 'DIALOG_CANCEL', via: 'button' },
    ]);
    expect(model.consumedTokens.has('x1')).toBe(true);
    expectRejected(model, { type: 'RESET_CONFIRMED', gameId: GAME, token: 'x1', fresh: fresh() });
    expectRejected(model, { type: 'RESET_REQUEST', gameId: GAME, token: 'x1' });
  });
});

describe('DIALOG_CANCEL', () => {
  const vias = ['button', 'escape', 'backdrop', 'close', 'back'] as const;
  const openers = [
    ['repeat', (): LifecycleEvent => ({ type: 'REPEAT_REQUEST', gameId: GAME, token: 'd1' })],
    ['reset', (): LifecycleEvent => ({ type: 'RESET_REQUEST', gameId: GAME, token: 'd1' })],
  ] as const;

  for (const [kind, opener] of openers)
    test.each(vias)(
      `AC-4, AC-8: cancelling the ${kind} dialog via %s closes it and changes nothing else`,
      (via) => {
        const before = active(2);
        const opened = transition(before, opener(), module);
        const { model, ops } = run(opened, [{ type: 'DIALOG_CANCEL', via }]);
        expect(model.dialog).toBeNull();
        expect(model.games).toBe(before.games);
        expect(ops).toEqual([]);
      },
    );

  test('AC-8: NAV_BACK with a dialog open is a cancel, not a LEAVE', () => {
    const before = active(2);
    const opened = transition(before, { type: 'RESET_REQUEST', gameId: GAME, token: 'd1' }, module);
    const { model, ops } = run(opened, [{ type: 'NAV_BACK', gameId: GAME }]);
    expect(model.dialog).toBeNull();
    expect(model.games).toBe(before.games);
    expect(task(model).lifecycle).toBe('active');
    expect(ops).toEqual([]);
  });

  test('AC-4: DIALOG_CANCEL with no dialog open is ignored', () => {
    expectRejected(active(), { type: 'DIALOG_CANCEL', via: 'escape' });
  });
});

describe('RESTORE', () => {
  test('AC-9: RESTORE turns a persisted active task into paused with its state kept', () => {
    const before = active(2);
    const { model } = run(before, [{ type: 'RESTORE', gameId: GAME }]);
    expect(task(model).lifecycle).toBe('paused');
    expect(task(model).taskState).toBe(task(before).taskState);
    expect(task(model).taskId).toBe(task(before).taskId);
  });

  test.each([
    ['ready', ready],
    ['paused', paused],
    ['interrupted', interrupted],
    ['completed', completed],
  ] as const)('AC-9: RESTORE leaves %s as it is', (_s, make) => {
    expectRejected(make(), { type: 'RESTORE', gameId: GAME });
  });
});

describe('stale events', () => {
  test('AC-4, AC-6: events for a game without a task return the same object and no PersistOps', () => {
    const model = ready();
    const stale: readonly LifecycleEvent[] = [
      { type: 'START', gameId: OTHER },
      { type: 'INPUT', gameId: OTHER, input: REP },
      { type: 'PAUSE', gameId: OTHER, reason: 'hidden' },
      { type: 'RESUME', gameId: OTHER },
      { type: 'COMPLETE', gameId: OTHER, taskId: task(model).taskId },
      { type: 'REPEAT', gameId: OTHER, taskId: task(model).taskId, fresh: fresh() },
      { type: 'NEXT_LEVEL', gameId: OTHER, taskId: task(model).taskId, fresh: fresh() },
      { type: 'RESTORE', gameId: OTHER },
      { type: 'LEAVE', gameId: OTHER },
    ];
    for (const event of stale) expectRejected(model, event);
  });

  test('AC-6: derivePersistOps of an unchanged model is empty', () => {
    const model = completed();
    expect(derivePersistOps(model, model, AT)).toEqual([]);
  });
});

describe('rng', () => {
  test('AC-4: the seeded PRNG is deterministic per seed and bounded', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 50 }, () => a.next());
    const seqB = Array.from({ length: 50 }, () => b.next());
    expect(seqA).toEqual(seqB);
    for (const x of seqA) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
    const c = createRng(43);
    expect(Array.from({ length: 50 }, () => c.next())).not.toEqual(seqA);
    const d = createRng(7);
    for (let i = 0; i < 200; i++) {
      const n = d.int(5);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(5);
    }
  });
});

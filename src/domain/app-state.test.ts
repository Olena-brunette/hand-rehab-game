// AC-5, AC-9, AC-10, AC-17: the app reducer (plan "App state"; data-model.md "Session-only state").
// Screen navigation, the non-modal reminder, dialog state and tokens folded into app state, HYDRATE and notices.
// Rejected events return the very same state object, so the provider derives no write from them.
import { describe, expect, test } from 'vitest';

import {
  appReducer,
  initialAppState,
  lifecycleStep,
  type AppEvent,
  type AppState,
  type Modules,
} from './app-state';
import type { GameId } from './ids';
import type { ActiveTask, Fresh, GameRecord } from './lifecycle';
import { derivePersistOps } from './persist-ops';
import { makeDoubleModule } from './testing/doubles';

const double = makeDoubleModule(); // id 'plata'; level 1 → 3 reps; input `{ type: 'action', name: 'rep' }`
const modules: Modules = { plata: lifecycleStep(double) };
const AT = '2026-12-27T10:00:00.000Z';
const GAME: GameId = 'plata';
const OTHER: GameId = 'pult';
const REP = { type: 'action', name: 'rep' } as const;

let counter = 0;
function fresh(): Fresh {
  counter += 1;
  return { taskId: `task-${String(counter)}`, seed: 100 + counter };
}

function run(start: AppState, events: readonly AppEvent[]): AppState {
  return events.reduce((state, event) => appReducer(state, event, modules), start);
}

function task(state: AppState, gameId: GameId = GAME): ActiveTask {
  const active = state.games[gameId]?.activeTask;
  if (active === null || active === undefined) throw new Error(`no task for ${gameId}`);
  return active;
}

function expectRejected(state: AppState, event: AppEvent): void {
  expect(appReducer(state, event, modules)).toBe(state);
}

const open = (gameId: GameId = GAME): AppEvent => ({
  type: 'OPEN',
  gameId,
  moduleId: 'plata',
  fresh: fresh(),
});
const start: AppEvent = { type: 'START', gameId: GAME };
const pause: AppEvent = { type: 'PAUSE', gameId: GAME, reason: 'player' };
const rep: AppEvent = { type: 'INPUT', gameId: GAME, input: REP, at: AT };
const closeReminder: AppEvent = { type: 'REMINDER_CLOSE' };

/** On the game frame with a ready task. */
function ready(): AppState {
  return run(initialAppState(), [open()]);
}
/** Active with the reminder closed and `reps` steps done. */
function active(reps = 0): AppState {
  return run(ready(), [start, closeReminder, ...Array.from({ length: reps }, () => rep)]);
}

describe('initial state', () => {
  test('AC-17: the app starts on the station with no dialog, no reminder and no notices', () => {
    const s = initialAppState();
    expect(s.screen).toEqual({ name: 'station', gameId: null });
    expect(s.dialog).toBeNull();
    expect(s.reminderOpen).toBe(false);
    expect(s.notices.visible).toEqual([]);
    expect(s.games).toEqual({});
    expect(s.history).toEqual([]);
    expect(s.app).toEqual({ v: 1, key: 'app', reducedMotionOverride: null, lastActiveGameId: null });
  });
});

describe('screen navigation', () => {
  test('AC-17: station → room / history / settings and «Назад» back to the station', () => {
    const room = run(initialAppState(), [{ type: 'SHOW_ROOM', gameId: OTHER }]);
    expect(room.screen).toEqual({ name: 'room', gameId: OTHER });
    expect(run(room, [{ type: 'BACK' }]).screen).toEqual({ name: 'station', gameId: null });

    const history = run(initialAppState(), [{ type: 'SHOW_HISTORY' }]);
    expect(history.screen).toEqual({ name: 'history', gameId: null });
    expect(run(history, [{ type: 'TO_STATION' }]).screen.name).toBe('station');

    const settings = run(initialAppState(), [{ type: 'SHOW_SETTINGS' }]);
    expect(settings.screen).toEqual({ name: 'settings', gameId: null });
    expect(run(settings, [{ type: 'NAV_BACK' }]).screen.name).toBe('station');
  });

  test('AC-17: «Назад» on the station and screen jumps from a non-station screen are ignored', () => {
    const station = initialAppState();
    expectRejected(station, { type: 'BACK' });
    expectRejected(station, { type: 'NAV_BACK' });
    const room = run(station, [{ type: 'SHOW_ROOM', gameId: OTHER }]);
    expectRejected(room, { type: 'SHOW_HISTORY' });
    expectRejected(room, { type: 'SHOW_SETTINGS' });
  });

  test('AC-17: OPEN shows the game frame with a ready task and no reminder', () => {
    const s = ready();
    expect(s.screen).toEqual({ name: 'game', gameId: GAME });
    expect(task(s).lifecycle).toBe('ready');
    expect(s.reminderOpen).toBe(false);
  });

  test('AC-17: OPEN of a game without a registered module changes nothing', () => {
    expectRejected(initialAppState(), { type: 'OPEN', gameId: OTHER, moduleId: 'pult', fresh: fresh() });
  });

  test('AC-17: «Назад», «До станції» and browser Back from the frame leave the task (interrupted) and show the station', () => {
    for (const leave of [{ type: 'BACK' }, { type: 'TO_STATION' }, { type: 'NAV_BACK' }] as const) {
      const s = run(active(1), [leave]);
      expect(s.screen.name).toBe('station');
      expect(task(s).lifecycle).toBe('interrupted');
      expect(task(s).progress.done).toBe(1);
    }
  });

  test('AC-17: leaving a ready task keeps the same task in ready', () => {
    const before = ready();
    const s = run(before, [{ type: 'BACK' }]);
    expect(s.screen.name).toBe('station');
    expect(task(s)).toBe(task(before));
  });
});

describe('reminder (non-modal)', () => {
  test('AC-5: START opens the reminder; «Зрозуміло» closes it', () => {
    const s = run(ready(), [start]);
    expect(task(s).lifecycle).toBe('active');
    expect(s.reminderOpen).toBe(true);
    expect(run(s, [closeReminder]).reminderOpen).toBe(false);
  });

  test('AC-5: PAUSE opens the reminder on the pause screen; RESUME returns to the same progress with it closed', () => {
    const s = run(active(2), [pause]);
    expect(task(s).lifecycle).toBe('paused');
    expect(s.reminderOpen).toBe(true);
    const resumed = run(s, [{ type: 'RESUME', gameId: GAME }]);
    expect(task(resumed).lifecycle).toBe('active');
    expect(task(resumed).taskState).toEqual({ done: 2 });
    expect(resumed.reminderOpen).toBe(false);
  });

  test('AC-5: losing tracking pauses and opens the reminder', () => {
    const s = run(active(1), [
      { type: 'INPUT', gameId: GAME, input: { type: 'tracking', status: 'lost' }, at: AT },
    ]);
    expect(task(s).lifecycle).toBe('paused');
    expect(s.reminderOpen).toBe(true);
  });

  test('AC-5: INPUT is ignored while the reminder is open, so nothing is credited', () => {
    const s = run(ready(), [start]);
    expect(s.reminderOpen).toBe(true);
    expectRejected(s, rep);
    expectRejected(s, { type: 'INPUT', gameId: GAME, input: { type: 'tracking', status: 'lost' }, at: AT });
    const closed = run(s, [closeReminder, rep]);
    expect(task(closed).taskState).toEqual({ done: 1 });
  });

  test('AC-5: closing an already closed reminder is a no-op', () => {
    expectRejected(active(), closeReminder);
  });

  test('AC-5, AC-17: the reminder never blocks «Назад»: Back with the reminder open leaves the task', () => {
    for (const leave of [{ type: 'BACK' }, { type: 'NAV_BACK' }] as const) {
      const s = run(ready(), [start, leave]);
      expect(s.screen.name).toBe('station');
      expect(s.reminderOpen).toBe(false);
      expect(task(s).lifecycle).toBe('interrupted');
    }
  });
});

describe('completion and history', () => {
  test('AC-9: the completing input appends exactly one history entry, idempotent by taskId', () => {
    const done = run(active(2), [rep]);
    expect(task(done).lifecycle).toBe('completed');
    expect(done.history).toHaveLength(1);
    expect(done.history[0]).toMatchObject({ id: task(done).taskId, gameId: GAME, level: 1, completedAt: AT });
    expectRejected(done, rep);
    expectRejected(done, { type: 'COMPLETE', gameId: GAME, taskId: task(done).taskId, at: AT });
  });
});

describe('dialog state and tokens', () => {
  test('AC-17: RESET_REQUEST opens the dialog in app state; DIALOG_CANCEL closes it and consumes the token', () => {
    const s = run(active(1), [{ type: 'RESET_REQUEST', gameId: GAME, token: 'r1' }]);
    expect(s.dialog).toEqual({ kind: 'reset', gameId: GAME, token: 'r1' });
    const cancelled = run(s, [{ type: 'DIALOG_CANCEL', via: 'escape' }]);
    expect(cancelled.dialog).toBeNull();
    expect(cancelled.consumedTokens.has('r1')).toBe(true);
    expect(cancelled.screen).toEqual(s.screen);
    expect(cancelled.games).toBe(s.games);
    expectRejected(cancelled, { type: 'RESET_REQUEST', gameId: GAME, token: 'r1' });
  });

  test('AC-17: browser Back with a dialog open cancels it and keeps the screen; a second Back leaves', () => {
    const s = run(active(1), [{ type: 'REPEAT_REQUEST', gameId: GAME, token: 'p1' }]);
    const back = run(s, [{ type: 'NAV_BACK' }]);
    expect(back.dialog).toBeNull();
    expect(back.screen).toEqual({ name: 'game', gameId: GAME });
    expect(task(back).lifecycle).toBe('active');
    const again = run(back, [{ type: 'NAV_BACK' }]);
    expect(again.screen.name).toBe('station');
  });

  test('AC-17: in-app navigation is ignored while a dialog is open', () => {
    const s = run(active(1), [{ type: 'RESET_REQUEST', gameId: GAME, token: 'r2' }]);
    expectRejected(s, { type: 'BACK' });
    expectRejected(s, { type: 'TO_STATION' });
  });

  test('AC-17: RESET_CONFIRMED applies once per token and closes the dialog', () => {
    const s = run(active(1), [{ type: 'RESET_REQUEST', gameId: GAME, token: 'r3' }]);
    const confirm: AppEvent = { type: 'RESET_CONFIRMED', gameId: GAME, token: 'r3', fresh: fresh() };
    const once = run(s, [confirm]);
    expect(once.dialog).toBeNull();
    expect(task(once).lifecycle).toBe('ready');
    expect(task(once).level).toBe(1);
    expect(once.reminderOpen).toBe(false);
    expectRejected(once, confirm);
  });

  test('AC-17: REPEAT_CONFIRMED restarts the task in ready with the dialog closed', () => {
    const s = run(active(2), [pause, { type: 'REPEAT_REQUEST', gameId: GAME, token: 'p2' }]);
    const confirmed = run(s, [{ type: 'REPEAT_CONFIRMED', gameId: GAME, token: 'p2' }]);
    expect(confirmed.dialog).toBeNull();
    expect(task(confirmed).lifecycle).toBe('ready');
    expect(task(confirmed).taskState).toEqual({ done: 0 });
    expect(confirmed.reminderOpen).toBe(false);
  });
});

// T-920 (b): a confirm dialog covers the field, so an `action` behind it is not credited; lost tracking still pauses (constitution I).
describe('input while a confirm dialog is open (T-920)', () => {
  const lost: AppEvent = {
    type: 'INPUT',
    gameId: GAME,
    input: { type: 'tracking', status: 'lost' },
    at: AT,
  };
  const cancel: AppEvent = { type: 'DIALOG_CANCEL', via: 'button' };
  const dialogs = [
    ['repeat', { type: 'REPEAT_REQUEST', gameId: GAME, token: 'd1' }],
    ['reset', { type: 'RESET_REQUEST', gameId: GAME, token: 'd1' }],
  ] as const;

  test.each(dialogs)(
    'AC-6: an action behind the open %s dialog changes nothing: progress, lifecycle, history',
    (kind, request) => {
      const s = run(active(1), [request]);
      expect(s.dialog?.kind).toBe(kind);
      const after = run(s, [rep]);
      expect.soft(task(after).progress.done, 'progress').toBe(1);
      expect.soft(task(after).lifecycle, 'lifecycle').toBe('active');
      expect(after, 'the event is rejected, so nothing is saved').toBe(s);
    },
  );

  test.each(dialogs)(
    'AC-6: actions behind the open %s dialog never complete the task or add a history entry',
    (_kind, request) => {
      const after = run(active(2), [request, rep, rep, rep]);
      expect.soft(task(after).lifecycle, 'lifecycle').toBe('active');
      expect.soft(task(after).progress.done, 'progress').toBe(2);
      expect(after.history, 'history').toEqual([]);
    },
  );

  test.each(dialogs)(
    'AC-6: lost tracking behind the open %s dialog still pauses, keeping the progress and the dialog',
    (_kind, request) => {
      const s = run(active(1), [request]);
      const after = run(s, [lost]);
      expect(task(after).lifecycle).toBe('paused');
      expect(task(after).progress.done).toBe(1);
      expect(after.dialog).toEqual(s.dialog);
      expect(after.history).toEqual([]);
    },
  );

  test.each(dialogs)(
    'AC-6: after the %s dialog is cancelled only new actions count, and completion adds one history entry',
    (_kind, request) => {
      const cancelled = run(active(1), [request, rep, cancel]);
      expect(cancelled.dialog).toBeNull();
      expect(task(cancelled).progress.done, 'the action behind the dialog is not credited').toBe(1);
      const next = run(cancelled, [rep]);
      expect(task(next).progress.done).toBe(2);
      expect(task(next).lifecycle).toBe('active');
      const done = run(next, [rep]);
      expect(task(done).lifecycle).toBe('completed');
      expect(done.history).toHaveLength(1);
    },
  );

  test('AC-6: the repeat dialog can still be confirmed after enough ignored actions to finish the task', () => {
    const s = run(active(0), [{ type: 'REPEAT_REQUEST', gameId: GAME, token: 'd2' }, rep, rep, rep]);
    const confirmed = run(s, [{ type: 'REPEAT_CONFIRMED', gameId: GAME, token: 'd2' }]);
    expect(confirmed.dialog, 'the dialog is not stuck').toBeNull();
    expect(task(confirmed).lifecycle).toBe('ready');
    expect(task(confirmed).taskState).toEqual({ done: 0 });
    expect(confirmed.history).toEqual([]);
  });
});

describe('HYDRATE', () => {
  function storedWith(lifecycle: ActiveTask['lifecycle']): GameRecord {
    const record = task(active(1));
    const game = active(1).games[GAME];
    if (game === undefined) throw new Error('no game');
    return { ...game, activeTask: { ...record, lifecycle } };
  }

  test('AC-9: HYDRATE restores an active task as paused, keeping its progress, and shows the station', () => {
    const record = storedWith('active');
    const s = run(initialAppState(), [
      { type: 'HYDRATE', games: { [GAME]: record }, history: [], app: initialAppState().app },
    ]);
    expect(s.screen.name).toBe('station');
    expect(task(s).lifecycle).toBe('paused');
    expect(task(s).taskId).toBe(record.activeTask?.taskId);
    expect(task(s).taskState).toEqual({ done: 1 });
    expect(s.reminderOpen).toBe(false);
  });

  test('AC-9: HYDRATE keeps other lifecycle states, history and the app record as stored', () => {
    const record = storedWith('interrupted');
    const done = run(active(2), [rep]);
    const app = { v: 1, key: 'app', reducedMotionOverride: true, lastActiveGameId: GAME } as const;
    const s = run(initialAppState(), [
      { type: 'HYDRATE', games: { [GAME]: record }, history: done.history, app },
    ]);
    expect(task(s).lifecycle).toBe('interrupted');
    expect(s.history).toEqual(done.history);
    expect(s.app).toEqual(app);
  });

  test('AC-9: a restored paused task opens on the pause screen with the same task', () => {
    const record = storedWith('active');
    const s = run(initialAppState(), [
      { type: 'HYDRATE', games: { [GAME]: record }, history: [], app: initialAppState().app },
      open(),
    ]);
    expect(s.screen).toEqual({ name: 'game', gameId: GAME });
    expect(task(s).lifecycle).toBe('paused');
    expect(task(s).taskId).toBe(record.activeTask?.taskId);
  });

  test('AC-9: dialog state and session flags are not restored by HYDRATE', () => {
    const s = run(active(1), [{ type: 'RESET_REQUEST', gameId: GAME, token: 'h1' }]);
    const hydrated = run(s, [{ type: 'HYDRATE', games: {}, history: [], app: initialAppState().app }]);
    expect(hydrated.dialog).toBeNull();
    expect(hydrated.reminderOpen).toBe(false);
  });
});

describe('notices', () => {
  test('AC-10: a notice is shown, dismissed, and not shown again in the same session', () => {
    const shown = run(initialAppState(), [{ type: 'NOTICE', kind: 'write-failed' }]);
    expect(shown.notices.visible).toEqual(['write-failed']);
    expectRejected(shown, { type: 'NOTICE', kind: 'write-failed' });

    const dismissed = run(shown, [{ type: 'NOTICE_DISMISS', kind: 'write-failed' }]);
    expect(dismissed.notices.visible).toEqual([]);
    expect([...dismissed.notices.dismissed]).toEqual(['write-failed']);
    expectRejected(dismissed, { type: 'NOTICE', kind: 'write-failed' });
    expectRejected(dismissed, { type: 'NOTICE_DISMISS', kind: 'write-failed' });
  });

  test('AC-10: different notice kinds are independent and the app stays usable', () => {
    const s = run(initialAppState(), [
      { type: 'NOTICE', kind: 'read-failed' },
      { type: 'NOTICE', kind: 'storage-unavailable' },
      { type: 'NOTICE_DISMISS', kind: 'read-failed' },
      open(),
    ]);
    expect(s.notices.visible).toEqual(['storage-unavailable']);
    expect(s.screen.name).toBe('game');
  });

  test('AC-10: notices are session-only and survive HYDRATE', () => {
    const s = run(initialAppState(), [
      { type: 'NOTICE', kind: 'read-failed' },
      { type: 'HYDRATE', games: {}, history: [], app: initialAppState().app },
    ]);
    expect(s.notices.visible).toEqual(['read-failed']);
  });
});

describe('persistence boundary', () => {
  test('AC-9: rejected events and session-only changes derive no PersistOps', () => {
    const s = active(1);
    expect(derivePersistOps(s, appReducer(s, closeReminder, modules), AT)).toEqual([]);
    expect(derivePersistOps(s, appReducer(s, { type: 'NOTICE', kind: 'write-failed' }, modules), AT)).toEqual(
      [],
    );
    const dialog = appReducer(s, { type: 'RESET_REQUEST', gameId: GAME, token: 'z1' }, modules);
    expect(derivePersistOps(s, dialog, AT)).toEqual([]);
  });
});

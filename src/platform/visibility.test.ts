// AC-7: hiding or minimising the app during an active task pauses it (plan "Key mechanisms" → Hide/minimise;
// contracts/game-module.md row PAUSE('hidden')). `visibilitychange` → hidden and `pagehide` dispatch PAUSE('hidden') only while
// the shown task is active, and every hide asks for a flush so the transition and its write are committed before the page freezes.
import { describe, expect, test } from 'vitest';

import {
  appReducer,
  initialAppState,
  lifecycleStep,
  type AppEvent,
  type AppState,
  type Modules,
} from '../domain/app-state';
import { makeDoubleModule } from '../domain/testing/doubles';
import { hiddenEvent, installVisibility } from './visibility';

const modules: Modules = { plata: lifecycleStep(makeDoubleModule()) };

function run(events: readonly AppEvent[]): AppState {
  return events.reduce((state, event) => appReducer(state, event, modules), initialAppState());
}

const openEvent: AppEvent = {
  type: 'OPEN',
  gameId: 'plata',
  moduleId: 'plata',
  fresh: { taskId: 'task-1', seed: 7 },
};
const startEvent: AppEvent = { type: 'START', gameId: 'plata' };
const pauseEvent: AppEvent = { type: 'PAUSE', gameId: 'plata', reason: 'player' };

const station = run([]);
const ready = run([openEvent]);
const active = run([openEvent, startEvent]);
const paused = run([openEvent, startEvent, pauseEvent]);

describe('hiddenEvent', () => {
  test("AC-7: an active task on the frame → PAUSE('hidden')", () => {
    expect(active.games.plata?.activeTask?.lifecycle).toBe('active');
    expect(hiddenEvent(active)).toEqual({ type: 'PAUSE', gameId: 'plata', reason: 'hidden' });
  });

  test.each([
    ['station', station],
    ['ready', ready],
    ['paused', paused],
  ])('AC-7: nothing to pause on %s', (_name, state) => {
    expect(hiddenEvent(state)).toBeNull();
  });
});

function setup(initial: AppState, visibilityState: 'visible' | 'hidden' = 'hidden') {
  const doc = Object.assign(new EventTarget(), { visibilityState });
  const win = new EventTarget();
  let state = initial;
  const dispatched: AppEvent[] = [];
  let flushes = 0;
  const dispose = installVisibility({
    doc,
    win,
    getState: () => state,
    dispatch: (event) => {
      dispatched.push(event);
      state = appReducer(state, event, modules);
    },
    flush: (apply) => {
      flushes += 1;
      apply();
    },
  });
  return { doc, win, dispatched, flushes: () => flushes, dispose };
}

describe('installVisibility', () => {
  test("AC-7: visibilitychange → hidden during an active task dispatches PAUSE('hidden') inside a flush", () => {
    const s = setup(active);
    s.doc.dispatchEvent(new Event('visibilitychange'));
    expect(s.dispatched).toEqual([{ type: 'PAUSE', gameId: 'plata', reason: 'hidden' }]);
    expect(s.flushes()).toBe(1);
  });

  test("AC-7: pagehide during an active task dispatches PAUSE('hidden'); a following hide dispatches nothing more", () => {
    const s = setup(active);
    s.win.dispatchEvent(new Event('pagehide'));
    s.doc.dispatchEvent(new Event('visibilitychange'));
    expect(s.dispatched).toEqual([{ type: 'PAUSE', gameId: 'plata', reason: 'hidden' }]);
    expect(s.flushes()).toBe(2);
  });

  test('AC-7: becoming visible dispatches nothing and requests no flush', () => {
    const s = setup(active, 'visible');
    s.doc.dispatchEvent(new Event('visibilitychange'));
    expect(s.dispatched).toEqual([]);
    expect(s.flushes()).toBe(0);
  });

  test.each([
    ['station', station],
    ['ready', ready],
    ['paused', paused],
  ])('AC-7: hiding on %s dispatches nothing but still requests a flush', (_name, state) => {
    const s = setup(state);
    s.doc.dispatchEvent(new Event('visibilitychange'));
    expect(s.dispatched).toEqual([]);
    expect(s.flushes()).toBe(1);
  });

  test('AC-7: after dispose hides are ignored', () => {
    const s = setup(active);
    s.dispose();
    s.doc.dispatchEvent(new Event('visibilitychange'));
    s.win.dispatchEvent(new Event('pagehide'));
    expect(s.dispatched).toEqual([]);
    expect(s.flushes()).toBe(0);
  });
});

// AC-7, AC-8: browser/system Back mirrors the in-app «Назад» (ADR 0009; plan "Key mechanisms" → Browser/system Back).
// `navOps` is the pure diff of the previous and next screen; `createNavHistory` applies it to a History, turns an unexpected
// `popstate` into `NAV_BACK`, re-pushes the screen entry when Back only cancelled a dialog and never passes a URL argument.
import { describe, expect, test } from 'vitest';

import type { AppEvent, Screen } from '../domain/app-state';
import { createNavHistory, navOps, type HistoryLike, type NavOp } from './nav-history';

const station: Screen = { name: 'station', gameId: null };
const room: Screen = { name: 'room', gameId: 'plata' };
const game: Screen = { name: 'game', gameId: 'plata' };
const otherGame: Screen = { name: 'game', gameId: 'pult' };
const history_: Screen = { name: 'history', gameId: null };
const settings: Screen = { name: 'settings', gameId: null };

describe('navOps', () => {
  test.each<[string, Screen, Screen, NavOp]>([
    ['station → room', station, room, 'push'],
    ['station → game', station, game, 'push'],
    ['station → history', station, history_, 'push'],
    ['station → settings', station, settings, 'push'],
    ['room → game', room, game, 'replace'],
    ['game → other game', game, otherGame, 'replace'],
    ['room → station', room, station, 'back'],
    ['game → station', game, station, 'back'],
    ['history → station', history_, station, 'back'],
    ['settings → station', settings, station, 'back'],
    ['station → station', station, station, 'none'],
    ['game → same game', game, { name: 'game', gameId: 'plata' }, 'none'],
  ])('AC-7: %s → %s', (_name, prev, next, op) => {
    expect(navOps(prev, next)).toBe(op);
  });
});

type Call = readonly ['push' | 'replace', readonly unknown[]] | readonly ['back'];

/** A History stand-in: a stack of entries, `back()` queues a pop that the test delivers with `deliver()`. */
function fakeHistory(initialState: unknown = null) {
  const entries: unknown[] = [{ foreign: true }, initialState];
  let index = 1;
  const calls: Call[] = [];
  const pendingPops: number[] = [];
  const history: HistoryLike = {
    get state() {
      return entries[index];
    },
    pushState(...args: unknown[]) {
      calls.push(['push', args]);
      entries.splice(index + 1);
      entries.push(args[0]);
      index += 1;
    },
    replaceState(...args: unknown[]) {
      calls.push(['replace', args]);
      entries[index] = args[0];
    },
    back() {
      calls.push(['back']);
      pendingPops.push(-1);
    },
  };
  const target = new EventTarget();
  const pop = (state: unknown): void => {
    const event = new Event('popstate') as Event & { state: unknown };
    Object.defineProperty(event, 'state', { value: state });
    target.dispatchEvent(event);
  };
  return {
    history,
    target,
    calls,
    entries: () => entries.slice(0, index + 1),
    /** Delivers the traversal queued by `back()`. */
    deliver(): void {
      const delta = pendingPops.shift();
      if (delta === undefined) throw new Error('no pending back()');
      index += delta;
      pop(entries[index]);
    },
    /** The user presses Back. */
    userBack(): void {
      index -= 1;
      pop(entries[index]);
    },
    /** The user presses Forward. */
    userForward(): void {
      index += 1;
      pop(entries[index]);
    },
  };
}

function setup(initialState: unknown = null) {
  const fake = fakeHistory(initialState);
  const events: AppEvent[] = [];
  const nav = createNavHistory({ history: fake.history, target: fake.target });
  nav.connect((event) => events.push(event), station);
  return { fake, events, nav };
}

describe('createNavHistory', () => {
  test('AC-7: boot makes the current entry the base entry (depth 0) without a URL argument', () => {
    const { fake } = setup(null);
    expect(fake.calls).toEqual([['replace', [{ km: 1, depth: 0 }, '']]]);
  });

  test('AC-7: boot on a screen entry (reload) goes back once and swallows that popstate', () => {
    const fake = fakeHistory({ km: 1, depth: 1 });
    const events: AppEvent[] = [];
    const nav = createNavHistory({ history: fake.history, target: fake.target });
    nav.connect((event) => events.push(event), station);
    expect(fake.calls).toEqual([['back']]);
    fake.deliver();
    expect(events).toEqual([]);
  });

  test('AC-7: station → screen pushes one entry, screen → screen replaces, both without a URL argument', () => {
    const { fake, nav } = setup();
    fake.calls.length = 0;
    nav.sync(station, room);
    nav.sync(room, game);
    expect(fake.calls).toEqual([
      ['push', [{ km: 1, depth: 1 }, '']],
      ['replace', [{ km: 1, depth: 1 }, '']],
    ]);
    for (const call of fake.calls) expect(call[1]).toHaveLength(2);
  });

  test('AC-7: an in-app return to the station calls history.back() and swallows the resulting popstate', () => {
    const { fake, events, nav } = setup();
    nav.sync(station, settings);
    fake.calls.length = 0;
    nav.sync(settings, station);
    expect(fake.calls).toEqual([['back']]);
    fake.deliver();
    expect(events).toEqual([]);
  });

  test('AC-7: browser Back from a screen dispatches NAV_BACK, and the following sync does not go back again', () => {
    const { fake, events, nav } = setup();
    nav.sync(station, game);
    fake.calls.length = 0;
    fake.userBack();
    expect(events).toEqual([{ type: 'NAV_BACK' }]);
    nav.sync(game, station);
    expect(fake.calls).toEqual([]);
  });

  test('AC-8: Back with a dialog open (screen kept) re-pushes the screen entry so the next Back acts as «Назад»', () => {
    const { fake, events, nav } = setup();
    nav.sync(station, game);
    fake.calls.length = 0;
    fake.userBack();
    expect(events).toEqual([{ type: 'NAV_BACK' }]);
    // The reducer cancelled the dialog: the screen stays the game frame.
    nav.sync(game, game);
    expect(fake.calls).toEqual([['push', [{ km: 1, depth: 1 }, '']]]);
    fake.userBack();
    expect(events).toEqual([{ type: 'NAV_BACK' }, { type: 'NAV_BACK' }]);
  });

  test('AC-7: Forward onto a screen entry while on the station is swallowed with history.back()', () => {
    const { fake, events, nav } = setup();
    nav.sync(station, history_);
    fake.userBack();
    nav.sync(history_, station);
    fake.calls.length = 0;
    events.length = 0;
    fake.userForward();
    expect(events).toEqual([]);
    expect(fake.calls).toEqual([['back']]);
    fake.deliver();
    expect(events).toEqual([]);
  });

  test('AC-7: connect on a station after a remount returns the history to the base entry', () => {
    const { fake, nav } = setup();
    nav.sync(station, room);
    nav.disconnect();
    fake.calls.length = 0;
    const events: AppEvent[] = [];
    nav.connect((event) => events.push(event), station);
    expect(fake.calls).toEqual([['back']]);
    fake.deliver();
    expect(events).toEqual([]);
  });

  test('AC-7: after disconnect a popstate dispatches nothing', () => {
    const { fake, events, nav } = setup();
    nav.sync(station, room);
    nav.disconnect();
    fake.userBack();
    expect(events).toEqual([]);
  });
});

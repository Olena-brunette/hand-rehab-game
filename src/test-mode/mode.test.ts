// AC-14 (ADR 0008, contracts/rehab-test-api.md "Activation"): test mode only in the dev build with `?input=sim`, decided once at
// boot and never persisted; SimInputSource (contracts/input-source.md) delivers events synchronously in emission order.
import { afterEach, describe, expect, test, vi } from 'vitest';

import type { InputEvent } from '../platform/input/input-source';
import { createSimInputSource } from '../platform/input/sim-source';
import { dbNameFor, detectMode } from './mode';

describe('detectMode', () => {
  test('AC-14: sim only when the build is DEV and the query has input=sim', () => {
    expect(detectMode({ dev: true, search: '?input=sim' })).toBe('sim');
    expect(detectMode({ dev: true, search: '?foo=1&input=sim' })).toBe('sim');
    expect(detectMode({ dev: true, search: 'input=sim' })).toBe('sim');
  });

  test('AC-14: production build never enters sim mode, even with input=sim', () => {
    expect(detectMode({ dev: false, search: '?input=sim' })).toBe('normal');
  });

  test('AC-14: without the switch (or with another value) the mode is normal', () => {
    expect(detectMode({ dev: true, search: '' })).toBe('normal');
    expect(detectMode({ dev: true, search: '?input=camera' })).toBe('normal');
    expect(detectMode({ dev: true, search: '?input=SIM' })).toBe('normal');
    expect(detectMode({ dev: true, search: '?inputs=sim' })).toBe('normal');
    expect(detectMode({ dev: true, search: '?input=' })).toBe('normal');
  });

  test('AC-14: sim data lives in a separate database', () => {
    expect(dbNameFor('normal')).toBe('kosmichna-maisternia');
    expect(dbNameFor('sim')).toBe('kosmichna-maisternia-sim');
  });

  describe('never persisted', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    test('AC-14: nothing is written to localStorage, sessionStorage or cookies', () => {
      const writes: string[] = [];
      const storage = (name: string): Storage =>
        new Proxy({} as Storage, {
          get: (_t, prop) => {
            writes.push(`${name}.${String(prop)}`);
            return () => null;
          },
          set: (_t, prop) => {
            writes.push(`${name}.${String(prop)}=`);
            return true;
          },
        });
      const doc = {};
      Object.defineProperty(doc, 'cookie', {
        get: () => {
          writes.push('document.cookie(read)');
          return '';
        },
        set: () => {
          writes.push('document.cookie=');
        },
      });
      vi.stubGlobal('localStorage', storage('localStorage'));
      vi.stubGlobal('sessionStorage', storage('sessionStorage'));
      vi.stubGlobal('document', doc);

      expect(detectMode({ dev: true, search: '?input=sim' })).toBe('sim');
      expect(detectMode({ dev: true, search: '' })).toBe('normal');
      expect(writes).toEqual([]);
    });
  });
});

describe('SimInputSource', () => {
  test('AC-14: kind is sim and tracking starts ok', () => {
    const source = createSimInputSource();
    expect(source.kind).toBe('sim');
    expect(source.status).toBe('ok');
  });

  test('AC-14: emits events synchronously to every listener in emission order', () => {
    const source = createSimInputSource();
    const a: InputEvent[] = [];
    const b: InputEvent[] = [];
    source.subscribe((e) => a.push(e));
    source.subscribe((e) => b.push(e));
    const events: InputEvent[] = [
      { type: 'action', name: 'step' },
      { type: 'tracking', status: 'lost' },
      { type: 'action', name: 'step', payload: { n: 2 } },
      { type: 'tracking', status: 'ok' },
    ];
    for (const e of events) source.emit(e);
    expect(a).toEqual(events);
    expect(b).toEqual(events);
  });

  test('AC-14: tracking events update status', () => {
    const source = createSimInputSource();
    source.emit({ type: 'tracking', status: 'lost' });
    expect(source.status).toBe('lost');
    source.emit({ type: 'action', name: 'step' });
    expect(source.status).toBe('lost');
    source.emit({ type: 'tracking', status: 'ok' });
    expect(source.status).toBe('ok');
  });

  test('AC-14: unsubscribe stops delivery to that listener only', () => {
    const source = createSimInputSource();
    const a: InputEvent[] = [];
    const b: InputEvent[] = [];
    const off = source.subscribe((e) => a.push(e));
    source.subscribe((e) => b.push(e));
    source.emit({ type: 'action', name: 'one' });
    off();
    off();
    source.emit({ type: 'action', name: 'two' });
    expect(a).toEqual([{ type: 'action', name: 'one' }]);
    expect(b).toEqual([
      { type: 'action', name: 'one' },
      { type: 'action', name: 'two' },
    ]);
  });

  test('AC-14: start and stop are idempotent', async () => {
    const source = createSimInputSource();
    await source.start();
    await source.start();
    source.stop();
    source.stop();
    const seen: InputEvent[] = [];
    source.subscribe((e) => seen.push(e));
    source.emit({ type: 'action', name: 'step' });
    expect(seen).toEqual([{ type: 'action', name: 'step' }]);
  });
});

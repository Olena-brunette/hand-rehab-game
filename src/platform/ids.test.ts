// AC-6, AC-8: unique task ids and fresh seeds underpin idempotency by `taskId` and the new variant after a reset
// (data-model.md "Identifiers": TaskId = 22-char base64url from 16 random bytes; Seed = integer 0 … 2^32-1).
import { afterEach, describe, expect, test, vi } from 'vitest';

import { newTaskId } from './ids';
import { newSeed } from './seed';

const BASE64URL_22 = /^[A-Za-z0-9_-]{22}$/;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('newTaskId', () => {
  test('AC-6: is a 22-char base64url string that decodes to 16 bytes', () => {
    const id = newTaskId();
    expect(id).toMatch(BASE64URL_22);
    expect(atob(`${id.replaceAll('-', '+').replaceAll('_', '/')}==`)).toHaveLength(16);
  });

  test('AC-6: draws 16 bytes from crypto.getRandomValues', () => {
    const spy = vi.spyOn(globalThis.crypto, 'getRandomValues');
    newTaskId();
    expect(spy).toHaveBeenCalledTimes(1);
    const [array] = spy.mock.calls[0] as [ArrayBufferView];
    expect(array.byteLength).toBe(16);
  });

  test('AC-6: is unique over 10k samples', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 10_000; i++) ids.add(newTaskId());
    expect(ids.size).toBe(10_000);
  });
});

describe('newSeed', () => {
  test('AC-8: is an integer in 0 … 2^32-1', () => {
    for (let i = 0; i < 1_000; i++) {
      const seed = newSeed();
      expect(Number.isInteger(seed)).toBe(true);
      expect(seed).toBeGreaterThanOrEqual(0);
      expect(seed).toBeLessThanOrEqual(2 ** 32 - 1);
    }
  });

  test('AC-8: draws from crypto.getRandomValues and covers the full 32-bit range', () => {
    const spy = vi
      .spyOn(globalThis.crypto, 'getRandomValues')
      .mockImplementation(<T extends ArrayBufferView | null>(array: T): T => {
        if (array) new Uint8Array(array.buffer, array.byteOffset, array.byteLength).fill(0xff);
        return array;
      });
    expect(newSeed()).toBe(2 ** 32 - 1);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  test('AC-8: successive seeds differ (a reset yields a new variant)', () => {
    const seeds = new Set<number>();
    for (let i = 0; i < 1_000; i++) seeds.add(newSeed());
    expect(seeds.size).toBeGreaterThan(990);
  });
});

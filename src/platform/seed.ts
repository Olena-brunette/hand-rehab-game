// Seeds (data-model.md "Identifiers"): an integer 0 … 2^32-1 from `crypto.getRandomValues`, passed into the pure generator.
import type { Seed } from '../domain/ids';

/** A fresh seed (AC-8: a reset yields a new variant). */
export function newSeed(): Seed {
  const word = new Uint32Array(1);
  crypto.getRandomValues(word);
  return word[0] ?? 0;
}

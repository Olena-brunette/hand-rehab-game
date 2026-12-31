// Domain identifiers (data-model.md "Identifiers"). Pure types plus the fixed station order.
import type { MessageParams } from '../i18n/t';
import type { MessageKey } from '../i18n/uk';

/** The five games in station order (Плата first, AC-2). */
export const GAME_IDS = ['plata', 'pult', 'energokontakty', 'manipuliator', 'vantazhnyi'] as const;
export type GameId = (typeof GAME_IDS)[number];

/** `'check'` is the test-only check module (A-1), registered only in test mode. */
export type ModuleId = GameId | 'check';

/** 22-char base64url from 16 random bytes; unique per generated task instance and the history entry id. */
export type TaskId = string;

/** Integer `0 … 2^32-1`, produced by the platform and passed into the pure generator. */
export type Seed = number;

export type LifecycleState = 'ready' | 'active' | 'paused' | 'completed' | 'interrupted';

/** Defined by each game's own spec; 000 defines no movements. */
export type MovementId = string;

/** User-visible text is always a dictionary reference (AC-1). */
export interface MessageRef {
  readonly key: MessageKey;
  readonly params?: MessageParams;
}

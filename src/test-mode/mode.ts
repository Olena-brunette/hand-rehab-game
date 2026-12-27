// Test-mode detection (ADR 0008, contracts/rehab-test-api.md "Activation", AC-14). The mode is decided once at boot from the
// build flag and the URL query and is never stored: no localStorage, sessionStorage, cookies or IndexedDB.

export type AppMode = 'normal' | 'sim';

export interface ModeInput {
  /** `import.meta.env.DEV` at the call site. */
  readonly dev: boolean;
  /** `location.search` at page load. */
  readonly search: string;
}

/** `'sim'` only when both the build is DEV and the query has exactly `input=sim`. */
export function detectMode({ dev, search }: ModeInput): AppMode {
  if (!dev) return 'normal';
  return new URLSearchParams(search).get('input') === 'sim' ? 'sim' : 'normal';
}

const DB_NAMES: Readonly<Record<AppMode, string>> = {
  normal: 'kosmichna-maisternia',
  sim: 'kosmichna-maisternia-sim',
};

/** IndexedDB name per mode (data-model.md "Databases"): test-mode data never mixes with the player's. */
export function dbNameFor(mode: AppMode): string {
  return DB_NAMES[mode];
}

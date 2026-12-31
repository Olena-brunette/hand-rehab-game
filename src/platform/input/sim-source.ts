// SimInputSource (contracts/input-source.md): emits events given by unit tests or `window.__rehabTest` (ADR 0008).
// Holds no resources, so `start`/`stop` are no-ops; nothing is stored anywhere.
import type { InputEvent, SimInputSource, TrackingStatus } from './input-source';

export function createSimInputSource(): SimInputSource {
  const listeners = new Set<(e: InputEvent) => void>();
  let status: TrackingStatus = 'ok';

  return {
    kind: 'sim',
    get status() {
      return status;
    },
    subscribe(listener) {
      // Wrap so the same function subscribed twice gets two independent subscriptions.
      const entry = (e: InputEvent): void => {
        listener(e);
      };
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },
    start() {
      return Promise.resolve();
    },
    stop() {
      // Nothing to release.
    },
    emit(e) {
      if (e.type === 'tracking') status = e.status;
      // Snapshot: listeners added or removed during delivery affect only later events.
      for (const listener of [...listeners]) listener(e);
    },
  };
}

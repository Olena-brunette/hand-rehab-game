// Contract: specs/000-project-setup/contracts/input-source.md (v1). Every game module receives input only through this interface,
// so tests and test mode can swap the source.

export type InputSourceKind = 'pointer' | 'sim' | 'camera'; // 'camera' implemented in S3
export type TrackingStatus = 'ok' | 'lost';

/** Discrete, game-agnostic input event. Games interpret `name`; the frame interprets only `tracking`. */
export type InputEvent =
  | { type: 'action'; name: string; payload?: Readonly<Record<string, unknown>> }
  | { type: 'tracking'; status: TrackingStatus };

export interface InputSource {
  readonly kind: InputSourceKind;
  /** Current tracking status; touch/pointer sources are always 'ok'. */
  readonly status: TrackingStatus;
  /** Returns an unsubscribe function. Listeners are called synchronously in emission order. */
  subscribe(listener: (e: InputEvent) => void): () => void;
  /** Acquire resources (camera in S3). Idempotent. */
  start(): Promise<void>;
  /** Release resources; called on pause, leave, hide (constitution III). Idempotent. */
  stop(): void;
}

/** Test-mode / unit-test source. Exists only in tests and in the dev build with ?input=sim. */
export interface SimInputSource extends InputSource {
  readonly kind: 'sim';
  emit(e: InputEvent): void;
}

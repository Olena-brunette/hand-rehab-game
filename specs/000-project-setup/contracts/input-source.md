# Contract: InputSource (v1)

Module: `src/platform/input/input-source.ts`. Every game module receives input only through this interface, so tests and test mode can
swap the source (src: .claude/rules/code-and-tests.md; SW#5 "camera adapter separated, MockLandmarkSource only in tests/marked dev mode").

```ts
export type InputSourceKind = 'pointer' | 'sim' | 'camera'; // 'camera' implemented in S3
export type TrackingStatus = 'ok' | 'lost';

/** Discrete, game-agnostic input event. Games interpret `name`; the frame interprets only `tracking`. */
export type InputEvent =
  | { type: 'action'; name: string; payload?: Readonly<Record<string, unknown>> } // e.g. { type:'action', name:'step' } for the check task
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
```

Rules
- Pointer/keyboard input in 000 is ordinary buttons inside the field (`<button>`), which the field translates into `action` events through
  the same path as sim events — so a click and `__rehabTest.input({ type:'action', name:'step' })` produce identical domain events.
- Frame behaviour on `{ type:'tracking', status:'lost' }` while `active`: dispatch `PAUSE` (reason `input-lost`); nothing is credited while
  lost (constitution I). `status:'ok'` does **not** auto-resume; the player resumes.
- Events are ignored unless the lifecycle is `active` and the reminder is closed.
- While a confirm dialog (repeat or reset) is open, `action` events are ignored: nothing is credited behind it and the task cannot complete.
  `tracking` events are the exception: `lost` still pauses the task, and the dialog stays open (T-920).
- `setPose` / `gesture` (camera) extend this contract in S3 as new `InputEvent` variants; existing variants never change.

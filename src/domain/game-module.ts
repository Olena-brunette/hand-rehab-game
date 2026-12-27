// The GameModule contract (FR-11, contracts/game-module.md v1): what a game supplies to the common frame.
// Pure types only; `React.ComponentType` is a type reference to the React UMD namespace and emits no import.
import type { GameId, MessageRef, ModuleId, MovementId, Seed } from './ids';

export type TrackingStatus = 'ok' | 'lost';

/** Discrete, game-agnostic input event (contracts/input-source.md). Games interpret `name`; the frame only `tracking`. */
export type InputEvent =
  | { readonly type: 'action'; readonly name: string; readonly payload?: Readonly<Record<string, unknown>> }
  | { readonly type: 'tracking'; readonly status: TrackingStatus };

/** 0 <= done <= total, total >= 1, bounded (constitution I). */
export interface Progress {
  readonly done: number;
  readonly total: number;
}

export interface EaseHook<Settings> {
  available(level: number, settings: Settings): boolean;
  apply(level: number, settings: Settings): { level: number; settings: Settings };
  /** true iff `after` is not harder than `before` on every difficulty dimension the module has. */
  notHarder(before: Settings, after: Settings): boolean;
}

export interface SkipHook<C, S, Settings> {
  available(challenge: C, state: S, settings: Settings): boolean;
}

export interface FieldProps<C, S> {
  readonly challenge: C;
  readonly state: S;
  readonly reducedMotion: boolean;
  readonly disabled: boolean;
  onInput(e: InputEvent): void;
}

export interface GameModule<C, S, Settings> {
  readonly id: ModuleId;
  /** Integer >= 1; bumped on any change that alters output for the same inputs. */
  readonly generatorVersion: number;
  /** Mode name shown in the frame (AC-4). */
  readonly nameKey: MessageRef;

  /** Pure, deterministic, total; never throws or hangs (bounded retries, then a valid fallback template).
   *  Never returns a challenge that needs a movement in `disabledMovements(settings)`. */
  generate(gameId: GameId, level: number, seed: Seed, settings: Settings, generatorVersion: number): C;
  /** MUST return false if the challenge requires any movement in `disabledMovements(settings)`. */
  validate(challenge: C, settings: Settings): boolean;
  movementsOf(challenge: C): ReadonlyArray<MovementId>;
  disabledMovements(settings: Settings): ReadonlySet<MovementId>;
  /** Runtime guards for restoring persisted JSON (A-4). */
  isChallenge(x: unknown): x is C;
  isTaskState(x: unknown, challenge: C): x is S;

  initialTaskState(challenge: C): S;
  /** Pure reducer for one input event; ignores events that do not apply. */
  reduce(challenge: C, state: S, input: InputEvent): S;
  progress(challenge: C, state: S): Progress;
  isComplete(challenge: C, state: S): boolean;
  /** Short task text (AC-4). */
  taskText(challenge: C, state: S): MessageRef;

  readonly defaultSettings: Settings;
  /** False for settings that leave no permitted movement. */
  isSettings(x: unknown): x is Settings;

  /** Optional hooks, shown by the frame only if present and available (FR-11, constitution I). */
  readonly skip?: SkipHook<C, S, Settings>;
  readonly ease?: EaseHook<Settings>;

  readonly Field: React.ComponentType<FieldProps<C, S>>;
}

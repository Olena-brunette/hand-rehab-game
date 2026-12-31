// The frame's ease acceptance rule (AC-4, FR-11; contracts/game-module.md "Rule: easing is never harder", rules 1–4).
// Pure: a rejected result returns the same target object (nothing changes, nothing is written) and the log line
// `[rehab] ease rejected <gameId>` as data; the caller writes it through `src/platform/log.ts`.
import type { GameModule } from './game-module';
import type { GameId, Seed } from './ids';

/** The part of a game record easing works on. */
export interface EaseTarget<Settings> {
  readonly gameId: GameId;
  readonly level: number;
  readonly seed: Seed;
  readonly settings: Settings;
}

/** Which rule refused the result: no/unavailable hook, rule 1, rule 2 (`settings`, `movements`), rule 3, rule 4. */
export type EaseRejection = 'unavailable' | 'level' | 'settings' | 'movements' | 'harder' | 'total';

export type EaseOutcome<Settings> =
  | {
      readonly accepted: true;
      readonly changed: true;
      readonly target: EaseTarget<Settings>;
      readonly reason?: undefined;
      readonly log?: undefined;
    }
  | {
      readonly accepted: false;
      readonly changed: false;
      /** The very object passed in. */
      readonly target: EaseTarget<Settings>;
      readonly reason: EaseRejection;
      readonly log?: string;
    };

function totalFor<C, S, Settings>(
  module: GameModule<C, S, Settings>,
  gameId: GameId,
  level: number,
  seed: Seed,
  settings: Settings,
): number {
  const challenge = module.generate(gameId, level, seed, settings, module.generatorVersion);
  return module.progress(challenge, module.initialTaskState(challenge)).total;
}

/** Applies the module's ease hook and accepts the result only if it is never harder (rules 1–4). */
export function acceptEase<C, S, Settings>(
  module: GameModule<C, S, Settings>,
  before: EaseTarget<Settings>,
): EaseOutcome<Settings> {
  const ease = module.ease;
  if (ease === undefined || !ease.available(before.level, before.settings))
    return { accepted: false, changed: false, target: before, reason: 'unavailable' };

  const reject = (reason: EaseRejection): EaseOutcome<Settings> => ({
    accepted: false,
    changed: false,
    target: before,
    reason,
    log: `[rehab] ease rejected ${before.gameId}`,
  });

  const after = ease.apply(before.level, before.settings);
  if (!Number.isInteger(after.level) || after.level < 1 || after.level > before.level) return reject('level');
  if (!module.isSettings(after.settings)) return reject('settings');
  const kept = module.disabledMovements(after.settings);
  for (const movement of module.disabledMovements(before.settings))
    if (!kept.has(movement)) return reject('movements');
  if (!ease.notHarder(before.settings, after.settings)) return reject('harder');
  const totalBefore = totalFor(module, before.gameId, before.level, before.seed, before.settings);
  const totalAfter = totalFor(module, before.gameId, after.level, before.seed, after.settings);
  if (totalAfter > totalBefore) return reject('total');

  return {
    accepted: true,
    changed: true,
    target: { ...before, level: after.level, settings: after.settings },
  };
}

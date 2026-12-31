// Shared contract helpers every game module runs in its tests (AC-4, FR-11; contracts/game-module.md
// "Rule: disabled movements are never generated", "Rule: easing is never harder", "Shared contract tests").
// They throw an Error naming the broken rule; they never import a test runner, so they stay plain domain code.
import type { GameModule } from '../game-module';
import type { GameId, MovementId, Seed } from '../ids';

export interface ContractOptions<Settings> {
  /** Number of seeds per level and settings sample, spread over `0 … 2^32-1` and starting at 0. */
  readonly seeds: number;
  readonly levels: readonly number[];
  /** Extra samples; `module.defaultSettings` is always checked as well. */
  readonly settingsSamples: readonly Settings[];
  /** The game the module is generated for; defaults to the first room. */
  readonly gameId?: GameId;
}

const SEED_SPREAD = 2654435761; // Knuth's multiplicative constant: spreads consecutive indices over the 32-bit range.

function seedList(count: number): Seed[] {
  return Array.from({ length: count }, (_, i) => Math.imul(i, SEED_SPREAD) >>> 0);
}

function samplesOf<Settings>(defaults: Settings, extra: readonly Settings[]): Settings[] {
  return [defaults, ...extra];
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every(
    (key) =>
      Object.hasOwn(b, key) &&
      deepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
  );
}

function fail(module: { readonly id: string }, rule: string, context: Record<string, unknown>): never {
  throw new Error(`[${module.id}] ${rule} (${JSON.stringify(context)})`);
}

function forbidden(movements: readonly MovementId[], disabled: ReadonlySet<MovementId>): MovementId[] {
  return movements.filter((m) => disabled.has(m));
}

function totalOf<C, S, Settings>(module: GameModule<C, S, Settings>, challenge: C): number {
  return module.progress(challenge, module.initialTaskState(challenge)).total;
}

/** Determinism, validity, boundedness and the disabled-movement rule for every settings sample. */
export function assertGeneratorContract<C, S, Settings>(
  module: GameModule<C, S, Settings>,
  options: ContractOptions<Settings>,
): void {
  const gameId = options.gameId ?? 'plata';
  const version = module.generatorVersion;
  if (!Number.isInteger(version) || version < 1)
    fail(module, 'generatorVersion must be an integer >= 1', { version });
  const samples = samplesOf(module.defaultSettings, options.settingsSamples);
  const seeds = seedList(options.seeds);

  for (const settings of samples) {
    if (!module.isSettings(settings)) fail(module, 'settings sample rejected by isSettings', { settings });
    const disabled = module.disabledMovements(settings);
    for (const level of options.levels) {
      for (const seed of seeds) {
        const context = { level, seed, settings };
        const challenge = module.generate(gameId, level, seed, settings, version);
        if (!deepEqual(challenge, module.generate(gameId, level, seed, settings, version)))
          fail(module, 'generate is not deterministic', context);
        if (!module.isChallenge(challenge)) fail(module, 'generated challenge fails isChallenge', context);
        const used = forbidden(module.movementsOf(challenge), disabled);
        if (used.length > 0) fail(module, 'generated a disabled movement', { ...context, used });
        if (!module.validate(challenge, settings))
          fail(module, 'generated challenge fails validate', context);

        const state = module.initialTaskState(challenge);
        if (!module.isTaskState(state, challenge))
          fail(module, 'initial task state fails isTaskState', context);
        const { done, total } = module.progress(challenge, state);
        if (!Number.isInteger(total) || total < 1 || !Number.isInteger(done) || done !== 0)
          fail(module, 'initial progress must be 0 of a bounded total >= 1', { ...context, done, total });
        if (module.isComplete(challenge, state)) fail(module, 'a new task is already complete', context);

        // validate must reject the challenge under every sample that disables one of its movements.
        for (const other of samples) {
          const blocked = forbidden(module.movementsOf(challenge), module.disabledMovements(other));
          if (blocked.length > 0 && module.validate(challenge, other))
            fail(module, 'validate accepts a challenge that needs a disabled movement', {
              ...context,
              other,
              blocked,
            });
        }
      }
    }
  }
}

/** Rules 1–4 of "easing is never harder" for every sample and level where ease is available; no-op without ease. */
export function assertEaseContract<C, S, Settings>(
  module: GameModule<C, S, Settings>,
  options: ContractOptions<Settings>,
): void {
  const ease = module.ease;
  if (ease === undefined) return;
  const gameId = options.gameId ?? 'plata';
  const version = module.generatorVersion;
  const seeds = seedList(options.seeds);

  for (const before of samplesOf(module.defaultSettings, options.settingsSamples)) {
    for (const level of options.levels) {
      if (!ease.available(level, before)) continue;
      const after = ease.apply(level, before);
      const context = { level, before, after };
      if (!Number.isInteger(after.level) || after.level < 1 || after.level > level)
        fail(module, 'ease must keep 1 <= level <= the current level', context);
      if (!module.isSettings(after.settings))
        fail(module, 'ease returned settings rejected by isSettings', context);
      const kept = module.disabledMovements(after.settings);
      const reenabled = [...module.disabledMovements(before)].filter((m) => !kept.has(m));
      if (reenabled.length > 0)
        fail(module, 'ease must not re-enable a disabled movement', { ...context, reenabled });
      if (!ease.notHarder(before, after.settings)) fail(module, 'ease returned harder settings', context);
      for (const seed of seeds) {
        const totalBefore = totalOf(module, module.generate(gameId, level, seed, before, version));
        const totalAfter = totalOf(
          module,
          module.generate(gameId, after.level, seed, after.settings, version),
        );
        if (totalAfter > totalBefore)
          fail(module, 'ease must not raise the task total', { ...context, seed, totalBefore, totalAfter });
      }
    }
  }
}

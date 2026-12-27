// The only place allowed to use `console.*` (ESLint). Every line carries the `[rehab]` prefix so it can be filtered in the
// console. Log only ids, levels and states, never patient data.

const PREFIX = '[rehab]';

/** Adds the `[rehab]` prefix unless the line already has it (e.g. `acceptEase` returns a prefixed line). */
export function withPrefix(message: string): string {
  return message.startsWith(`${PREFIX} `) ? message : `${PREFIX} ${message}`;
}

export function log(message: string): void {
  console.info(withPrefix(message));
}

export function warn(message: string): void {
  console.warn(withPrefix(message));
}

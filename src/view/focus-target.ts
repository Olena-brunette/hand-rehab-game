// Focus restore after a dialog or the reminder closes (AC-17; contracts/game-module.md "Focus restore").
// Pure: candidates carry the facts the rule needs; `focus.ts` reads them from the DOM.

/** What the restore rule needs to know about a focusable element. */
export interface FocusCandidate {
  readonly connected: boolean;
  readonly visible: boolean;
  readonly enabled: boolean;
}

export interface RestoreInput<T extends FocusCandidate> {
  /** The control that opened the dialog or the reminder, if known. */
  readonly opener: T | null;
  /** Focusable controls of the current field slot in DOM order; on the pause screen «Продовжити» comes first. */
  readonly fieldControls: readonly T[];
  /** The screen `h1` (`tabindex="-1"`). */
  readonly heading: T | null;
}

export function isUsable(candidate: FocusCandidate): boolean {
  return candidate.connected && candidate.visible && candidate.enabled;
}

/** (1) the opener if usable, else (2) the first usable field control, else (3) the heading; null if none is usable. */
export function pickRestoreTarget<T extends FocusCandidate>(input: RestoreInput<T>): T | null {
  if (input.opener !== null && isUsable(input.opener)) return input.opener;
  const field = input.fieldControls.find(isUsable);
  if (field !== undefined) return field;
  if (input.heading !== null && isUsable(input.heading)) return input.heading;
  return null;
}

// Reduced motion (AC-11, AC-13; data-model.md "Derived values"; plan "UI"). The device preference comes from the
// `prefers-reduced-motion` media query; the in-app override in `AppRecord` wins when it is not null. The effective value is
// mirrored to `<html data-reduced-motion="true|false">`, which global.css uses to switch off transitions and animations.

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** The part of `MediaQueryList` this module uses. */
export interface MediaQueryLike {
  readonly matches: boolean;
  addEventListener(type: 'change', listener: (event: { readonly matches: boolean }) => void): void;
  removeEventListener(type: 'change', listener: (event: { readonly matches: boolean }) => void): void;
}

/** The window, or a test double; `matchMedia` may be missing (non-browser environments). */
export interface MediaSource {
  readonly matchMedia?: (query: string) => MediaQueryLike;
}

/** `override ?? device preference`. */
export function effectiveReducedMotion(override: boolean | null, deviceReduce: boolean): boolean {
  return override ?? deviceReduce;
}

/** Whether the device asks for reduced motion; `false` without `matchMedia`. */
export function deviceReducedMotion(source: MediaSource): boolean {
  return source.matchMedia?.(REDUCED_MOTION_QUERY).matches ?? false;
}

/** Reports changes of the device setting; returns the disposer. */
export function subscribeDeviceReducedMotion(
  source: MediaSource,
  onChange: (reduce: boolean) => void,
): () => void {
  const query = source.matchMedia?.(REDUCED_MOTION_QUERY);
  if (query === undefined) return () => undefined;
  const listener = (event: { readonly matches: boolean }): void => {
    onChange(event.matches);
  };
  query.addEventListener('change', listener);
  return () => {
    query.removeEventListener('change', listener);
  };
}

/** Mirrors the effective value to `data-reduced-motion` on the root element (`<html>`). */
export function applyReducedMotion(
  root: { setAttribute(name: string, value: string): void },
  effective: boolean,
): void {
  root.setAttribute('data-reduced-motion', effective ? 'true' : 'false');
}

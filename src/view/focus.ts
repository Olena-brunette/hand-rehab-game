// Focus manager (AC-17; plan "Focus manager", contracts/game-module.md "Focus restore").
// On screen change: focus the screen's declared initial target (e.g. room → «Назад», AC-3) or else its `<h1 tabindex="-1">`.
// On closing a dialog or the reminder: restore focus by the pure rule in `focus-target.ts`.
import { useEffect, type RefObject } from 'react';

import { isUsable, pickRestoreTarget, type FocusCandidate } from './focus-target';

const FOCUSABLE =
  'button, a[href], input, select, textarea, summary, [role="button"], [role="switch"], [tabindex]:not([tabindex="-1"])';

interface ElementCandidate extends FocusCandidate {
  readonly element: HTMLElement;
}

function isVisible(element: HTMLElement): boolean {
  if (element.getClientRects().length === 0) return false;
  if (element.closest('[hidden], [inert]') !== null) return false;
  return getComputedStyle(element).visibility !== 'hidden';
}

function isEnabled(element: HTMLElement): boolean {
  if (element.matches(':disabled')) return false;
  return element.getAttribute('aria-disabled') !== 'true';
}

function describe(element: HTMLElement): ElementCandidate {
  const connected = element.isConnected;
  return {
    element,
    connected,
    visible: connected && isVisible(element),
    enabled: connected && isEnabled(element),
  };
}

/**
 * A heading is scrolled to at once: WebKit scrolls to a newly focused element up to a frame later, which would undo what the screen
 * scrolls to after it (the praise on completion, T-919).
 */
function focusElement(element: HTMLElement): void {
  const isHeading = element.tagName === 'H1';
  element.focus({ preventScroll: isHeading });
  if (isHeading) element.scrollIntoView({ block: 'nearest' });
}

/** Focuses the screen's initial target if it is usable, else its heading. */
export function focusScreen(heading: HTMLElement | null, initialTarget: HTMLElement | null = null): void {
  if (initialTarget !== null && isUsable(describe(initialTarget))) {
    focusElement(initialTarget);
    return;
  }
  if (heading !== null) focusElement(heading);
}

export interface RestoreScope {
  /** The control that opened the dialog or the reminder. */
  readonly opener: HTMLElement | null;
  /** The current field slot; on the pause screen, the pause screen container with «Продовжити» first. */
  readonly fieldSlot: ParentNode | null;
  /** The screen `h1` (`tabindex="-1"`). */
  readonly heading: HTMLElement | null;
}

/** Restores focus after a dialog or the reminder closes: opener → first field control → heading. */
export function restoreFocus(scope: RestoreScope): void {
  const fieldControls =
    scope.fieldSlot === null
      ? []
      : Array.from(scope.fieldSlot.querySelectorAll<HTMLElement>(FOCUSABLE), describe);
  const target = pickRestoreTarget({
    opener: scope.opener === null ? null : describe(scope.opener),
    fieldControls,
    heading: scope.heading === null ? null : describe(scope.heading),
  });
  if (target !== null) focusElement(target.element);
}

/**
 * Restores focus by the same rule when the focused control went away without a dialog closing: removed (the pause button or the
 * field control on completion) or disabled. WebKit leaves focus on `body` or on the disabled control, and Tab then reaches
 * nothing. Does nothing while a usable element keeps focus.
 */
export function restoreFocusIfLost(scope: RestoreScope): void {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body && isUsable(describe(active))) return;
  restoreFocus(scope);
}

/**
 * Moves focus when `screenKey` changes: to `initialTargetRef` if the screen declares one and it is usable,
 * else to `headingRef`.
 */
export function useScreenFocus(
  screenKey: string,
  headingRef: RefObject<HTMLElement | null>,
  initialTargetRef?: RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    focusScreen(headingRef.current, initialTargetRef?.current ?? null);
  }, [screenKey, headingRef, initialTargetRef]);
}

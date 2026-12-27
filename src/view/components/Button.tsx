// Service button (AC-13, AC-17): at least 44×44 (Button.module.css), always has an accessible name.
// `label` is required and comes from t(). It is the visible text, or, with `iconOnly`, the accessible name of an icon-only button.
// Stale presses (T-903, AC-6, AC-8): a pointer click activates the button only if its press began on this button after it was
// rendered: a `pointerdown` on it since it mounted, and for a click of a multi-click burst (`detail` > 1) the burst's first click
// also landed on it. So the later presses of a fast burst never activate the control that took the pressed one's place.
// Keyboard and programmatic clicks (`detail` 0) are unaffected. No timing is involved.
import {
  useRef,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react';

import styles from './Button.module.css';

export type ButtonVariant = 'default' | 'primary';

export interface ButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'aria-label' | 'type'
> {
  /** Visible text, or the accessible name when `iconOnly` is set. From t(). */
  readonly label: string;
  /** Decorative icon shown before the text; hidden from assistive technology. */
  readonly icon?: ReactNode;
  /** Render only the icon; `label` becomes the accessible name. Requires `icon`. */
  readonly iconOnly?: boolean;
  readonly variant?: ButtonVariant;
  readonly type?: 'button' | 'submit';
  readonly ref?: Ref<HTMLButtonElement>;
}

export function Button({
  label,
  icon,
  iconOnly = false,
  variant = 'default',
  type = 'button',
  className,
  ref,
  onClick,
  onPointerDown,
  ...rest
}: ButtonProps) {
  /** `pressed`: a pointer press began on this button and has not produced a click yet; `burst`: the current burst began here. */
  const press = useRef({ pressed: false, burst: false });
  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>): void => {
    press.current.pressed = true;
    onPointerDown?.(event);
  };
  const handleClick = (event: MouseEvent<HTMLButtonElement>): void => {
    if (event.detail > 0) {
      const state = press.current;
      const fresh = state.pressed && (event.detail === 1 || state.burst);
      state.pressed = false;
      state.burst = fresh;
      if (!fresh) {
        event.preventDefault();
        return;
      }
    }
    onClick?.(event);
  };
  const classes = [styles.button, variant === 'primary' ? styles.primary : undefined, className]
    .filter((name) => name !== undefined && name !== '')
    .join(' ');
  const showText = !iconOnly || icon === undefined;
  return (
    <button
      {...rest}
      ref={ref}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      type={type}
      className={classes}
      aria-label={showText ? undefined : label}
    >
      {icon === undefined ? null : (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      )}
      {showText ? <span className={styles.label}>{label}</span> : null}
    </button>
  );
}

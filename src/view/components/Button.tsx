// Service button (AC-13, AC-17): at least 44×44 (Button.module.css), always has an accessible name.
// `label` is required and comes from t(). It is the visible text, or, with `iconOnly`, the accessible name of an icon-only button.
// Which clicks count (T-903, T-918): every tap whose own press was meant for this button acts, however quick; a click left over from
// a press that began before the button was rendered does not. A mouse burst acts only on the button it began on. With
// `confirmsDiscard` a press of a fast series is ignored too. A keyboard press always acts, once: the repeats of a held Enter are
// cancelled for the whole page (T-922). The full rule is in presses.ts.
import {
  useLayoutEffect,
  useRef,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from 'react';

import styles from './Button.module.css';
import { pressTracker } from './presses';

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
  /** The button confirms losing something (level, progress): a fast series of presses never activates it. */
  readonly confirmsDiscard?: boolean;
  readonly type?: 'button' | 'submit';
  readonly ref?: Ref<HTMLButtonElement>;
}

export function Button({
  label,
  icon,
  iconOnly = false,
  variant = 'default',
  confirmsDiscard = false,
  type = 'button',
  className,
  ref,
  onClick,
  ...rest
}: ButtonProps) {
  const shownAt = useRef(0);
  useLayoutEffect(() => {
    shownAt.current = pressTracker.lastPress();
  }, []);
  const handleClick = (event: MouseEvent<HTMLButtonElement>): void => {
    const options = { shownAt: shownAt.current, confirmsDiscard };
    if (!pressTracker.accept(event.nativeEvent, event.currentTarget, options)) {
      event.preventDefault();
      return;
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

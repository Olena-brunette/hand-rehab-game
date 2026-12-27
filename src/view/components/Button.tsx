// Service button (AC-13, AC-17): at least 44×44 (Button.module.css), always has an accessible name.
// `label` is required and comes from t(). It is the visible text, or, with `iconOnly`, the accessible name of an icon-only button.
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';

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
  ...rest
}: ButtonProps) {
  const classes = [styles.button, variant === 'primary' ? styles.primary : undefined, className]
    .filter((name) => name !== undefined && name !== '')
    .join(' ');
  const showText = !iconOnly || icon === undefined;
  return (
    <button {...rest} ref={ref} type={type} className={classes} aria-label={showText ? undefined : label}>
      {icon === undefined ? null : (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      )}
      {showText ? <span className={styles.label}>{label}</span> : null}
    </button>
  );
}

// Screen heading (AC-17): the screen's `<h1 tabindex="-1">`, the focus target after navigation and the last restore fallback
// (focus.ts, contracts/game-module.md "Focus restore"). Text comes from t().
import type { HTMLAttributes, Ref } from 'react';

export interface ScreenHeadingProps extends Omit<
  HTMLAttributes<HTMLHeadingElement>,
  'children' | 'tabIndex'
> {
  /** Heading text, from t(). */
  readonly text: string;
  readonly ref?: Ref<HTMLHeadingElement>;
}

export function ScreenHeading({ text, ref, ...rest }: ScreenHeadingProps) {
  return (
    <h1 {...rest} ref={ref} tabIndex={-1}>
      {text}
    </h1>
  );
}

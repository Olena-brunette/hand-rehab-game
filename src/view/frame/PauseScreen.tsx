// Pause screen parts (AC-16, AC-4, AC-5; contracts/game-module.md "Frame controls by state" row `paused`, "Frame layout",
// "Pinned frame metrics"). GameFrame renders them inside its own `<main>`, so the title row with the status region stays mounted
// through pause and resume (WCAG 4.1.3). The pause screen is: «Назад» alone in the header (no pause button), the title row and the
// heading «Пауза» with the rest line and the reminder in the scrolling middle, and the footer row 1 «Продовжити»,
// row 2 «Почати з першого рівня» in its outlined group + «До станції». In the two-column layout the same DOM stacks into the
// control column in contract order.
import type { Ref } from 'react';

import { t } from '../../i18n/t';
import { FrameControls, type FrameControlsProps } from './FrameControls';
import styles from './GameFrame.module.css';

export interface PauseControlsProps {
  /** Wrapper of the pause controls; the frame restores focus to its first control («Продовжити») when the reminder closes. */
  readonly controlsRef?: Ref<HTMLDivElement>;
  readonly onAction: FrameControlsProps['onAction'];
}

export function PauseControls({ controlsRef, onAction }: PauseControlsProps) {
  return (
    <div ref={controlsRef} className={styles.pauseControls}>
      <FrameControls lifecycle="paused" onAction={onAction} />
    </div>
  );
}

export function PauseHeading() {
  return (
    <>
      <h2 className={styles.pauseHeading}>{t('pause.heading')}</h2>
      <p className={styles.text}>{t('pause.rest')}</p>
    </>
  );
}

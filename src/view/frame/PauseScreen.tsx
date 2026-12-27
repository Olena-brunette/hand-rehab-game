// Pause screen (AC-16, AC-4, AC-5; contracts/game-module.md "Frame controls by state" row `paused`, "Frame layout",
// "Pinned frame metrics"). The game frame in `paused`: «Назад» alone in the header (no pause button), the title row and the
// heading «Пауза» with the reminder in the scrolling middle, and the footer row 1 «Продовжити», row 2 «Почати з першого рівня»
// in its outlined group + «До станції». In the two-column layout the same DOM stacks into the control column in contract order.
import type { ReactNode, Ref } from 'react';

import { t } from '../../i18n/t';
import { Button } from '../components/Button';
import { FrameControls, type FrameControlsProps } from './FrameControls';
import styles from './GameFrame.module.css';

export interface PauseScreenProps {
  /** Show the test-mode marker as the first item of the control column. */
  readonly testMode: boolean;
  /** The frame's title row (mode name `h1`, level, progress). */
  readonly titleRow: ReactNode;
  /** The reminder card, when it is open. */
  readonly reminder: ReactNode;
  /** Wrapper of the pause controls; the frame restores focus to its first control («Продовжити») when the reminder closes. */
  readonly controlsRef?: Ref<HTMLDivElement>;
  readonly onBack: () => void;
  readonly onAction: FrameControlsProps['onAction'];
}

export function PauseScreen({
  testMode,
  titleRow,
  reminder,
  controlsRef,
  onBack,
  onAction,
}: PauseScreenProps) {
  return (
    <main className={styles.frame}>
      <div className={styles.controls}>
        {testMode ? (
          <p role="status" className={styles.marker}>
            {t('testMode.marker')}
          </p>
        ) : null}
        <header className={styles.header}>
          <Button label={t('nav.back')} onClick={onBack} />
        </header>
        <div ref={controlsRef} className={styles.pauseControls}>
          <FrameControls lifecycle="paused" onAction={onAction} />
        </div>
      </div>
      <div className={styles.middle}>
        {titleRow}
        <h2 className={styles.pauseHeading}>{t('pause.heading')}</h2>
        {reminder}
      </div>
    </main>
  );
}

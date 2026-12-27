// State controls of the common game frame (AC-4, AC-6, AC-16; contracts/game-module.md "Frame controls by state",
// "Pinned frame metrics"). Renders the frame footer: row 1 = module service controls (none in 000) then the state's primary
// controls; row 2 = «Почати з першого рівня» in its own outlined group at the start and «До станції» at the end.
// In the two-column layout the same DOM stacks into the control column (GameFrame.module.css), so the order is the contract order.
import type { LifecycleState } from '../../domain/ids';
import { t } from '../../i18n/t';
import { Button } from '../components/Button';
import styles from './GameFrame.module.css';

/** What a frame control asks the frame to do. */
export type FrameAction = 'start' | 'resume' | 'repeat' | 'nextLevel' | 'reset' | 'toStation';

export interface FrameControlsProps {
  readonly lifecycle: LifecycleState;
  /** `opener` is the control that was activated; the frame restores focus to it when a dialog it opened closes (AC-17). */
  readonly onAction: (action: FrameAction, opener: HTMLElement) => void;
}

interface Control {
  readonly action: FrameAction;
  readonly label: string;
  readonly primary?: boolean;
}

function primaryControls(lifecycle: LifecycleState): readonly Control[] {
  switch (lifecycle) {
    case 'ready':
      return [{ action: 'start', label: t('frame.start'), primary: true }];
    case 'interrupted':
      return [{ action: 'start', label: t('frame.continue'), primary: true }];
    case 'active':
      return [{ action: 'repeat', label: t('frame.repeat') }];
    case 'paused':
      return [{ action: 'resume', label: t('pause.resume'), primary: true }];
    case 'completed':
      return [
        { action: 'nextLevel', label: t('frame.nextLevel'), primary: true },
        { action: 'repeat', label: t('frame.repeat') },
      ];
  }
}

export function FrameControls({ lifecycle, onAction }: FrameControlsProps) {
  const showReset = lifecycle !== 'completed';
  return (
    <footer className={styles.footer}>
      <div className={styles.row}>
        {primaryControls(lifecycle).map(({ action, label, primary }) => (
          <Button
            key={action}
            label={label}
            variant={primary === true ? 'primary' : 'default'}
            onClick={(e) => {
              onAction(action, e.currentTarget);
            }}
          />
        ))}
      </div>
      <div className={[styles.row, styles.rowEnd].join(' ')}>
        {showReset ? (
          <div className={styles.resetGroup}>
            <Button
              label={t('frame.resetLevel')}
              onClick={(e) => {
                onAction('reset', e.currentTarget);
              }}
            />
          </div>
        ) : null}
        <Button
          className={styles.toStation}
          label={t('nav.toStation')}
          onClick={(e) => {
            onAction('toStation', e.currentTarget);
          }}
        />
      </div>
    </footer>
  );
}

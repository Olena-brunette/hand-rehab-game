// Pain/fatigue reminder (AC-5, AC-17, A-7; contracts/game-module.md "Reminder"; plan "Spec interpretation").
// A non-modal `role="region"` named by its heading, rendered in the scrolling middle (field column when wide), never an overlay
// and never a dialog. On open focus moves to «Зрозуміло»; there is no Tab trap, so «Назад» and the pause controls stay one action
// away. One large close button; Escape inside the card also closes it. Focus restore on close is done by the frame.
import { useEffect, useRef, type KeyboardEvent } from 'react';

import { t } from '../../i18n/t';
import { Button } from '../components/Button';
import styles from './GameFrame.module.css';

export interface ReminderCardProps {
  readonly onClose: () => void;
}

export function ReminderCard({ onClose }: ReminderCardProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
  }, []);
  const onKeyDown = (e: KeyboardEvent<HTMLElement>): void => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    onClose();
  };
  return (
    <section role="region" aria-labelledby="reminder-title" className={styles.reminder} onKeyDown={onKeyDown}>
      <h2 id="reminder-title" className={styles.reminderTitle}>
        {t('reminder.title')}
      </h2>
      <p className={styles.text}>{t('reminder.text')}</p>
      <Button ref={closeRef} variant="primary" label={t('reminder.close')} onClick={onClose} />
    </section>
  );
}

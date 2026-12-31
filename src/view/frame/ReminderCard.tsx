// Pain/fatigue reminder (AC-5, AC-17, A-7; contracts/game-module.md "Reminder"; plan "Spec interpretation").
// A non-modal `role="region"` named by its heading, rendered in the scrolling middle (field column when wide), never an overlay
// and never a dialog. On open focus moves to «Зрозуміло»; there is no Tab trap, so «Назад» and the pause controls stay one action
// away. One large close button, sticky at the bottom of the middle, so it is seen together with the start of the text; Escape inside the card also closes it. Focus restore on close is done by the frame.
import { useEffect, useRef, type KeyboardEvent } from 'react';

import { t } from '../../i18n/t';
import { Button } from '../components/Button';
import styles from './GameFrame.module.css';

export interface ReminderCardProps {
  readonly onClose: () => void;
}

export function ReminderCard({ onClose }: ReminderCardProps) {
  const cardRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  // The card opens at the start of its text (T-919): whole if it fits the scrolling middle, else from its title on. Focus does not
  // scroll, because WebKit does that up to a frame later and would undo this.
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const card = cardRef.current;
    const room = card?.parentElement?.clientHeight ?? 0;
    if (card !== null && card.offsetHeight <= room) card.scrollIntoView({ block: 'nearest' });
    else titleRef.current?.scrollIntoView({ block: 'start' });
  }, []);
  const onKeyDown = (e: KeyboardEvent<HTMLElement>): void => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    onClose();
  };
  return (
    <section
      ref={cardRef}
      role="region"
      aria-labelledby="reminder-title"
      className={styles.reminder}
      onKeyDown={onKeyDown}
    >
      <h2 ref={titleRef} id="reminder-title" className={styles.reminderTitle}>
        {t('reminder.title')}
      </h2>
      <p id="reminder-text" className={styles.text}>
        {t('reminder.text')}
      </p>
      <div className={styles.reminderAction}>
        <Button
          ref={closeRef}
          variant="primary"
          label={t('reminder.close')}
          aria-describedby="reminder-text"
          onClick={onClose}
        />
      </div>
    </section>
  );
}

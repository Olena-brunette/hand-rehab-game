// History screen (AC-11): completed tasks of this device, newest first; a fresh start shows a calm empty-state message
// without numbers, norms or targets (A-6). «Назад» returns to the station.
import { useRef } from 'react';

import { useApp } from '../../app/AppProvider';
import { roomById } from '../../games/registry';
import { t } from '../../i18n/t';
import { Button } from '../components/Button';
import { ScreenHeading } from '../components/ScreenHeading';
import { useScreenFocus } from '../focus';
import styles from './Screens.module.css';

export function HistoryScreen() {
  const { state, dispatch } = useApp();
  const headingRef = useRef<HTMLHeadingElement>(null);
  useScreenFocus('history', headingRef);
  const entries = [...state.history].reverse();
  return (
    <main className="screen">
      <header className="screen-header">
        <Button
          label={t('nav.back')}
          onClick={() => {
            dispatch({ type: 'BACK' });
          }}
        />
        <ScreenHeading ref={headingRef} text={t('history.title')} />
      </header>
      <div className="screen-middle">
        <div className={styles.content}>
          {entries.length === 0 ? (
            <p className={styles.text}>{t('history.empty')}</p>
          ) : (
            <ul className={styles.entries}>
              {entries.map((entry) => (
                <li key={entry.id} className={styles.text}>
                  {t('history.entry', {
                    game: t(roomById(entry.gameId).nameKey),
                    level: entry.level,
                  })}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  );
}

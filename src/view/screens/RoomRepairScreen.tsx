// Room "under repair" screen (AC-3, AC-17): the room name as the heading, an encouraging message, «Назад» at the top and
// «До станції» at the bottom, and no game controls. «Назад» is the screen's declared initial focus target (focus.ts).
import { useRef } from 'react';

import { useApp } from '../../app/AppProvider';
import { roomById } from '../../games/registry';
import { t } from '../../i18n/t';
import { Button } from '../components/Button';
import { ScreenHeading } from '../components/ScreenHeading';
import { useScreenFocus } from '../focus';
import styles from './RoomRepairScreen.module.css';

export function RoomRepairScreen() {
  const { state, dispatch } = useApp();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const gameId = state.screen.gameId ?? 'plata';
  useScreenFocus(`room:${gameId}`, headingRef, backRef);

  const { nameKey, Icon } = roomById(gameId);

  return (
    <main className="screen">
      <header className="screen-header">
        <Button
          ref={backRef}
          label={t('nav.back')}
          onClick={() => {
            dispatch({ type: 'BACK' });
          }}
        />
        <ScreenHeading ref={headingRef} text={t(nameKey)} />
      </header>
      <div className="screen-middle">
        <div className={styles.content}>
          <Icon className={styles.icon} />
          <p className={styles.message}>{t('roomRepair.message')}</p>
        </div>
      </div>
      <footer className="screen-footer">
        <Button
          label={t('nav.toStation')}
          onClick={() => {
            dispatch({ type: 'TO_STATION' });
          }}
        />
      </footer>
    </main>
  );
}

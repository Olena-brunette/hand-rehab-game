// Station screen (AC-1, AC-2; spec A-6): title, repair progress in words, «Почати ремонт» / «Продовжити ремонт», the five rooms
// in station order (name + icon + level + «Ремонтується», none locked), and the history and settings entries.
// Test mode only (AC-14): the check entry «Перевірочне завдання (тестовий режим)» opens the check task in the first room.
import { useRef } from 'react';

import { useApp } from '../../app/AppProvider';
import { continueTarget, ctaLabelKey, repairOf } from '../../domain/progress';
import { rooms } from '../../games/registry';
import { t } from '../../i18n/t';
import { newSeed } from '../../platform/seed';
import { newTaskId } from '../../platform/ids';
import { Button } from '../components/Button';
import { ScreenHeading } from '../components/ScreenHeading';
import { useScreenFocus } from '../focus';
import styles from './StationScreen.module.css';

export function StationScreen() {
  const { state, dispatch, testMode } = useApp();
  const headingRef = useRef<HTMLHeadingElement>(null);
  useScreenFocus('station', headingRef);

  const repair = repairOf(state);

  function onContinue(): void {
    const target = continueTarget(state);
    const moduleId = state.games[target.gameId]?.activeTask?.moduleId;
    if (target.resume && moduleId !== undefined) {
      dispatch({
        type: 'OPEN',
        gameId: target.gameId,
        moduleId,
        fresh: { taskId: newTaskId(), seed: newSeed() },
      });
      return;
    }
    dispatch({ type: 'SHOW_ROOM', gameId: target.gameId });
  }

  return (
    <main className="screen">
      <header className="screen-header">
        <ScreenHeading ref={headingRef} text={t('app.title')} />
      </header>
      <div className="screen-middle">
        <div className={styles.content}>
          <p className={styles.repair}>{t(repair.text.key, repair.text.params)}</p>
          <Button
            className={styles.cta}
            variant="primary"
            label={t(ctaLabelKey(state))}
            onClick={onContinue}
          />
          <section aria-labelledby="station-rooms">
            <h2 id="station-rooms" className={styles.roomsTitle}>
              {t('station.rooms')}
            </h2>
            <ul className={styles.rooms}>
              {rooms.map(({ gameId, nameKey, Icon, module }) => (
                <li key={gameId}>
                  <button
                    type="button"
                    className={styles.room}
                    onClick={() => {
                      dispatch({ type: 'SHOW_ROOM', gameId });
                    }}
                  >
                    <Icon className={styles.roomIcon} />
                    <span className={styles.roomText}>
                      <span className={styles.roomName}>{t(nameKey)}</span>
                      <span className={styles.roomMeta}>
                        {t('room.level', { level: state.games[gameId]?.level ?? 1 })}
                      </span>
                      {module === undefined ? (
                        <span className={styles.roomMeta}>{t('room.underRepair')}</span>
                      ) : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <nav className={styles.entries}>
            <Button
              label={t('station.history')}
              onClick={() => {
                dispatch({ type: 'SHOW_HISTORY' });
              }}
            />
            <Button
              label={t('station.settings')}
              onClick={() => {
                dispatch({ type: 'SHOW_SETTINGS' });
              }}
            />
            {testMode ? (
              <Button
                label={t('station.checkTask')}
                onClick={() => {
                  dispatch({
                    type: 'OPEN',
                    gameId: 'plata',
                    moduleId: 'check',
                    fresh: { taskId: newTaskId(), seed: newSeed() },
                  });
                }}
              />
            ) : null}
          </nav>
        </div>
      </div>
    </main>
  );
}

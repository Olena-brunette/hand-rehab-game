// Settings screen (AC-11, A-5): the "complements, does not replace the specialist's programme" statement and the
// reduced-motion option (a native checkbox with a visible text label; by default it follows the device preference,
// switching it stores an override). «Назад» returns to the station.
import { useId, useRef } from 'react';

import { useApp } from '../../app/AppProvider';
import { t } from '../../i18n/t';
import { Button } from '../components/Button';
import { ScreenHeading } from '../components/ScreenHeading';
import { useScreenFocus } from '../focus';
import styles from './Screens.module.css';

export function SettingsScreen() {
  const { dispatch, reducedMotion } = useApp();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const hintId = useId();
  useScreenFocus('settings', headingRef);
  return (
    <main className="screen">
      <header className="screen-header">
        <Button
          label={t('nav.back')}
          onClick={() => {
            dispatch({ type: 'BACK' });
          }}
        />
        <ScreenHeading ref={headingRef} text={t('settings.title')} />
      </header>
      <div className="screen-middle">
        <div className={styles.content}>
          <p className={styles.text}>{t('settings.statement')}</p>
          <div className={styles.option}>
            <label className={styles.toggle}>
              <input
                type="checkbox"
                className={styles.checkbox}
                checked={reducedMotion}
                aria-describedby={hintId}
                onChange={(event) => {
                  dispatch({ type: 'SET_REDUCED_MOTION', override: event.currentTarget.checked });
                }}
              />
              <span>{t('settings.reducedMotion')}</span>
            </label>
            <p id={hintId} className={styles.muted}>
              {t('settings.reducedMotionHint')}
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

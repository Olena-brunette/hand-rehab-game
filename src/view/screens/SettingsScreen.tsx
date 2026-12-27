// Settings screen (AC-11). Minimal for now (T-044): heading and a working «Назад»; the full screen comes in T-093.
import { useRef } from 'react';

import { useApp } from '../../app/AppProvider';
import { t } from '../../i18n/t';
import { Button } from '../components/Button';
import { ScreenHeading } from '../components/ScreenHeading';
import { useScreenFocus } from '../focus';

export function SettingsScreen() {
  const { dispatch } = useApp();
  const headingRef = useRef<HTMLHeadingElement>(null);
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
      <div className="screen-middle" />
    </main>
  );
}

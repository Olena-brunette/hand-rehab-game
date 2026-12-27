// Station screen (AC-1, AC-2). Minimal for now: only the heading «Космічна майстерня»; rooms, repair text and entries come in T-044.
import { useRef } from 'react';

import { t } from '../../i18n/t';
import { ScreenHeading } from '../components/ScreenHeading';
import { useScreenFocus } from '../focus';

export function StationScreen() {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useScreenFocus('station', headingRef);
  return (
    <main className="screen">
      <header className="screen-header">
        <ScreenHeading ref={headingRef} text={t('app.title')} />
      </header>
      <div className="screen-middle" />
    </main>
  );
}

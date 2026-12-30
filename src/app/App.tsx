// App shell (plan "Layout"): the safe-area padded shell that renders the visible storage notices (AC-10) above the current screen.
// The notices share one area, which scrolls when they need more room than the screen can spare (global.css "Storage notices").
// In test mode its first row is the test-mode marker (AC-14); the game frame places its own marker (contracts/rehab-test-api.md).
import { useLayoutEffect, useRef } from 'react';

import type { NoticeKind } from '../domain/app-state';
import { NoticeBanner } from '../view/components/NoticeBanner';
import { pressTracker } from '../view/components/presses';
import { TestModeMarker } from '../view/components/TestModeMarker';
import { useApp } from './AppProvider';
import { renderScreen } from './screens';

export function App() {
  const { state, dispatch, testMode } = useApp();
  const noticesRef = useRef<HTMLDivElement>(null);
  const notices = state.notices.visible;

  // Every Button decides by the presses of the whole page which clicks count (T-918).
  useLayoutEffect(() => pressTracker.listen(document), []);

  // A notice that appears or goes resizes the screen: show the newest notice (unless the player is on another one), and keep the
  // focused control in view (AC-10, AC-13).
  const noticeCount = useRef(notices.length);
  useLayoutEffect(() => {
    const added = notices.length > noticeCount.current;
    noticeCount.current = notices.length;
    const active = document.activeElement;
    const area = noticesRef.current;
    const newest = area?.lastElementChild ?? null;
    if (added && area !== null && newest !== null && !area.contains(active))
      area.scrollTop += newest.getBoundingClientRect().top - area.getBoundingClientRect().top;
    if (active !== null && active !== document.body) active.scrollIntoView({ block: 'nearest' });
  }, [notices]);

  const dismiss = (kind: NoticeKind): void => {
    // The dismiss button leaves the page with the banner: keep focus on the screen instead of the body (AC-17).
    const active = document.activeElement;
    const inBanner = active instanceof HTMLElement && active.closest('[data-notice]') !== null;
    dispatch({ type: 'NOTICE_DISMISS', kind });
    if (inBanner) document.querySelector<HTMLElement>('main h1')?.focus();
  };

  return (
    <div className="app-shell">
      {testMode && state.screen.name !== 'game' ? <TestModeMarker /> : null}
      {notices.length > 0 ? (
        <div ref={noticesRef} className="notices">
          {notices.map((kind) => (
            <NoticeBanner key={kind} kind={kind} onDismiss={dismiss} />
          ))}
        </div>
      ) : null}
      {renderScreen(state.screen.name)}
    </div>
  );
}

// App shell (plan "Layout"): the safe-area padded shell that renders the visible storage notices (AC-10) above the current screen.
// In test mode its first row is the test-mode marker (AC-14); the game frame places its own marker (contracts/rehab-test-api.md).
import type { NoticeKind } from '../domain/app-state';
import { NoticeBanner } from '../view/components/NoticeBanner';
import { TestModeMarker } from '../view/components/TestModeMarker';
import { useApp } from './AppProvider';
import { renderScreen } from './screens';

export function App() {
  const { state, dispatch, testMode } = useApp();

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
      {state.notices.visible.map((kind) => (
        <NoticeBanner key={kind} kind={kind} onDismiss={dismiss} />
      ))}
      {renderScreen(state.screen.name)}
    </div>
  );
}

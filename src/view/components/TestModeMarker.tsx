// Test-mode marker «ТЕСТОВИЙ РЕЖИМ» (AC-14; contracts/rehab-test-api.md "Activation", contracts/game-module.md "Pinned frame
// metrics"). One in-flow `role="status"` line, 24 px at 100% text, wrapping at larger text (no fixed height). The app shell renders
// it as its first row; the game frame renders its own copy (shell row when stacked, first item of the control column when wide).
// Shown only in test mode (dev build + `?input=sim`); the caller decides.
import { t } from '../../i18n/t';
import styles from './TestModeMarker.module.css';

export interface TestModeMarkerProps {
  /** Placement class of the caller (e.g. the frame hides one of its two copies per layout). */
  readonly className?: string | undefined;
}

export function TestModeMarker({ className }: TestModeMarkerProps) {
  return (
    <p role="status" className={[styles.marker, className].filter(Boolean).join(' ')}>
      {t('testMode.marker')}
    </p>
  );
}

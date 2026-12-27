// Field of the test-only check module (A-1, AC-4, AC-14): one «Зробити крок» button, at least 44×44 CSS px.
import type { FieldProps } from '../../domain/game-module';
import { t } from '../../i18n/t';
import type { CheckChallenge, CheckTaskState } from './index';

const MIN_TARGET = '2.75rem'; // 44 px at the 16 px root; grows with the text size.

export function CheckField(props: FieldProps<CheckChallenge, CheckTaskState>) {
  return (
    <button
      type="button"
      disabled={props.disabled}
      style={{ minWidth: MIN_TARGET, minHeight: MIN_TARGET, touchAction: 'manipulation' }}
      onClick={() => {
        props.onInput({ type: 'action', name: 'step' });
      }}
    >
      {t('check.step')}
    </button>
  );
}

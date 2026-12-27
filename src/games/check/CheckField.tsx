// Field of the test-only check module (A-1, AC-4, AC-14): one «Зробити крок» button, at least 44×44 CSS px.
// It is a service Button, so its colours come from the tokens (white on control, 13.57:1; AC-13) and never from the
// browser's default button face (light in WebKit, which failed the contrast check against the inherited light text).
import type { FieldProps } from '../../domain/game-module';
import { t } from '../../i18n/t';
import { Button } from '../../view/components/Button';
import type { CheckChallenge, CheckTaskState } from './index';

export function CheckField(props: FieldProps<CheckChallenge, CheckTaskState>) {
  return (
    <Button
      label={t('check.step')}
      disabled={props.disabled}
      onClick={() => {
        props.onInput({ type: 'action', name: 'step' });
      }}
    />
  );
}

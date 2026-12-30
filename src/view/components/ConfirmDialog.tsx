// Confirmation dialog for reset and repeat (AC-4, AC-8, AC-17; plan "Key mechanisms" → Dialogs; contracts/game-module.md
// rows REPEAT_REQUEST / RESET_REQUEST / DIALOG_CANCEL). A native `<dialog>` opened with `showModal()`: the `cancel` event
// (Escape, Android back close request), a click on the backdrop and any `close` that is not a confirm all cancel. Initial focus
// is on the cancel button and Tab is kept inside the dialog (explicit wrap, since some engines let Tab leave a modal dialog).
// Confirm and cancel settle the dialog once: a second activation in the same tick has no effect. Focus restore to the opener
// is done by the frame after the dialog unmounts. The confirm button discards progress, so a fast series of presses that opened the
// dialog under the finger never confirms it (`confirmsDiscard`, T-918).
import { useId, useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react';

import type { CancelVia } from '../../domain/lifecycle';
import { t } from '../../i18n/t';
import { Button } from './Button';
import styles from './ConfirmDialog.module.css';

export interface ConfirmDialogProps {
  readonly title: string;
  readonly text: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  /** Test mode: the dialog repeats the test-mode marker line (it is in the top layer, above the shell marker). */
  readonly testMode: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: (via: CancelVia) => void;
}

const CONFIRM = 'confirm';

export function ConfirmDialog({
  title,
  text,
  confirmLabel,
  cancelLabel,
  testMode,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const settled = useRef(false);
  const titleId = useId();
  const textId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return undefined;
    settled.current = false;
    dialog.returnValue = '';
    if (!dialog.open) dialog.showModal();
    cancelRef.current?.focus();
    return () => {
      // Unmount (the dialog left app state, or a StrictMode re-run): close silently.
      settled.current = true;
      if (dialog.open) dialog.close(CONFIRM);
    };
  }, []);

  const cancel = (via: CancelVia): void => {
    if (settled.current) return;
    settled.current = true;
    onCancel(via);
  };
  const confirm = (): void => {
    if (settled.current) return;
    settled.current = true;
    onConfirm();
  };

  const onClose = (): void => {
    const dialog = dialogRef.current;
    if (dialog === null || dialog.open || dialog.returnValue === CONFIRM) return;
    cancel('close');
  };
  const onClick = (e: MouseEvent<HTMLDialogElement>): void => {
    const dialog = dialogRef.current;
    if (dialog === null || e.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    const inside =
      e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
    if (!inside) cancel('backdrop');
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDialogElement>): void => {
    if (e.key !== 'Tab') return;
    const dialog = dialogRef.current;
    if (dialog === null) return;
    const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled)'));
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (first === undefined || last === undefined) return;
    const active = document.activeElement;
    const inside = active !== null && dialog.contains(active) && active !== dialog;
    if (e.shiftKey && (!inside || active === first)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (!inside || active === last)) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={textId}
      onCancel={(e) => {
        e.preventDefault();
        cancel('escape');
      }}
      onClose={onClose}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      <div className={styles.body}>
        {testMode ? <p className={styles.marker}>{t('testMode.marker')}</p> : null}
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <p id={textId} className={styles.text}>
          {text}
        </p>
        <div className={styles.actions}>
          <Button
            ref={cancelRef}
            variant="primary"
            label={cancelLabel}
            onClick={() => {
              cancel('button');
            }}
          />
          <Button confirmsDiscard label={confirmLabel} onClick={confirm} />
        </div>
      </div>
    </dialog>
  );
}

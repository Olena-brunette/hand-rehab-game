// Storage notice (AC-10; data-model.md "Notices"): a warning icon, plain Ukrainian text and its own dismiss button.
// The icon is an image named «Увага», so the notice is not told by colour alone. The banner is a polite status region, so a notice
// that appears during play is announced without moving focus. Dismissal is the reducer's `NOTICE_DISMISS` (hidden for the session).
import type { NoticeKind } from '../../domain/app-state';
import { t } from '../../i18n/t';
import type { MessageKey } from '../../i18n/uk';
import { Button } from './Button';
import styles from './NoticeBanner.module.css';

const TEXT: Readonly<Record<NoticeKind, MessageKey>> = {
  'storage-unavailable': 'notice.storageUnavailable',
  'write-failed': 'notice.writeFailed',
  'read-failed': 'notice.readFailed',
  'unsupported-version': 'notice.unsupportedVersion',
};

export interface NoticeBannerProps {
  readonly kind: NoticeKind;
  readonly onDismiss: (kind: NoticeKind) => void;
}

function WarningIcon() {
  return (
    <svg
      className={styles.icon}
      role="img"
      aria-label={t('notice.icon')}
      viewBox="0 0 24 24"
      focusable="false"
    >
      <path d="M12 2.5 1.5 21h21L12 2.5Z" fill="currentColor" />
      <path d="M11 9h2v6h-2zM11 16.5h2v2h-2z" fill="var(--color-bg)" />
    </svg>
  );
}

export function NoticeBanner({ kind, onDismiss }: NoticeBannerProps) {
  return (
    <section className={styles.banner} role="status" data-notice={kind}>
      <WarningIcon />
      <p className={styles.text}>{t(TEXT[kind])}</p>
      <Button
        className={styles.dismiss}
        label={t('notice.dismiss')}
        onClick={() => {
          onDismiss(kind);
        }}
      />
    </section>
  );
}

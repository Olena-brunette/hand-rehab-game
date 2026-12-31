// Task ids (data-model.md "Identifiers"): 22-char base64url from 16 random bytes. `crypto.getRandomValues` works in an
// insecure LAN context, unlike the crypto UUID helper (ADR 0005).
import type { TaskId } from '../domain/ids';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Unpadded base64url of the given bytes. */
function base64url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const count = Math.min(3, bytes.length - i);
    const n = ((bytes[i] ?? 0) << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    for (let k = 0; k <= count; k++) out += ALPHABET.charAt((n >> (18 - 6 * k)) & 63);
  }
  return out;
}

/** A fresh, unique task id (AC-6: idempotency by `taskId`). */
export function newTaskId(): TaskId {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return base64url(bytes);
}

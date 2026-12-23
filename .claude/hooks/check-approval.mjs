// Read-only: is an approval current (the file hasn't changed since /sdd-approve)?
//   node .claude/hooks/check-approval.mjs <id> <spec|plan>   → exit 0 current, 1 not
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { approvals, readText, SPECS } from './lib.mjs';

export function approvalState(id, what) {
  const file = { spec: 'spec.md', plan: 'plan.md' }[what];
  if (!file) return { ok: false, reason: `unknown stage "${what}"` };
  const rec = approvals(id)[what];
  if (!rec) return { ok: false, reason: `${what} not approved` };
  const text = readText(join(SPECS, id, file), null);
  if (text === null) return { ok: false, reason: `specs/${id}/${file} does not exist` };
  const hash = createHash('sha256').update(text).digest('hex');
  if (hash !== rec.sha256) return { ok: false, reason: `${file} changed after approval (${rec.approvedAt}): run /sdd-approve ${id} ${what} again` };
  return { ok: true, reason: `${what} approved ${rec.approvedAt}, file unchanged` };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [id, what] = process.argv.slice(2);
  const s = approvalState(id, what);
  console.log((s.ok ? 'OK: ' : 'NO: ') + s.reason);
  process.exit(s.ok ? 0 : 1);
}

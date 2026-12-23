// The human gate. Writes specs/<id>/.approvals.json. Agents are forbidden to edit this file
// (permissions.deny in .claude/settings.json), so only a human can grant an approval:
//   1) with /sdd-approve <id> <spec|plan> — intercepted by the UserPromptSubmit hook (--from-hook);
//   2) by hand: ! node .claude/hooks/approve.mjs <id> <spec|plan> [--revoke]
import { writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { readStdinJson, readText, approvals, SPECS } from './lib.mjs';

const ARTIFACT = { spec: 'spec.md', plan: 'plan.md' };

function approve(id, what, revoke) {
  if (!/^\d{3}-[a-z0-9-]+$/.test(id ?? '')) return `Invalid feature id "${id}". Format: 001-slug.`;
  if (!ARTIFACT[what]) return `Unknown stage "${what}". Use spec or plan.`;
  const file = join(SPECS, id, ARTIFACT[what]);
  if (!existsSync(file)) return `specs/${id}/${ARTIFACT[what]} does not exist: nothing to approve.`;
  const data = approvals(id);
  if (revoke) {
    delete data[what];
  } else {
    const text = readText(file);
    if (/\[NEEDS CLARIFICATION/.test(text)) return `${ARTIFACT[what]} still has [NEEDS CLARIFICATION] markers. Run /sdd-clarify first.`;
    data[what] = {
      approvedAt: new Date().toISOString(),
      sha256: createHash('sha256').update(text).digest('hex'),
    };
  }
  writeFileSync(join(SPECS, id, '.approvals.json'), JSON.stringify(data, null, 2) + '\n');
  return null;
}

if (process.argv.includes('--from-hook')) {
  const input = readStdinJson();
  const m = String(input.prompt ?? '').trim().match(/^\/sdd-approve\s+(\S+)\s+(\S+)(\s+--revoke)?/);
  if (!m) process.exit(0);
  const err = approve(m[1], m[2], Boolean(m[3]));
  const msg = err
    ? `[approve-hook] Approval NOT recorded: ${err}`
    : `[approve-hook] The user ${m[3] ? 'revoked' : 'granted'} approval "${m[2]}" for ${m[1]}; specs/${m[1]}/.approvals.json updated.`;
  process.stdout.write(msg + '\n'); // UserPromptSubmit stdout is added to the context
  process.exit(0);
}

const [id, what] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const err = approve(id, what, process.argv.includes('--revoke'));
if (err) {
  console.error(err);
  process.exit(1);
}
console.log(`OK: ${what} for ${id} ${process.argv.includes('--revoke') ? 'revoked' : 'approved'}.`);

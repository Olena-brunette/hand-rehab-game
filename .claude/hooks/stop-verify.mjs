// Stop: won't let a turn end with red code. The command comes from .claude/harness.json → verify.command
// (set by the architect in feature 000-project-setup). Until it is set, the hook does nothing.
import { execSync } from 'node:child_process';
import { readStdinJson, harnessConfig, git, ROOT, block } from './lib.mjs';

const input = readStdinJson();
if (input.stop_hook_active) process.exit(0); // already blocked once: don't loop

const verify = harnessConfig().verify ?? {};
if (!verify.command) process.exit(0);

if (verify.onlyWhenCodeChanged !== false) {
  const status = git(['status', '--porcelain']);
  const free = /^(specs|docs|\.claude|\.source-docs)\/|^[^/]+\.md$/;
  const changed = (status ?? '')
    .split('\n')
    .map((l) => l.slice(3).trim().replace(/^"|"$/g, ''))
    .filter((p) => p && !free.test(p));
  if (!changed.length) process.exit(0);
}

try {
  execSync(verify.command, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 540_000 });
} catch (e) {
  const tail = String((e.stdout ?? '') + (e.stderr ?? '')).split('\n').slice(-40).join('\n');
  block(`stop-verify: check "${verify.command}" failed. Fix it before ending the turn.\n${tail}`);
}
process.exit(0);

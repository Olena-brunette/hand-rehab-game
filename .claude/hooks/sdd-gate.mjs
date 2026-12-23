// PreToolUse (Edit|Write|NotebookEdit): code can't change without approved spec and plan and a tasks.md.
// Docs, specs and the harness itself (codeGate.freePaths in .claude/harness.json) are edited freely.
import { readStdinJson, relPath, harnessConfig, activeFeatureId, features, fileExists, SPECS, block } from './lib.mjs';
import { approvalState } from './check-approval.mjs';

const input = readStdinJson();
const ti = input.tool_input ?? {};
const target = relPath(ti.file_path ?? ti.notebook_path ?? ti.path);
if (!target) process.exit(0); // outside the project: not our concern

const cfg = harnessConfig().codeGate ?? {};
if (cfg.enabled === false) process.exit(0);

const free = cfg.freePaths ?? ['specs/', 'docs/', '.claude/'];
const isFree =
  free.some((p) => (p.endsWith('/') ? target.startsWith(p) : target === p)) ||
  (!target.includes('/') && target.toLowerCase().endsWith('.md'));
if (isFree) process.exit(0);

const active = activeFeatureId();
if (!active) {
  block(
    `SDD gate: "${target}" is code, and there is no active feature (specs/.active is empty).\n` +
      'Specification first: /sdd-specify, then /sdd-plan and /sdd-tasks. The project skeleton is feature 000-project-setup.'
  );
}

const feature = features().find((f) => f.id === active);
if (!feature) block(`SDD gate: active feature "${active}" not found in specs/features.json.`);

const missing = [];
for (const what of ['spec', 'plan']) {
  const s = approvalState(active, what);
  if (!s.ok) missing.push(s.reason.includes('/sdd-approve') ? s.reason : `${s.reason} (/sdd-approve ${active} ${what})`);
}
if (!fileExists(SPECS, active, 'tasks.md')) missing.push('tasks.md (/sdd-tasks)');
const allowed = cfg.allowedStatuses ?? ['tasks_ready', 'in_progress', 'verifying'];
if (!allowed.includes(feature.status)) missing.push(`feature status one of ${allowed.join('/')} (currently "${feature.status}")`);

if (missing.length) {
  block(`SDD gate: cannot change "${target}" for feature ${active}. Missing:\n- ` + missing.join('\n- '));
}
process.exit(0);

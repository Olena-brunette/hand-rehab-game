// PreToolUse (Edit|Write|NotebookEdit): code changes only inside a started run (Builder stage), on its branch,
// with the owner's design approval still current. Docs, specs and the harness itself (codeGate.freePaths) are edited freely.
import { readStdinJson, relPath, harnessConfig, activeFeatureId, features, block } from './lib.mjs';
import { approvalState } from './check-approval.mjs';
import { loadRun, currentBranch, isFreePath } from '../factory/state.mjs';

const input = readStdinJson();
const ti = input.tool_input ?? {};
const target = relPath(ti.file_path ?? ti.notebook_path ?? ti.path);
if (!target) process.exit(0); // outside the project (another folder or drive): not our concern

if (harnessConfig().codeGate?.enabled === false) process.exit(0);
if (isFreePath(target)) process.exit(0);

const active = activeFeatureId();
if (!active) {
  block(
    `SDD gate: "${target}" is code, and there is no active run (specs/.active is empty).\n` +
      'Code is written only inside a run: /factory-run <idea> → design gate → the run starts. The project skeleton is feature 000-project-setup.'
  );
}
if (!features().some((f) => f.id === active)) block(`SDD gate: active feature "${active}" not found in specs/features.json.`);

const missing = [];
for (const what of ['spec', 'plan']) {
  const s = approvalState(active, what);
  if (!s.ok) missing.push(`${s.reason} (owner: /sdd-approve ${active} design)`);
}
const run = loadRun(active);
if (!run) missing.push(`a started run (node .claude/factory/run.mjs start ${active})`);
else {
  if (run.state !== 'in_progress') missing.push(`run state in_progress (currently "${run.state}": ${run.nextAction})`);
  const br = currentBranch();
  if (br !== run.branch) missing.push(`branch ${run.branch} (currently on ${br})`);
}
if (missing.length) block(`SDD gate: cannot change "${target}" for ${active}. Missing:\n- ` + missing.join('\n- '));
process.exit(0);

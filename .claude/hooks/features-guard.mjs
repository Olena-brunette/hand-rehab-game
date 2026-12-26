// PostToolUse (Edit|Write): guard for the specs/features.json registry.
// Agents must not remove or rewrite criteria, and once a run exists its status and passes are owned by the control plane
// (.claude/factory/run.mjs), not by hand edits: state is not inferred from chat (03-runtime.md).
import { join } from 'node:path';
import { readStdinJson, relPath, readText, git, fileExists, SPECS, block } from './lib.mjs';
import { FEATURE_STATUSES, PRE_RUN_STATUSES, loadRun } from '../factory/state.mjs';

const input = readStdinJson();
const target = relPath(input.tool_input?.file_path);
if (target !== 'specs/features.json') process.exit(0);

let now;
try {
  now = JSON.parse(readText(join(SPECS, 'features.json')));
} catch (e) {
  block(`features-guard: specs/features.json is no longer valid JSON (${e.message}). Fix the file.`);
}
if (!Array.isArray(now?.features)) block('features-guard: specs/features.json must contain a "features" array.');

const problems = [];
const ids = new Set();
for (const f of now.features) {
  if (!/^\d{3}-[a-z0-9-]+$/.test(f.id ?? '')) problems.push(`invalid id "${f.id}"`);
  if (ids.has(f.id)) problems.push(`duplicate id ${f.id}`);
  ids.add(f.id);
  if (!FEATURE_STATUSES.includes(f.status)) problems.push(`${f.id}: unknown status "${f.status}" (allowed: ${FEATURE_STATUSES.join(', ')})`);
  const run = loadRun(f.id);
  if (run) {
    if (f.status !== run.state) problems.push(`${f.id}: status "${f.status}" but the run is "${run.state}" (status is set only by run.mjs)`);
    const allowed = new Set(run.state === 'done' ? [...run.acPasses, ...run.acManual] : run.acPasses);
    for (const a of f.acceptance ?? []) {
      if (a.passes === true && !allowed.has(a.id)) problems.push(`${f.id}/${a.id}: passes=true without a recorded Verifier PASS on the candidate`);
    }
  } else {
    if (!PRE_RUN_STATUSES.includes(f.status)) problems.push(`${f.id}: status "${f.status}" needs a run (node .claude/factory/run.mjs start ${f.id})`);
    if (f.status === 'approved' && !fileExists(SPECS, f.id, '.approvals.json')) problems.push(`${f.id}: "approved" is set only by the owner's /sdd-approve ${f.id} design`);
    for (const a of f.acceptance ?? []) if (a.passes === true) problems.push(`${f.id}/${a.id}: passes=true without a run`);
  }
}

// Compare with the last commit: features and criteria don't disappear, criterion text doesn't change after spec approval.
const headRaw = git(['show', 'HEAD:specs/features.json']);
if (headRaw) {
  let head = null;
  try { head = JSON.parse(headRaw); } catch {}
  for (const old of head?.features ?? []) {
    const cur = now.features.find((f) => f.id === old.id);
    if (!cur) { problems.push(`feature ${old.id} was removed (removing is not allowed; use run.mjs cancel or leave it in draft with notes)`); continue; }
    const specApproved = fileExists(SPECS, old.id, '.approvals.json') && readText(join(SPECS, old.id, '.approvals.json')).includes('"spec"');
    for (const oa of old.acceptance ?? []) {
      const ca = (cur.acceptance ?? []).find((a) => a.id === oa.id);
      if (!ca) problems.push(`${old.id}: criterion ${oa.id} was removed`);
      else if (specApproved && ca.text !== oa.text) problems.push(`${old.id}/${oa.id}: criterion text changed after spec approval (needs a new spec version and /sdd-approve)`);
    }
  }
}

if (problems.length) block('features-guard: invalid change to specs/features.json:\n- ' + problems.join('\n- ') + '\nRestore the previous content.');
process.exit(0);

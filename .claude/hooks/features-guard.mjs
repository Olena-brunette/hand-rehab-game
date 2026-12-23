// PostToolUse (Edit|Write): guard for the specs/features.json registry.
// From Anthropic's harness article: agents must not remove or rewrite criteria, only change their status.
import { join } from 'node:path';
import { readStdinJson, relPath, readText, git, fileExists, SPECS, block } from './lib.mjs';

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

const STATUSES = ['draft', 'clarified', 'specified', 'planned', 'tasks_ready', 'in_progress', 'verifying', 'done', 'blocked'];
const problems = [];
const ids = new Set();
for (const f of now.features) {
  if (!/^\d{3}-[a-z0-9-]+$/.test(f.id ?? '')) problems.push(`invalid id "${f.id}"`);
  if (ids.has(f.id)) problems.push(`duplicate id ${f.id}`);
  ids.add(f.id);
  if (!STATUSES.includes(f.status)) problems.push(`${f.id}: unknown status "${f.status}"`);
  for (const a of f.acceptance ?? []) {
    if (a.passes === true && !fileExists(SPECS, f.id, 'verification.md')) {
      problems.push(`${f.id}/${a.id}: passes=true without specs/${f.id}/verification.md (run /sdd-verify)`);
    }
  }
}

// Compare with the last commit: features and criteria don't disappear, criterion text doesn't change after spec approval.
const headRaw = git(['show', 'HEAD:specs/features.json']);
if (headRaw) {
  let head = null;
  try { head = JSON.parse(headRaw); } catch {}
  for (const old of head?.features ?? []) {
    const cur = now.features.find((f) => f.id === old.id);
    if (!cur) { problems.push(`feature ${old.id} was removed (removing is not allowed; set status "blocked" and give the reason in notes)`); continue; }
    const specApproved = fileExists(SPECS, old.id, '.approvals.json') && readText(join(SPECS, old.id, '.approvals.json')).includes('"spec"');
    for (const oa of old.acceptance ?? []) {
      const ca = (cur.acceptance ?? []).find((a) => a.id === oa.id);
      if (!ca) problems.push(`${old.id}: criterion ${oa.id} was removed`);
      else if (specApproved && ca.text !== oa.text) problems.push(`${old.id}/${oa.id}: criterion text changed after spec approval (needs a new /sdd-specify cycle and /sdd-approve)`);
    }
  }
}

if (problems.length) block('features-guard: invalid change to specs/features.json:\n- ' + problems.join('\n- ') + '\nRestore the previous content.');
process.exit(0);

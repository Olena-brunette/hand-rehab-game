// SessionStart: shows the orchestrator the SDD state, so a new session starts from facts, not guesses.
import { join } from 'node:path';
import { readdirSync } from 'node:fs';
import { ROOT, SPECS, activeFeatureId, features, approvals, readText, git, fileExists } from './lib.mjs';

const out = [];
out.push('## SDD state (session-start hook)');

let docs = [];
try {
  docs = readdirSync(join(ROOT, '.source-docs')).filter((f) => !f.startsWith('.') && f !== 'README.md');
} catch {}
out.push(`- Source documents in .source-docs/: ${docs.length}${docs.length ? '' : ' (waiting for documentation from the user)'}`);

const constitution = readText(join(SPECS, 'constitution.md'));
const constitutionReady = constitution && !/status:\s*draft-template/.test(constitution);
out.push(`- Constitution: ${constitutionReady ? 'ratified' : 'NOT filled in (run /sdd-ingest, then /sdd-constitution)'}`);

const list = features();
if (list.length) {
  out.push('- Features:');
  for (const f of list) {
    const ac = Array.isArray(f.acceptance) ? f.acceptance : [];
    const passed = ac.filter((a) => a.passes === true).length;
    const ap = approvals(f.id);
    out.push(
      `  - ${f.id} [${f.status}] AC ${passed}/${ac.length}` +
        ` spec:${ap.spec ? 'approved' : '—'} plan:${ap.plan ? 'approved' : '—'}`
    );
  }
} else {
  out.push('- No features in specs/features.json yet.');
}

const active = activeFeatureId();
out.push(`- Active feature (specs/.active): ${active ?? 'none'}`);
if (active && fileExists(SPECS, active, 'tasks.md')) {
  const tasks = readText(join(SPECS, active, 'tasks.md'));
  const open = (tasks.match(/^- \[ \] .+$/gm) || []).slice(0, 3);
  if (open.length) out.push('- Next open tasks:\n' + open.map((t) => '  ' + t).join('\n'));
}

const progress = readText(join(SPECS, 'progress.md'));
const entries = progress.split(/^## /m).slice(1);
if (entries.length) {
  out.push('- Latest progress.md entry:\n```\n## ' + entries[entries.length - 1].trim().slice(0, 1200) + '\n```');
}

const status = git(['status', '--short']);
if (status !== null) {
  const lines = status.trim().split('\n').filter(Boolean);
  out.push(`- Uncommitted changes: ${lines.length}`);
  const log = git(['log', '--oneline', '-5']);
  if (log) out.push('- Recent commits:\n```\n' + log.trim() + '\n```');
}

out.push('Check this state before starting new work. If you are unsure what to do next, start with /sdd-status.');
process.stdout.write(out.join('\n') + '\n');

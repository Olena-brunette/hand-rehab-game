// SessionStart: shows the Lead the factory state, so a new or resumed session continues from facts, not guesses.
import { join } from 'node:path';
import { readdirSync } from 'node:fs';
import { ROOT, SPECS, activeFeatureId, features, approvals, readText, git, fileExists } from './lib.mjs';
import { loadRun, summary, ACTIVE_STATES } from '../factory/state.mjs';

// Not customer domain documentation: the harness process spec lives here too and is skipped by /sdd-ingest.
const NOT_DOMAIN = new Set(['README.md', 'agent-factory-spec']);

const out = [];
out.push('## Factory state (session-start hook)');

let docs = [];
try {
  docs = readdirSync(join(ROOT, '.source-docs')).filter((f) => !f.startsWith('.') && !NOT_DOMAIN.has(f));
} catch {}
out.push(`- Domain documents in .source-docs/: ${docs.length}${docs.length ? '' : ' (waiting for the customer documentation)'}`);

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
    out.push(`  - ${f.id} [${f.status}] AC ${passed}/${ac.length} spec:${ap.spec ? '✔' : '—'} plan:${ap.plan ? '✔' : '—'} result:${ap.result ? '✔' : '—'}`);
  }
} else {
  out.push('- No features in specs/features.json yet.');
}

const active = activeFeatureId();
out.push(`- Active feature (specs/.active): ${active ?? 'none'}`);
const run = active ? loadRun(active) : null;
if (run) {
  out.push('- Run:\n```\n' + summary(run) + '\n```');
  if (ACTIVE_STATES.includes(run.state)) {
    out.push(`- The run is ACTIVE: continue it now with the factory-run procedure (.claude/skills/factory-run/SKILL.md) for ${active}, without asking the user.`);
  }
} else if (active && fileExists(SPECS, active, 'tasks.md')) {
  const open = (readText(join(SPECS, active, 'tasks.md')).match(/^- \[ \] .+$/gm) || []).slice(0, 3);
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
  out.push(`- Branch: ${(git(['rev-parse', '--abbrev-ref', 'HEAD']) ?? '?').trim()} · uncommitted changes: ${lines.length}`);
  const log = git(['log', '--oneline', '-5']);
  if (log) out.push('- Recent commits:\n```\n' + log.trim() + '\n```');
}

out.push('If unsure what to do next: /sdd-status. To hand over a feature: /factory-run <idea or NNN-slug>.');
process.stdout.write(out.join('\n') + '\n');

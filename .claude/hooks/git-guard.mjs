// PreToolUse (Bash): git actions that belong to the owner (05-security.md: no remote writes from agents,
// owner-controlled merge). Not a security boundary (see docs/harness.md → Limitations), a guard against accidents.
//   - push, history rewrites and destructive resets are always blocked;
//   - merge is allowed only of feat/<id> into the main branch after /sdd-approve <id> result, and only if the branch adds
//     nothing but specs/docs on top of the approved SHA;
//   - code is never committed on the main branch: it goes to feat/<id>.
import { readStdinJson, approvals, git, block } from './lib.mjs';
import { factoryConfig, isFreePath } from '../factory/state.mjs';

const cmd = String(readStdinJson().tool_input?.command ?? '');
if (!/\bgit\b/.test(cmd)) process.exit(0);

const cfg = factoryConfig();
const segments = cmd.split(/&&|\|\||;|\||\n/).map((s) => s.trim()).filter((s) => /^(\S+=\S+\s+)*git\b/.test(s));
const sub = (s) => s.replace(/^(\S+=\S+\s+)*git\s+((-C\s+\S+|-c\s+\S+)\s+)*/, '');

const FORBIDDEN = [
  [/^push\b/, 'push is an owner action (remote write). The owner pushes by hand.'],
  [/^reset\b.*--hard/, 'reset --hard destroys work; use a new commit (git revert) instead.'],
  [/^clean\b.*-[a-z]*f/, 'clean -f deletes untracked files.'],
  [/^branch\b.*(-D\b|--delete\b.*--force|--force\b.*--delete)/, 'force-deleting a branch is an owner action.'],
  [/^(rebase|filter-branch|filter-repo|update-ref|replace)\b/, 'rewriting history invalidates recorded candidate SHAs.'],
];

const branch = (git(['rev-parse', '--abbrev-ref', 'HEAD']) ?? '').trim();

for (const seg of segments) {
  const s = sub(seg);
  for (const [re, why] of FORBIDDEN) if (re.test(s)) block(`git-guard: "${seg}" is blocked: ${why}`);

  if (/^merge\b/.test(s)) {
    const m = s.match(new RegExp(`(?:^|\\s)(${cfg.branchPrefix.replace(/[/.]/g, '\\$&')}(\\d{3}-[a-z0-9-]+))(?:\\s|$)`));
    if (!m) block(`git-guard: only "git merge ${cfg.branchPrefix}<id>" is allowed, after the owner's /sdd-approve <id> result.`);
    const [, ref, id] = m;
    if (branch !== cfg.mainBranch) block(`git-guard: merge ${ref} only into ${cfg.mainBranch} (currently on ${branch}).`);
    // On the main branch the working-tree copy predates the run: read the approval committed on the feature branch.
    let onBranch = null;
    try { onBranch = JSON.parse(git(['show', `${ref}:specs/${id}/.approvals.json`]) ?? 'null'); } catch {}
    const approved = onBranch?.result?.sha ?? approvals(id).result?.sha;
    if (!approved) block(`git-guard: ${id} has no result approval. The owner accepts with /sdd-approve ${id} result.`);
    const tip = (git(['rev-parse', ref]) ?? '').trim();
    if (git(['merge-base', '--is-ancestor', approved, tip]) === null) block(`git-guard: approved SHA ${approved.slice(0, 7)} is not in ${ref}.`);
    const extra = (git(['diff', '--name-only', approved, tip]) ?? '').split('\n').filter(Boolean).filter((p) => !isFreePath(p, cfg));
    if (extra.length) block(`git-guard: ${ref} has code changes after the approved SHA ${approved.slice(0, 7)}: ${extra.slice(0, 5).join(', ')}. A new candidate needs all gates again.`);
  }

  if (/^commit\b/.test(s) && branch === cfg.mainBranch) {
    const staged = (git(['diff', '--cached', '--name-only']) ?? '').split('\n').filter(Boolean);
    const all = /\s(-a|--all)\b|\s-[a-z]*a[a-z]*\s/.test(` ${s} `);
    const dirty = all ? (git(['diff', '--name-only']) ?? '').split('\n').filter(Boolean) : [];
    const code = [...staged, ...dirty].filter((p) => !isFreePath(p, cfg));
    if (code.length) block(`git-guard: code is not committed on ${cfg.mainBranch} (${code.slice(0, 5).join(', ')}). It goes to ${cfg.branchPrefix}<id> through a run.`);
  }
  if (/^add\b/.test(s) && branch === cfg.mainBranch) {
    const targets = s.replace(/^add\s+/, '').split(/\s+/).filter((t) => t && !t.startsWith('-'));
    const wide = targets.length === 0 || targets.some((t) => t === '.' || t === '*') || /\s(-A|--all|-u)\b/.test(` ${s}`);
    const code = wide
      ? (git(['status', '--porcelain', '--untracked-files=all']) ?? '').split('\n').filter(Boolean).map((l) => l.slice(3)).filter((p) => !isFreePath(p, cfg))
      : targets.map((t) => t.replace(/^\.\//, '').replace(/^"|"$/g, '')).filter((p) => !isFreePath(p, cfg));
    if (code.length) block(`git-guard: code is not staged on ${cfg.mainBranch} (${code.slice(0, 5).join(', ')}). It goes to ${cfg.branchPrefix}<id> through a run.`);
  }
}
process.exit(0);

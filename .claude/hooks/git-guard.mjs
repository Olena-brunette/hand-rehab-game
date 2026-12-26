// PreToolUse (Bash): git and gh actions that belong to the owner (05-security.md: no unauthorized remote writes,
// owner-controlled merge). Not a security boundary (see docs/harness.md → Limitations), a guard against accidents.
//   - nothing is committed, pushed or merged into the main branch directly: main changes only through a merged PR;
//   - push is allowed only as `git push [-u] origin <branch>` to a non-main branch, never forced, never bare;
//   - a PR from feat/<id> is merged (`gh pr merge`) only after /sdd-approve <id> result, and only if the PR head adds
//     nothing but specs/docs on top of the approved SHA;
//   - history rewrites and destructive resets are always blocked.
import { execFileSync } from 'node:child_process';
import { readStdinJson, approvals, git, block } from './lib.mjs';
import { factoryConfig, isFreePath } from '../factory/state.mjs';

const cmd = String(readStdinJson().tool_input?.command ?? '');
if (!/\b(git|gh)\b/.test(cmd)) process.exit(0);

const cfg = factoryConfig();
const MAIN = cfg.mainBranch;
const parts = cmd.split(/&&|\|\||;|\||\n/).map((s) => s.trim()).filter(Boolean);
const stripEnv = (s) => s.replace(/^(\S+=\S+\s+)*/, '');
const gitSub = (s) => stripEnv(s).replace(/^git\s+((-C\s+\S+|-c\s+\S+)\s+)*/, '');
const isGit = (s) => /^git\b/.test(stripEnv(s));
const isGh = (s) => /^gh\b/.test(stripEnv(s));

const FORBIDDEN = [
  [/^reset\b.*--hard/, 'reset --hard destroys work; use a new commit (git revert) instead.'],
  [/^clean\b.*-[a-z]*f/, 'clean -f deletes untracked files.'],
  [/^branch\b.*(-D\b|--delete\b.*--force|--force\b.*--delete)/, 'force-deleting a branch is an owner action.'],
  [/^(rebase|filter-branch|filter-repo|update-ref|replace)\b/, 'rewriting history invalidates recorded candidate SHAs.'],
  [/^merge\b/, `local merges are not used: ${MAIN} changes only through a merged PR (gh pr merge after the owner's approval).`],
];

const branch = (git(['rev-parse', '--abbrev-ref', 'HEAD']) ?? '').trim();

/** Approved-result check for a feat/<id> head: approval exists, is an ancestor of the head, nothing but docs after it. */
function checkApprovedHead(id, headSha, label) {
  let onBranch = null;
  try { onBranch = JSON.parse(git(['show', `${headSha}:specs/${id}/.approvals.json`]) ?? 'null'); } catch {}
  const approved = onBranch?.result?.sha ?? approvals(id).result?.sha;
  if (!approved) block(`git-guard: ${id} has no result approval. The owner accepts with /sdd-approve ${id} result.`);
  if (git(['merge-base', '--is-ancestor', approved, headSha]) === null) block(`git-guard: approved SHA ${approved.slice(0, 7)} is not in ${label}.`);
  const extra = (git(['diff', '--name-only', approved, headSha]) ?? '').split('\n').filter(Boolean).filter((p) => !isFreePath(p, cfg));
  if (extra.length) block(`git-guard: ${label} has code changes after the approved SHA ${approved.slice(0, 7)}: ${extra.slice(0, 5).join(', ')}. A new candidate needs all gates again.`);
}

for (const seg of parts) {
  if (isGit(seg)) {
    const s = gitSub(seg);
    for (const [re, why] of FORBIDDEN) if (re.test(s)) block(`git-guard: "${seg}" is blocked: ${why}`);

    if (/^push\b/.test(s)) {
      const args = s.replace(/^push\b/, '').replace(/\s\d*[<>]{1,2}&?\s*\S+/g, '').trim().split(/\s+/).filter(Boolean);
      const flags = args.filter((a) => a.startsWith('-'));
      const pos = args.filter((a) => !a.startsWith('-'));
      if (flags.some((f) => !['-u', '--set-upstream'].includes(f))) block(`git-guard: "${seg}": only "git push [-u] origin <branch>" is allowed (no ${flags.join(' ')}).`);
      if (pos.length !== 2 || pos[0] !== 'origin') block(`git-guard: "${seg}": name the remote and branch explicitly: git push -u origin <branch>.`);
      const ref = pos[1];
      if (/[:+*]/.test(ref) || ref === 'HEAD') block(`git-guard: "${seg}": refspecs, force (+) and HEAD are not allowed; push a branch by name.`);
      if (ref === MAIN || ref === `refs/heads/${MAIN}`) block(`git-guard: pushing ${MAIN} is not allowed: ${MAIN} changes only through a merged PR.`);
    }

    if (/^commit\b/.test(s) && branch === MAIN) {
      block(`git-guard: nothing is committed on ${MAIN} directly. Work on a branch (feat/<id> in a run, chore/<topic> for the harness) and merge it through a PR.`);
    }
  }

  if (isGh(seg)) {
    const s = stripEnv(seg).replace(/^gh\s+/, '');
    const m = s.match(/^pr\s+merge\b(.*)$/);
    if (!m) continue;
    if (/--admin\b/.test(m[1])) block('git-guard: gh pr merge --admin bypasses branch protection.');
    const num = (m[1].match(/(?:^|\s)(\d+|https:\/\/\S+)(?:\s|$)/) ?? [])[1];
    let pr;
    try {
      // Test seam: the control-plane tests supply the PR metadata instead of calling GitHub.
      const out = process.env.FACTORY_TEST_GH_PR_JSON ?? execFileSync('gh', ['pr', 'view', ...(num ? [num] : []), '--json', 'headRefName,headRefOid,baseRefName'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 20_000 });
      pr = JSON.parse(out);
    } catch (e) {
      block(`git-guard: could not read the PR to check it (${String(e.message).split('\n')[0]}).`);
    }
    if (pr.baseRefName !== MAIN) continue;
    const fm = pr.headRefName.match(new RegExp(`^${cfg.branchPrefix.replace(/[/.]/g, '\\$&')}(\\d{3}-[a-z0-9-]+)$`));
    if (fm) {
      git(['fetch', '-q', 'origin', pr.headRefName]);
      checkApprovedHead(fm[1], pr.headRefOid, `PR head ${pr.headRefName}@${pr.headRefOid.slice(0, 7)}`);
    }
  }
}
process.exit(0);

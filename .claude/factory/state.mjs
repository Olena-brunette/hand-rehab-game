// Factory control plane: the authoritative run state machine of one feature (specs/<id>/run.json).
// Deterministic Node, no LLM, no dependencies. Agents never edit run.json by hand (permissions.deny);
// they move the run only through `node .claude/factory/run.mjs <command>`, which validates every transition.
//
// Protocol (from .source-docs/agent-factory-spec/03-runtime.md and 04-roles-and-workflows.md):
//   in_progress (Builder) → evidence_ready (candidate SHA) → verifying (Judge PASS) → reviewing (Verifier PASS)
//   → ready_for_owner (all Reviewers PASS on the same SHA) → done (owner approves the exact SHA).
//   Any FAIL → rework: attempt+1, back to in_progress, every earlier verdict invalid.
//   Same failure fingerprint twice → helper round required before the next candidate. Attempts > limit → blocked.
import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { execFileSync, execSync } from 'node:child_process';
import { ROOT, SPECS, readJson, readText, harnessConfig, approvals } from '../hooks/lib.mjs';
import { approvalState } from '../hooks/check-approval.mjs';

export const STATES = [
  'in_progress', 'evidence_ready', 'verifying', 'reviewing', 'ready_for_owner', 'done', 'blocked', 'paused', 'cancelled',
];
/** States in which the Lead must keep working without the owner. */
export const ACTIVE_STATES = ['in_progress', 'evidence_ready', 'verifying', 'reviewing'];
export const TERMINAL_STATES = ['done', 'cancelled'];
/** Feature statuses before a run exists (set by the Lead and the approve hook). */
export const PRE_RUN_STATUSES = ['draft', 'clarified', 'designed', 'approved'];
export const FEATURE_STATUSES = [...PRE_RUN_STATUSES, ...STATES];

const DEFAULTS = {
  mainBranch: 'main',
  branchPrefix: 'feat/',
  requiredReviewers: ['code-reviewer', 'clinical-safety-reviewer', 'ux-accessibility-reviewer'],
  limits: {
    maxAttempts: 3,
    escalateSameFailureAfter: 2,
    maxHelpers: 3,
    maxAutoContinues: 40,
    maxRunMinutes: 480,
    maxWaitMinutes: 90,
  },
};

export class FactoryError extends Error {}
const fail = (msg) => { throw new FactoryError(msg); };

export function factoryConfig() {
  const h = harnessConfig();
  const f = h.factory ?? {};
  return {
    ...DEFAULTS,
    ...f,
    limits: { ...DEFAULTS.limits, ...(f.limits ?? {}) },
    judge: { setup: null, commands: [], timeoutSeconds: 900, ...(h.judge ?? {}) },
    freePaths: h.codeGate?.freePaths ?? ['specs/', 'docs/', '.claude/'],
  };
}

// ---------- git ----------
function g(args, opts = {}) {
  return execFileSync('git', args, { cwd: opts.cwd ?? ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
function gTry(args, opts) {
  try { return g(args, opts); } catch { return null; }
}
export const currentBranch = () => gTry(['rev-parse', '--abbrev-ref', 'HEAD']);
export const headSha = () => gTry(['rev-parse', 'HEAD']);

/** Paths that are not product code: specs, docs, the harness itself, root *.md. Same rule as the code gate. */
export function isFreePath(p, cfg = factoryConfig()) {
  return cfg.freePaths.some((f) => (f.endsWith('/') ? p.startsWith(f) : p === f)) ||
    (!p.includes('/') && p.toLowerCase().endsWith('.md'));
}

function porcelainPaths() {
  let out = '';
  try { // not trimmed: the first porcelain line starts with a meaningful space
    out = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {}
  return out.split('\n').filter((l) => l.trim()).map((l) => l.slice(3).replace(/^"|"$/g, '').split(' -> ').pop());
}
/** Code paths changed since `sha`: committed after it, or uncommitted in the working tree. */
export function codeChangesSince(sha) {
  const cfg = factoryConfig();
  const committed = (gTry(['diff', '--name-only', sha, 'HEAD']) ?? '').split('\n').filter(Boolean);
  return [...new Set([...committed, ...porcelainPaths()])].filter((p) => !isFreePath(p, cfg));
}
export const dirtyCodePaths = () => porcelainPaths().filter((p) => !isFreePath(p));

// ---------- files ----------
export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
export const runPath = (id) => join(SPECS, id, 'run.json');
export const loadRun = (id) => readJson(runPath(id), null);

function writeJsonAtomic(path, data) {
  const tmp = path + '.tmp';
  writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
  renameSync(tmp, path);
}

export function allRuns() {
  let dirs = [];
  try { dirs = readdirSync(SPECS, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch {}
  return dirs.map(loadRun).filter(Boolean);
}

function featureEntry(id) {
  const data = readJson(join(SPECS, 'features.json'), { features: [] });
  return { data, feature: (data.features ?? []).find((f) => f.id === id) };
}

/** features.json mirrors the run: status = run.state, passes only for criteria with recorded evidence. */
function syncFeature(run) {
  const path = join(SPECS, 'features.json');
  const { data, feature } = featureEntry(run.featureId);
  if (!feature) return;
  feature.status = run.state;
  const passed = new Set(run.state === 'done' ? [...run.acPasses, ...run.acManual] : run.acPasses);
  for (const ac of feature.acceptance ?? []) ac.passes = passed.has(ac.id);
  writeJsonAtomic(path, data);
}

function save(run, type, data = {}, from = run.state) {
  run.version = (run.version ?? 0) + 1;
  run.updatedAt = new Date().toISOString();
  run.waiting = null;
  run.events.push({ seq: run.events.length + 1, at: run.updatedAt, type, from, to: run.state, ...data });
  run.nextAction = nextAction(run);
  writeJsonAtomic(runPath(run.featureId), run);
  syncFeature(run);
  return run;
}

function mustLoad(id) {
  const run = loadRun(id);
  if (!run) fail(`No run for ${id}. Start it with: node .claude/factory/run.mjs start ${id}`);
  return run;
}
function mustState(run, ...states) {
  if (!states.includes(run.state)) fail(`${run.featureId} is "${run.state}", expected ${states.join(' or ')}. Next action: ${run.nextAction}`);
}

// ---------- next action (what the Lead does now) ----------
export function nextAction(run) {
  const cfg = factoryConfig();
  const id = run.featureId;
  switch (run.state) {
    case 'in_progress':
      if (run.escalation?.required) {
        return `Escalation: same failure "${run.escalation.required}" repeated. Brief up to ${cfg.limits.maxHelpers} helper agents in parallel, ` +
          `pick ONE hypothesis, write specs/${id}/reviews/helpers-a${run.attempt}.md, then: run.mjs escalated ${id} --file specs/${id}/reviews/helpers-a${run.attempt}.md`;
      }
      return `Builder (attempt ${run.attempt}): implement the open tasks in specs/${id}/tasks.md one at a time, a commit per task on ${run.branch}; ` +
        `when none are open: run.mjs candidate ${id}`;
    case 'evidence_ready':
      return `Judge: run.mjs judge ${id}`;
    case 'verifying':
      return `Verifier: brief qa-evaluator on candidate ${run.candidate.sha.slice(0, 7)} (spec_sha256 ${run.specSha256.slice(0, 12)}…), ` +
        `then: run.mjs verdict ${id} verifier --file specs/${id}/verification.md`;
    case 'reviewing': {
      const missing = run.requiredReviewers.filter((r) => !run.gates.reviewers?.[r]);
      return `Reviewers on candidate ${run.candidate.sha.slice(0, 7)}: ${missing.join(', ')} (in parallel; browser ones one at a time). ` +
        `Save each report to specs/${id}/reviews/final-<name>.md, then for each: run.mjs verdict ${id} reviewer:<name> --file <report>`;
    }
    case 'ready_for_owner':
      return `Owner: review candidate ${run.candidate.sha.slice(0, 7)} (branch ${run.branch}) and type /sdd-approve ${id} result. The Lead stops here.`;
    case 'blocked':
      return `Owner: resolve "${run.blockedReason}", then: ! node .claude/factory/run.mjs resume ${id}. The Lead stops here.`;
    case 'paused':
      return `Owner: ! node .claude/factory/run.mjs resume ${id}. The Lead stops here.`;
    case 'done':
      return `Done. A PR from ${run.branch} into ${cfg.mainBranch} may be merged; its head must add only specs/docs on top of ${run.candidate.sha.slice(0, 7)}.`;
    case 'cancelled':
      return 'Cancelled. A new run needs a new start.';
    default:
      return 'Unknown state';
  }
}

// ---------- transitions ----------
export function start(id, { reviewers } = {}) {
  const cfg = factoryConfig();
  const { feature } = featureEntry(id);
  if (!feature) fail(`Feature ${id} is not in specs/features.json.`);
  if (!(feature.acceptance ?? []).length) fail(`${id} has no acceptance criteria in specs/features.json.`);
  for (const what of ['spec', 'plan']) {
    const s = approvalState(id, what);
    if (!s.ok) fail(`Owner gate missing: ${s.reason}. The owner approves with /sdd-approve ${id} design.`);
  }
  const tasks = readText(join(SPECS, id, 'tasks.md'), null);
  if (tasks === null) fail(`specs/${id}/tasks.md does not exist.`);

  const existing = loadRun(id);
  if (existing && !TERMINAL_STATES.includes(existing.state)) fail(`${id} already has a run in state "${existing.state}". Next action: ${existing.nextAction}`);
  const other = allRuns().find((r) => r.featureId !== id && !TERMINAL_STATES.includes(r.state));
  if (other) fail(`One feature at a time: ${other.featureId} is "${other.state}". Finish it first (${other.nextAction}).`);

  const branch = cfg.branchPrefix + id;
  const cur = currentBranch();
  if (cur !== cfg.mainBranch && cur !== branch) fail(`Start from ${cfg.mainBranch} (currently on ${cur}).`);
  const dirty = dirtyCodePaths();
  if (dirty.length) fail(`Uncommitted code changes: ${dirty.slice(0, 5).join(', ')}. The baseline must be clean.`);

  const baseSha = headSha();
  if (cur !== branch) {
    if (gTry(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`])) g(['switch', branch]);
    else g(['switch', '-c', branch]);
  }
  // The approved design becomes the first commit of the branch: the run is reproducible from git alone.
  const designPaths = ['specs', 'docs'].filter((p) => existsSync(join(ROOT, p)));
  if (designPaths.length) g(['add', '-A', '--', ...designPaths]);
  if (gTry(['diff', '--cached', '--quiet']) === null) g(['commit', '-q', '-m', `docs(${id}): approved design (spec, plan, tasks)`]);

  writeFileSync(join(SPECS, '.active'), id + '\n');
  const now = new Date().toISOString();
  const run = {
    schemaVersion: 1,
    featureId: id,
    mode: 'auto',
    state: 'in_progress',
    branch,
    baseSha,
    specSha256: approvals(id).spec.sha256,
    planSha256: approvals(id).plan.sha256,
    requiredReviewers: reviewers?.length ? reviewers : cfg.requiredReviewers,
    startedAt: now,
    budgetWindowStart: now,
    attempt: 1,
    candidate: null,
    gates: { judge: null, verifier: null, reviewers: {} },
    acPasses: [],
    acManual: [],
    failures: [],
    escalation: { required: null, done: [] },
    autoContinues: 0,
    waiting: null,
    blockedReason: null,
    resumeTo: null,
    version: 0,
    events: [],
  };
  return save(run, 'RunStarted', { baseSha, branch }, 'approved');
}

export function candidate(id) {
  const run = mustLoad(id);
  mustState(run, 'in_progress');
  if (run.escalation?.required) fail(`A helper round is required first. ${nextAction(run)}`);
  if (currentBranch() !== run.branch) fail(`Not on ${run.branch} (currently ${currentBranch()}).`);
  const dirty = dirtyCodePaths();
  if (dirty.length) fail(`Uncommitted code: ${dirty.slice(0, 5).join(', ')}. The candidate is a commit, not a working tree.`);
  const open = (readText(join(SPECS, id, 'tasks.md')).match(/^\s*- \[ \] .+$/gm) ?? []);
  if (open.length) fail(`Open tasks remain:\n${open.slice(0, 5).join('\n')}`);
  const sha = headSha();
  if (!codeChangesSince(run.baseSha).length) fail(`No code changes since base ${run.baseSha.slice(0, 7)}.`);
  run.candidate = { sha, tree: g(['rev-parse', 'HEAD^{tree}']), attempt: run.attempt, at: new Date().toISOString() };
  run.gates = { judge: null, verifier: null, reviewers: {} };
  run.acPasses = [];
  run.acManual = [];
  const from = run.state;
  run.state = 'evidence_ready';
  return save(run, 'CandidateSubmitted', { sha }, from);
}

function assertCandidateFresh(run) {
  const changed = codeChangesSince(run.candidate.sha);
  if (changed.length) fail(`Candidate ${run.candidate.sha.slice(0, 7)} is stale: code changed after it (${changed.slice(0, 5).join(', ')}). ` +
    'Verdicts apply only to the exact SHA.');
}

function rework(run, stage, fingerprint, summary) {
  const cfg = factoryConfig();
  const from = run.state;
  run.failures.push({ attempt: run.attempt, stage, fingerprint, summary, sha: run.candidate?.sha ?? null, at: new Date().toISOString() });
  run.attempt += 1;
  run.candidate = null;
  run.gates = { judge: null, verifier: null, reviewers: {} };
  run.acPasses = [];
  run.acManual = [];
  if (run.attempt > cfg.limits.maxAttempts) {
    run.state = 'blocked';
    run.blockedReason = `attempt limit ${cfg.limits.maxAttempts} reached; last failure ${stage}: ${fingerprint}`;
    run.resumeTo = 'in_progress';
    return save(run, 'TaskBlocked', { stage, fingerprint, summary }, from);
  }
  run.state = 'in_progress';
  const same = run.failures.filter((f) => f.fingerprint === fingerprint).length;
  if (same >= cfg.limits.escalateSameFailureAfter && !run.escalation.done.includes(fingerprint)) run.escalation.required = fingerprint;
  return save(run, 'TaskRework', { stage, fingerprint, summary }, from);
}

function blockRun(run, reason, type = 'TaskBlocked') {
  const from = run.state;
  run.resumeTo = from;
  run.state = 'blocked';
  run.blockedReason = reason;
  return save(run, type, { reason }, from);
}

const tail = (s, n = 60) => String(s ?? '').split('\n').slice(-n).join('\n');

export function judge(id) {
  const cfg = factoryConfig();
  const run = mustLoad(id);
  mustState(run, 'evidence_ready');
  assertCandidateFresh(run);
  const commands = cfg.judge.commands ?? [];
  if (!commands.length) {
    return blockRun(run, 'Judge has no checks: set judge.commands in .claude/harness.json (the architect does this in 000-project-setup)');
  }
  const sha = run.candidate.sha;
  const dir = mkdtempSync(join(tmpdir(), `factory-judge-${sha.slice(0, 7)}-`));
  const results = [];
  let checkoutOk = false;
  try {
    g(['worktree', 'add', '--detach', '--force', dir, sha]);
    checkoutOk = g(['rev-parse', 'HEAD'], { cwd: dir }) === sha;
    const steps = [...(cfg.judge.setup ? [{ name: 'setup', cmd: cfg.judge.setup }] : []),
      ...commands.map((c) => (typeof c === 'string' ? { name: c, cmd: c } : c))];
    for (const step of steps) {
      const t0 = Date.now();
      let exit = 0; let out = ''; let timedOut = false;
      try {
        out = execSync(step.cmd, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
          timeout: cfg.judge.timeoutSeconds * 1000, env: { ...process.env, CI: '1' } });
      } catch (e) {
        timedOut = e.code === 'ETIMEDOUT' || e.signal === 'SIGTERM';
        exit = typeof e.status === 'number' ? e.status : null;
        out = (e.stdout ?? '') + (e.stderr ?? '');
      }
      results.push({ name: step.name, cmd: step.cmd, exit, timedOut, ms: Date.now() - t0, outputTail: tail(out) });
      if (step.name === 'setup' && exit !== 0) break; // nothing else can run meaningfully
    }
  } catch (e) {
    results.push({ name: 'checkout', cmd: `git worktree add ${sha}`, exit: null, timedOut: false, ms: 0, outputTail: tail(e.message) });
  } finally {
    gTry(['worktree', 'remove', '--force', dir]);
    try { rmSync(dir, { recursive: true, force: true }); } catch {}
    gTry(['worktree', 'prune']);
  }
  const pass = checkoutOk && results.length > 0 && results.every((r) => r.exit === 0 && !r.timedOut);
  const evidence = { kind: 'judge', featureId: id, sha, tree: run.candidate.tree, attempt: run.attempt, at: new Date().toISOString(),
    cleanCheckout: checkoutOk, result: pass ? 'PASS' : 'FAIL', results };
  const evDir = join(SPECS, id, 'evidence');
  mkdirSync(evDir, { recursive: true });
  const evRel = `specs/${id}/evidence/judge-${sha.slice(0, 7)}-a${run.attempt}.json`;
  const evText = JSON.stringify(evidence, null, 2) + '\n';
  writeFileSync(join(ROOT, evRel), evText);
  const summary = results.map((r) => `${r.name}: exit ${r.exit}${r.timedOut ? ' (timeout)' : ''}`).join('; ');
  if (!pass) {
    const failed = results.filter((r) => r.exit !== 0 || r.timedOut).map((r) => r.name);
    return rework(run, 'judge', `judge:${checkoutOk ? failed.join(',') : 'checkout'}`, `${summary} — evidence ${evRel}`);
  }
  run.gates.judge = { result: 'PASS', sha, evidence: evRel, evidenceSha256: sha256(evText), summary, at: evidence.at };
  const from = run.state;
  run.state = 'verifying';
  return save(run, 'JudgeCompleted', { result: 'PASS', evidence: evRel }, from);
}

/** A verdict is a fenced block ```json factory-verdict {…}``` inside the verifier's or reviewer's report. */
export function parseVerdictBlock(text) {
  const m = String(text).match(/```json[ \t]+factory-verdict[^\n]*\n([\s\S]*?)```/);
  if (!m) fail('No ```json factory-verdict``` block in the report.');
  try { return JSON.parse(m[1]); } catch (e) { fail(`factory-verdict block is not valid JSON: ${e.message}`); }
}

const REVIEW_MAP = { PASS: 'PASS', APPROVE: 'PASS', PASS_WITH_NOTES: 'PASS', FAIL: 'FAIL', REQUEST_CHANGES: 'FAIL', BLOCKED: 'BLOCKED' };
const AC_VALUES = ['PASS', 'FAIL', 'BLOCKED', 'UNVERIFIED', 'MANUAL', 'NOT_APPLICABLE'];

export function verdict(id, role, file) {
  const run = mustLoad(id);
  const isVerifier = role === 'verifier';
  const reviewer = role.startsWith('reviewer:') ? role.slice('reviewer:'.length) : null;
  if (!isVerifier && !reviewer) fail(`Role must be "verifier" or "reviewer:<name>", got "${role}".`);
  mustState(run, isVerifier ? 'verifying' : 'reviewing');
  if (reviewer && !run.requiredReviewers.includes(reviewer)) fail(`${reviewer} is not a required reviewer (${run.requiredReviewers.join(', ')}).`);
  const text = readText(join(ROOT, file), null);
  if (text === null) fail(`Report ${file} does not exist.`);
  const v = parseVerdictBlock(text);
  if (v.role !== role) fail(`Block role "${v.role}" does not match "${role}".`);
  const vsha = String(v.candidate_sha ?? '');
  if (vsha.length < 7 || !run.candidate.sha.startsWith(vsha)) fail(`Verdict is for ${vsha || '<none>'}, candidate is ${run.candidate.sha}. A verdict counts only on the exact SHA.`);
  assertCandidateFresh(run);
  const spec = approvalState(id, 'spec');
  if (!spec.ok) return blockRun(run, `spec approval no longer current: ${spec.reason}`);
  const record = { sha: run.candidate.sha, file, fileSha256: sha256(text), at: new Date().toISOString(), summary: String(v.summary ?? '').slice(0, 500) };

  if (isVerifier) {
    if (v.spec_sha256 !== run.specSha256) fail(`Verdict spec_sha256 does not match the approved spec (${run.specSha256}).`);
    const { feature } = featureEntry(id);
    const ids = (feature?.acceptance ?? []).map((a) => a.id);
    const crit = v.criteria ?? {};
    const by = (val) => ids.filter((a) => String(crit[a] ?? 'MISSING').toUpperCase() === val);
    const bad = ids.filter((a) => !AC_VALUES.includes(String(crit[a] ?? 'MISSING').toUpperCase()));
    const failed = by('FAIL');
    if (failed.length) return rework(run, 'verifier', v.fingerprint || `verifier:${failed.join(',')}`, `${failed.join(', ')} FAIL — ${file}`);
    const stuck = [...by('BLOCKED'), ...by('UNVERIFIED'), ...bad];
    if (stuck.length) return blockRun(run, `verifier could not decide ${stuck.join(', ')} (BLOCKED/UNVERIFIED/missing) — ${file}`);
    run.gates.verifier = { result: 'PASS', ...record, criteria: crit };
    run.acPasses = by('PASS');
    run.acManual = [...by('MANUAL'), ...by('NOT_APPLICABLE')];
    const from = run.state;
    run.state = 'reviewing';
    return save(run, 'VerificationSubmitted', { result: 'PASS', file }, from);
  }

  const result = REVIEW_MAP[String(v.verdict ?? '').toUpperCase()];
  if (!result) fail(`Reviewer verdict must be PASS, PASS_WITH_NOTES, FAIL or BLOCKED, got "${v.verdict}".`);
  if (result === 'FAIL') return rework(run, `reviewer:${reviewer}`, v.fingerprint || `reviewer:${reviewer}`, `${reviewer} FAIL — ${file}`);
  if (result === 'BLOCKED') return blockRun(run, `${reviewer} BLOCKED — ${file}`);
  run.gates.reviewers[reviewer] = { result, ...record };
  const from = run.state;
  if (run.requiredReviewers.every((r) => run.gates.reviewers[r]?.result === 'PASS')) run.state = 'ready_for_owner';
  return save(run, 'ReviewSubmitted', { reviewer, result, file }, from);
}

export function escalated(id, file) {
  const cfg = factoryConfig();
  const run = mustLoad(id);
  mustState(run, 'in_progress');
  if (!run.escalation.required) fail('No helper round is required.');
  const text = readText(join(ROOT, file ?? ''), null);
  if (text === null) fail(`Helper round report ${file} does not exist.`);
  const helpers = (text.match(/^##\s+Hypothesis\b/gim) ?? []).length;
  if (helpers < 1) fail('The report must contain at least one "## Hypothesis …" section per helper.');
  if (helpers > cfg.limits.maxHelpers) fail(`At most ${cfg.limits.maxHelpers} helpers (found ${helpers}).`);
  if (!/^##\s+Chosen\b/im.test(text)) fail('The report must contain a "## Chosen" section: the one hypothesis the Builder implements.');
  const fp = run.escalation.required;
  run.escalation.done.push(fp);
  run.escalation.required = null;
  return save(run, 'HelperRoundCompleted', { fingerprint: fp, file, helpers });
}

export function block(id, reason) {
  const run = mustLoad(id);
  if (!reason) fail('A reason is required.');
  mustState(run, ...ACTIVE_STATES);
  return blockRun(run, reason);
}

export function pause(id) {
  const run = mustLoad(id);
  mustState(run, ...ACTIVE_STATES);
  const from = run.state;
  run.resumeTo = from;
  run.state = 'paused';
  return save(run, 'RunPaused', {}, from);
}

/** Owner only (permissions deny it to agents): back to the state the run was blocked or paused in, with a fresh budget window. */
export function resume(id) {
  const run = mustLoad(id);
  mustState(run, 'blocked', 'paused');
  const from = run.state;
  const cfg = factoryConfig();
  run.state = run.resumeTo && ACTIVE_STATES.includes(run.resumeTo) ? run.resumeTo : 'in_progress';
  if (run.state === 'in_progress' && run.attempt > cfg.limits.maxAttempts) run.attempt = cfg.limits.maxAttempts; // owner grants one more try
  if (['evidence_ready', 'verifying', 'reviewing'].includes(run.state) && !run.candidate) run.state = 'in_progress';
  run.blockedReason = null;
  run.resumeTo = null;
  run.autoContinues = 0;
  run.budgetWindowStart = new Date().toISOString();
  return save(run, 'RunResumed', {}, from);
}

export function cancel(id) {
  const run = mustLoad(id);
  if (TERMINAL_STATES.includes(run.state)) fail(`${id} is already ${run.state}.`);
  const from = run.state;
  run.state = 'cancelled';
  return save(run, 'RunCancelled', {}, from);
}

/** The Lead records that it is waiting for a background agent, so the stop guard lets the turn end. */
export function wait(id, what) {
  const run = mustLoad(id);
  mustState(run, ...ACTIVE_STATES);
  run.waiting = { for: what || 'background agent', at: new Date().toISOString() };
  writeJsonAtomic(runPath(id), run);
  return run;
}

/** Called only by the approve hook on `/sdd-approve <id> result`: the owner accepted the exact candidate SHA. */
export function close(id, approvedSha) {
  const run = mustLoad(id);
  mustState(run, 'ready_for_owner');
  if (approvedSha !== run.candidate.sha) fail(`Approval is for ${approvedSha}, candidate is ${run.candidate.sha}.`);
  const from = run.state;
  run.state = 'done';
  const active = join(SPECS, '.active');
  if (existsSync(active) && readText(active).trim() === id) writeFileSync(active, '');
  save(run, 'OwnerAccepted', { sha: approvedSha }, from);
  // run.json is local working state (gitignored); the tracked record of the finished run goes into git with the merge.
  writeJsonAtomic(join(SPECS, id, 'run-record.json'), run);
  return run;
}

/** Used by the stop guard (trusted hook code). */
export function recordAutoContinue(id) {
  const run = mustLoad(id);
  run.autoContinues = (run.autoContinues ?? 0) + 1;
  writeJsonAtomic(runPath(id), run);
  return run;
}
export function blockForLimit(id, reason) {
  return blockRun(mustLoad(id), reason, 'BudgetExhausted');
}

export function summary(run) {
  const lines = [
    `${run.featureId}: ${run.state} · attempt ${run.attempt} · branch ${run.branch}` +
      (run.candidate ? ` · candidate ${run.candidate.sha.slice(0, 7)}` : ''),
  ];
  const gt = run.gates ?? {};
  if (gt.judge || gt.verifier || Object.keys(gt.reviewers ?? {}).length) {
    lines.push(`gates: judge ${gt.judge?.result ?? '—'} · verifier ${gt.verifier?.result ?? '—'} · reviewers ` +
      run.requiredReviewers.map((r) => `${r} ${gt.reviewers?.[r]?.result ?? '—'}`).join(', '));
  }
  if (run.failures.length) lines.push(`failures: ${run.failures.map((f) => `a${f.attempt} ${f.fingerprint}`).join('; ')}`);
  if (run.blockedReason) lines.push(`blocked: ${run.blockedReason}`);
  if (run.waiting) lines.push(`waiting for: ${run.waiting.for} since ${run.waiting.at}`);
  lines.push(`next: ${run.nextAction}`);
  return lines.join('\n');
}

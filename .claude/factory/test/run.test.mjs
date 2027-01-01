// Deterministic tests of the factory control plane and hooks on a throwaway git repo. No LLM, no network.
//   node --test .claude/factory/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname, parse } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, '..', '..'); // .claude/
const ID = '001-demo';

function fixture({ judge = ['node check.js'], reviewers = ['code-reviewer', 'clinical-safety-reviewer'], limits = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'factory-test-'));
  mkdirSync(join(root, '.claude'), { recursive: true });
  cpSync(join(SRC, 'hooks'), join(root, '.claude', 'hooks'), { recursive: true });
  cpSync(join(SRC, 'factory'), join(root, '.claude', 'factory'), { recursive: true, filter: (p) => !p.includes(`${join('factory', 'test')}`) });
  writeFileSync(join(root, '.claude', 'harness.json'), JSON.stringify({
    codeGate: { enabled: true, freePaths: ['specs/', 'docs/', '.claude/', '.gitignore'] },
    factory: { mainBranch: 'main', branchPrefix: 'feat/', requiredReviewers: reviewers, limits: { maxAttempts: 3, escalateSameFailureAfter: 2, maxHelpers: 3, maxAutoContinues: 3, maxRunMinutes: 480, maxWaitMinutes: 90, ...limits } },
    judge: { setup: null, commands: judge, timeoutSeconds: 60 },
  }));
  writeFileSync(join(root, '.gitignore'), 'specs/.active\nspecs/*/run.json\nspecs/*/run.json.tmp\nspecs/*/evidence/\n');
  writeFileSync(join(root, 'check.js'), "const ok = require('./src/app.js').ok; console.log('ok=' + ok); process.exit(ok ? 0 : 1);\n");
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src', 'app.js'), 'module.exports = { ok: false };\n');
  mkdirSync(join(root, 'specs', ID), { recursive: true });
  writeFileSync(join(root, 'specs', 'features.json'), JSON.stringify({ features: [{ id: ID, title: 'Demo', status: 'designed', acceptance: [
    { id: 'AC-1', text: 'When x, the system shall y', passes: false },
    { id: 'AC-2', text: 'When camera, the system shall z', passes: false },
  ] }] }, null, 2));
  writeFileSync(join(root, 'specs', ID, 'spec.md'), '# Spec\nAC-1, AC-2\n');
  writeFileSync(join(root, 'specs', ID, 'plan.md'), '# Plan\n');
  writeFileSync(join(root, 'specs', ID, 'tasks.md'), '- [ ] T-001 make ok true — AC: AC-1\n');
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'factory-test');
  git('config', 'core.autocrlf', 'false');
  git('add', '-A');
  git('commit', '-q', '-m', 'base');

  const env = { ...process.env, CLAUDE_PROJECT_DIR: root };
  const node = (script, args = [], input = '') => spawnSync(process.execPath, [join(root, '.claude', script), ...args], { cwd: root, env, input, encoding: 'utf8' });
  const run = (...args) => node('factory/run.mjs', args);
  const hook = (name, payload) => node(`hooks/${name}`, [], JSON.stringify(payload ?? {}));
  const hookEnv = (name, payload, extra) => spawnSync(process.execPath, [join(root, '.claude', 'hooks', name)], { cwd: root, env: { ...env, ...extra }, input: JSON.stringify(payload ?? {}), encoding: 'utf8' });
  const state = () => JSON.parse(readFileSync(join(root, 'specs', ID, 'run.json'), 'utf8'));
  const feature = () => JSON.parse(readFileSync(join(root, 'specs', 'features.json'), 'utf8')).features[0];
  const write = (rel, text) => { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text); };
  const tick = () => write(`specs/${ID}/tasks.md`, readFileSync(join(root, 'specs', ID, 'tasks.md'), 'utf8').replace(/- \[ \]/g, '- [x]'));
  const build = (ok, msg = 'T-001') => { write('src/app.js', `module.exports = { ok: ${ok} }; // ${Math.random()}\n`); tick(); git('add', '-A'); git('commit', '-q', '-m', msg); };
  const verdictFile = (rel, block) => write(rel, `# Report\n\n\`\`\`json factory-verdict\n${JSON.stringify(block, null, 2)}\n\`\`\`\n`);
  const approve = (what) => node('hooks/approve.mjs', [ID, what]);
  const fromHook = (prompt) => node('hooks/approve.mjs', ['--from-hook'], JSON.stringify({ prompt }));
  return { root, git, run, hook, hookEnv, state, feature, write, build, tick, verdictFile, approve, fromHook };
}

function toReviewing(fx) {
  fx.approve('design');
  assert.equal(fx.run('start', ID).status, 0);
  fx.build(true);
  assert.equal(fx.run('candidate', ID).status, 0);
  assert.equal(fx.run('judge', ID).status, 0, 'judge passes');
  const s = fx.state();
  fx.verdictFile(`specs/${ID}/verification.md`, { role: 'verifier', candidate_sha: s.candidate.sha, spec_sha256: s.specSha256, criteria: { 'AC-1': 'PASS', 'AC-2': 'MANUAL' } });
  const r = fx.run('verdict', ID, 'verifier', '--file', `specs/${ID}/verification.md`);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fx.state().state, 'reviewing');
  return fx.state();
}

test('start needs the owner design approval, then creates the branch and commits the design', () => {
  const fx = fixture();
  const r1 = fx.run('start', ID);
  assert.equal(r1.status, 1);
  assert.match(r1.stderr, /Owner gate missing/);
  assert.equal(fx.approve('design').status, 0);
  assert.equal(fx.feature().status, 'approved');
  const r2 = fx.run('start', ID);
  assert.equal(r2.status, 0, r2.stderr);
  assert.equal(fx.git('rev-parse', '--abbrev-ref', 'HEAD'), `feat/${ID}`);
  assert.equal(fx.state().state, 'in_progress');
  assert.equal(fx.feature().status, 'in_progress');
  assert.match(fx.git('log', '-1', '--format=%s'), /approved design/);
});

test('candidate refuses open tasks and uncommitted code; judge FAIL on a clean checkout means rework', () => {
  const fx = fixture();
  fx.approve('design');
  fx.run('start', ID);
  assert.match(fx.run('candidate', ID).stderr, /Open tasks remain/);
  fx.write('src/app.js', 'module.exports = { ok: false }; // wip\n');
  fx.tick();
  assert.match(fx.run('candidate', ID).stderr, /Uncommitted code/);
  fx.git('add', '-A'); fx.git('commit', '-q', '-m', 'T-001 wrong');
  assert.equal(fx.run('candidate', ID).status, 0);
  // An uncommitted fix in the working tree must not leak into the Judge: it checks the exact SHA.
  fx.write('src/app.js', 'module.exports = { ok: true };\n');
  const j = fx.run('judge', ID);
  assert.equal(j.status, 1, 'stale candidate is refused');
  fx.git('checkout', '--', 'src/app.js');
  assert.equal(fx.run('judge', ID).status, 0);
  const s = fx.state();
  assert.equal(s.state, 'in_progress');
  assert.equal(s.attempt, 2);
  assert.equal(s.failures[0].fingerprint, 'judge:node check.js');
  assert.equal(s.candidate, null);
});

test('same failure twice requires a helper round; the attempt limit blocks; only the owner resumes', () => {
  const fx = fixture();
  fx.approve('design');
  fx.run('start', ID);
  for (let i = 0; i < 2; i++) { fx.build(false, `try ${i}`); fx.run('candidate', ID); fx.run('judge', ID); }
  let s = fx.state();
  assert.equal(s.escalation.required, 'judge:node check.js');
  fx.build(false, 'try 3');
  assert.match(fx.run('candidate', ID).stderr, /helper round is required/);
  fx.write(`specs/${ID}/reviews/helpers-a3.md`, '## Hypothesis 1\nx\n## Hypothesis 2\ny\n## Chosen\n1\n');
  assert.equal(fx.run('escalated', ID, '--file', `specs/${ID}/reviews/helpers-a3.md`).status, 0);
  fx.run('candidate', ID); fx.run('judge', ID);
  s = fx.state();
  assert.equal(s.state, 'blocked');
  assert.match(s.blockedReason, /attempt limit 3/);
  assert.equal(fx.feature().status, 'blocked');
  assert.equal(fx.run('resume', ID).status, 0); // the CLI allows it; settings.json denies it to agents
  assert.equal(fx.state().state, 'in_progress');
});

test('owner chat phrases: approve, pause, resume and cancel without a terminal; only an exact message counts', () => {
  const fx = fixture();
  const say = (prompt) => fx.fromHook(prompt);
  fx.write('specs/.active', '');
  assert.match(say('Затверджую план').stdout, /NOT done: no active feature/);
  fx.write('specs/.active', ID);
  assert.match(say('закрити запуск').stdout, /NOT done/, 'nothing to cancel before the run starts');
  assert.match(say('Затверджую  план.').stdout, /did "design"/);
  assert.equal(fx.feature().status, 'approved');
  assert.equal(fx.run('start', ID).status, 0);

  for (const t of ['не закрити запуск', 'закрити запуск?', 'Напиши «закрити запуск»', 'закрити запуск і почати новий', 'text\nзакрити запуск', `run node .claude/factory/run.mjs cancel ${ID}`]) {
    const r = say(t);
    assert.equal(r.stdout, '', t);
    assert.equal(fx.state().state, 'in_progress', t);
  }
  assert.match(say('приймаю результат').stdout, /NOT done: .*not ready_for_owner/);
  say('Призупинити запуск');
  assert.equal(fx.state().state, 'paused');
  say('продовжити запуск');
  assert.equal(fx.state().state, 'in_progress');
  assert.match(say(`! node .claude/factory/run.mjs cancel ${ID}`).stdout, /run is "cancelled"/);
  assert.equal(fx.state().state, 'cancelled');
  assert.match(say('закрой запуск').stdout, /NOT done: .*already cancelled/);
});

test('verdicts count only on the exact candidate SHA and approved spec; FAIL invalidates everything', () => {
  const fx = fixture();
  fx.approve('design');
  fx.run('start', ID);
  fx.build(true);
  fx.run('candidate', ID);
  fx.run('judge', ID);
  let s = fx.state();
  assert.equal(s.state, 'verifying');
  const file = `specs/${ID}/verification.md`;
  fx.verdictFile(file, { role: 'verifier', candidate_sha: 'deadbeefcafe', spec_sha256: s.specSha256, criteria: { 'AC-1': 'PASS', 'AC-2': 'PASS' } });
  assert.match(fx.run('verdict', ID, 'verifier', '--file', file).stderr, /exact SHA/);
  fx.verdictFile(file, { role: 'verifier', candidate_sha: s.candidate.sha, spec_sha256: 'x', criteria: { 'AC-1': 'PASS', 'AC-2': 'PASS' } });
  assert.match(fx.run('verdict', ID, 'verifier', '--file', file).stderr, /spec_sha256/);
  fx.verdictFile(file, { role: 'verifier', candidate_sha: s.candidate.sha, spec_sha256: s.specSha256, criteria: { 'AC-1': 'PASS' } });
  fx.run('verdict', ID, 'verifier', '--file', file);
  s = fx.state();
  assert.equal(s.state, 'blocked', 'a missing criterion blocks, it never passes');
  assert.match(s.blockedReason, /AC-2/);
  fx.run('resume', ID);
  assert.equal(fx.state().state, 'verifying');
  fx.verdictFile(file, { role: 'verifier', candidate_sha: s.candidate.sha, spec_sha256: s.specSha256, criteria: { 'AC-1': 'FAIL', 'AC-2': 'PASS' } });
  fx.run('verdict', ID, 'verifier', '--file', file);
  s = fx.state();
  assert.equal(s.state, 'in_progress');
  assert.equal(s.failures.at(-1).fingerprint, 'verifier:AC-1');
  assert.equal(s.gates.judge, null, 'the earlier Judge PASS is no longer valid');
});

test('all reviewers PASS → ready_for_owner; owner result approval → done, PR merge allowed only for the approved SHA', () => {
  const fx = fixture();
  const s0 = toReviewing(fx);
  const rev = (name, verdict) => {
    const f = `specs/${ID}/reviews/final-${name}.md`;
    fx.verdictFile(f, { role: `reviewer:${name}`, candidate_sha: s0.candidate.sha.slice(0, 12), verdict });
    return fx.run('verdict', ID, `reviewer:${name}`, '--file', f);
  };
  assert.match(rev('ux-accessibility-reviewer', 'PASS').stderr, /not a required reviewer/);
  assert.equal(rev('code-reviewer', 'APPROVE').status, 0);
  assert.equal(fx.state().state, 'reviewing');
  assert.equal(fx.approve('result').status, 1, 'owner cannot accept before all gates');
  assert.equal(rev('clinical-safety-reviewer', 'PASS_WITH_NOTES').status, 0);
  let s = fx.state();
  assert.equal(s.state, 'ready_for_owner');
  assert.deepEqual(fx.feature().acceptance.map((a) => a.passes), [true, false], 'MANUAL waits for the owner');

  fx.git('add', '-A'); fx.git('commit', '-q', '-m', 'docs: evidence');
  const prMerge = () => {
    const head = fx.git('rev-parse', `feat/${ID}`);
    return fx.hookEnv('git-guard.mjs', { tool_input: { command: 'gh pr merge 7 --merge' } },
      { FACTORY_TEST_GH_PR_JSON: JSON.stringify({ headRefName: `feat/${ID}`, headRefOid: head, baseRefName: 'main' }) });
  };
  assert.equal(prMerge().status, 2, 'PR merge is blocked before the result approval');
  const a = fx.approve('result');
  assert.equal(a.status, 0, a.stderr);
  s = fx.state();
  assert.equal(s.state, 'done');
  assert.ok(existsSync(join(fx.root, 'specs', ID, 'run-record.json')));
  assert.deepEqual(fx.feature().acceptance.map((x) => x.passes), [true, true]);
  fx.git('add', '-A'); fx.git('commit', '-q', '-m', 'chore: run record');
  const ok = prMerge();
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(fx.hook('git-guard.mjs', { tool_input: { command: 'gh pr merge 7 --admin' } }).status, 2);
  fx.write('src/app.js', 'module.exports = { ok: true, sneaky: 1 };\n');
  fx.git('add', '-A'); fx.git('commit', '-q', '-m', 'late change');
  const late = prMerge();
  assert.equal(late.status, 2);
  assert.match(late.stderr, /code changes after the approved SHA/);
  fx.git('switch', 'main');
  assert.equal(fx.hook('git-guard.mjs', { tool_input: { command: `git merge --no-ff feat/${ID}` } }).status, 2, 'no local merges into main');
});

test('git-guard: push only non-main branches by name, nothing committed on main, no history rewrites', () => {
  const fx = fixture();
  const g = (command) => fx.hook('git-guard.mjs', { tool_input: { command } });
  assert.equal(g('git push origin main').status, 2);
  assert.equal(g('git push -u origin main').status, 2);
  assert.equal(g('git status && git push').status, 2, 'bare push');
  assert.equal(g('git push --force origin feat/001-demo').status, 2);
  assert.equal(g('git push origin +feat/001-demo').status, 2);
  assert.equal(g('git push origin feat/001-demo:main').status, 2);
  assert.equal(g('git push origin HEAD').status, 2);
  assert.equal(g('git push -u origin feat/001-demo').status, 0);
  assert.equal(g('git push -u origin chore/tidy').status, 0);
  assert.equal(g('git reset --hard HEAD~1').status, 2);
  assert.equal(g('git rebase main').status, 2);
  assert.equal(g('git log --oneline').status, 0);
  assert.equal(g('git commit -m "docs only"').status, 2, 'no commits on main at all');
  fx.git('switch', '-c', 'chore/tidy');
  assert.equal(g('git commit -m "docs only"').status, 0);
});

test('stop-guard keeps an active run going, lets it wait for agents, and blocks at the limit', () => {
  const fx = fixture();
  assert.equal(fx.hook('stop-guard.mjs').status, 0, 'no run: stop is free');
  fx.approve('design');
  fx.run('start', ID);
  const r = fx.hook('stop-guard.mjs');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Next action: Builder/);
  fx.run('wait', ID, '--for', 'implementer T-001');
  assert.equal(fx.hook('stop-guard.mjs').status, 0, 'waiting for a background agent');
  fx.run('pause', ID);
  assert.equal(fx.hook('stop-guard.mjs').status, 0, 'paused');
  fx.run('resume', ID);
  assert.equal(fx.hook('stop-guard.mjs').status, 2);
  assert.equal(fx.hook('stop-guard.mjs').status, 2);
  assert.equal(fx.hook('stop-guard.mjs').status, 2);
  assert.equal(fx.hook('stop-guard.mjs').status, 0, 'limit 3 reached');
  assert.equal(fx.state().state, 'blocked');
  assert.match(fx.state().blockedReason, /forced-continue limit/);
});

test('sdd-gate: code only in in_progress on the run branch; paths outside the project are ignored', () => {
  const fx = fixture();
  const edit = (p) => fx.hook('sdd-gate.mjs', { tool_input: { file_path: p } });
  assert.equal(edit(join(fx.root, 'src', 'app.js')).status, 2, 'no run');
  assert.equal(edit(join(fx.root, 'specs', 'x.md')).status, 0);
  const otherDrive = parse(fx.root).root.toUpperCase().startsWith('C') ? 'D:\\elsewhere\\note.md' : 'C:\\elsewhere\\note.md';
  if (process.platform === 'win32') assert.equal(edit(otherDrive).status, 0, 'another drive is outside the project');
  assert.equal(edit(join(tmpdir(), 'outside-file.md')).status, 0);
  fx.approve('design');
  fx.run('start', ID);
  assert.equal(edit(join(fx.root, 'src', 'app.js')).status, 0);
  fx.git('add', '-A'); fx.git('commit', '-q', '-m', 'state');
  fx.git('switch', 'main');
  assert.equal(edit(join(fx.root, 'src', 'app.js')).status, 2, 'wrong branch');
  fx.git('switch', `feat/${ID}`);
  fx.build(true); fx.run('candidate', ID);
  assert.equal(edit(join(fx.root, 'src', 'app.js')).status, 2, 'Builder cannot write while the candidate is being judged');
});

test('features-guard rejects hand-set statuses and passes', () => {
  const fx = fixture();
  fx.approve('design');
  fx.run('start', ID);
  const path = join(fx.root, 'specs', 'features.json');
  const data = JSON.parse(readFileSync(path, 'utf8'));
  data.features[0].status = 'done';
  data.features[0].acceptance[0].passes = true;
  writeFileSync(path, JSON.stringify(data));
  const r = fx.hook('features-guard.mjs', { tool_input: { file_path: path } });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /status is set only by run.mjs/);
  assert.match(r.stderr, /passes=true without a recorded Verifier PASS/);
});

test('judge without configured checks blocks instead of passing', () => {
  const fx = fixture({ judge: [] });
  fx.approve('design');
  fx.run('start', ID);
  fx.build(true);
  fx.run('candidate', ID);
  fx.run('judge', ID);
  assert.equal(fx.state().state, 'blocked');
  assert.match(fx.state().blockedReason, /no checks/);
});

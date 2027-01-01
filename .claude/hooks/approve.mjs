// The human gate. Writes specs/<id>/.approvals.json. Agents are forbidden to edit this file
// (permissions.deny in .claude/settings.json), so only a human can grant an approval:
//   1) with /sdd-approve <id> <design|spec|plan|result> — intercepted by the UserPromptSubmit hook (--from-hook);
//      or with a short chat phrase (PHRASES below), which also covers cancel, resume and pause of the run;
//   2) by hand: ! node .claude/hooks/approve.mjs <id> <design|spec|plan|result> [--revoke]
// design = spec + plan in one sitting (the owner gate before decomposition, 04-roles-and-workflows.md WF-DEV step 1).
// result = the owner accepts the exact candidate SHA that passed Judge, Verifier and all Reviewers; the run becomes done
//          and merging a PR of feat/<id> into the main branch is authorized for exactly that SHA (plus docs on top).
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { readStdinJson, readText, approvals, activeFeatureId, SPECS } from './lib.mjs';
import { loadRun, close, cancel, resume, pause, FactoryError } from '../factory/state.mjs';

const ARTIFACT = { spec: 'spec.md', plan: 'plan.md' };
const STAGES = ['design', 'spec', 'plan', 'result'];

function setFeatureStatus(id, status) {
  const path = join(SPECS, 'features.json');
  try {
    const data = JSON.parse(readFileSync(path, 'utf8'));
    const f = (data.features ?? []).find((x) => x.id === id);
    if (f && ['draft', 'clarified', 'designed', 'approved'].includes(f.status)) {
      f.status = status;
      writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
    }
  } catch {}
}

function approveArtifact(id, what, data) {
  const file = join(SPECS, id, ARTIFACT[what]);
  if (!existsSync(file)) return `specs/${id}/${ARTIFACT[what]} does not exist: nothing to approve.`;
  const text = readText(file);
  if (/\[NEEDS CLARIFICATION/.test(text)) return `${ARTIFACT[what]} still has [NEEDS CLARIFICATION] markers. Answer them first.`;
  data[what] = { approvedAt: new Date().toISOString(), sha256: createHash('sha256').update(text).digest('hex') };
  return null;
}

function approve(id, what, revoke) {
  if (!/^\d{3}-[a-z0-9-]+$/.test(id ?? '')) return { err: `Invalid feature id "${id}". Format: 001-slug.` };
  if (!STAGES.includes(what)) return { err: `Unknown stage "${what}". Use design, spec, plan or result.` };
  const data = approvals(id);
  const save = () => writeFileSync(join(SPECS, id, '.approvals.json'), JSON.stringify(data, null, 2) + '\n');

  if (what === 'result') {
    if (revoke) return { err: 'A result approval cannot be revoked after the run is done; cancel or start a new feature instead.' };
    const run = loadRun(id);
    if (!run) return { err: `No run for ${id}.` };
    if (run.state !== 'ready_for_owner') return { err: `${id} is "${run.state}", not ready_for_owner. ${run.nextAction}` };
    data.result = { approvedAt: new Date().toISOString(), sha: run.candidate.sha };
    save();
    try {
      close(id, run.candidate.sha);
    } catch (e) {
      if (e instanceof FactoryError) return { err: e.message };
      throw e;
    }
    return { note: `run is done; push ${run.branch}, open a PR and merge it (authorized for ${run.candidate.sha.slice(0, 7)} plus docs only)` };
  }

  const stages = what === 'design' ? ['spec', 'plan'] : [what];
  if (revoke) {
    for (const s of stages) delete data[s];
    save();
    return { note: 'code changes for this feature are blocked again' };
  }
  for (const s of stages) {
    const err = approveArtifact(id, s, data);
    if (err) return { err };
  }
  save();
  if (!(data.spec && data.plan)) return { note: '' };
  setFeatureStatus(id, 'approved');
  // Missing tasks.md is allowed: tasks are a mechanical decomposition of the approved scope.
  const tasksNote = existsSync(join(SPECS, id, 'tasks.md')) ? '' : ' (tasks.md does not exist yet; the Lead creates it before the run)';
  return { note: `design approved: the Lead may now start the autonomous run${tasksNote}` };
}

function parse(args) {
  const [id, what] = args.filter((a) => !a.startsWith('--'));
  return { id, what, revoke: args.includes('--revoke') };
}

// Short chat phrases for the owner on a phone, where `! node …` is not executed. The WHOLE message must be the phrase:
// a sentence that merely mentions it does nothing. They act on the active feature (specs/.active).
const PHRASES = {
  cancel: ['закрити запуск', 'закрий запуск', 'закрыть запуск', 'закрой запуск'],
  resume: ['продовжити запуск', 'віднови запуск', 'продолжить запуск', 'возобнови запуск'],
  pause: ['призупинити запуск', 'призупини запуск', 'приостановить запуск', 'приостанови запуск'],
  design: ['затверджую план', 'утверждаю план'],
  result: ['приймаю результат', 'принимаю результат'],
};
const RUN_ACTIONS = { cancel, resume, pause };

/** → { action, id } for a phrase or for a run.mjs line typed into the chat, otherwise null. */
function ownerCommand(prompt) {
  const text = String(prompt ?? '').trim();
  const typed = text.match(/^!?\s*node\s+(?:\.\/)?\.claude\/factory\/run\.mjs\s+(cancel|resume|pause)\s+(\d{3}-[a-z0-9-]+)$/);
  if (typed) return { action: typed[1], id: typed[2] };
  const phrase = text.toLowerCase().replace(/[.!\s]+$/, '').replace(/\s+/g, ' ');
  const action = Object.keys(PHRASES).find((a) => PHRASES[a].includes(phrase));
  return action ? { action, id: activeFeatureId() } : null;
}

if (process.argv.includes('--from-hook')) {
  const input = readStdinJson();
  const cmd = ownerCommand(input.prompt);
  if (cmd) {
    let r;
    try {
      if (!cmd.id) r = { err: 'no active feature (specs/.active is empty).' };
      else if (RUN_ACTIONS[cmd.action]) r = { note: `run is "${RUN_ACTIONS[cmd.action](cmd.id).state}"` };
      else r = approve(cmd.id, cmd.action, false);
    } catch (e) {
      if (!(e instanceof FactoryError)) throw e;
      r = { err: e.message };
    }
    const next = RUN_ACTIONS[cmd.action]
      ? 'Tell the owner the new state in one line and go on with the next action of run.mjs status.'
      : 'Go on with .claude/skills/sdd-approve/SKILL.md, steps 2 and 3.';
    process.stdout.write(r.err
      ? `[approve-hook] Owner command "${cmd.action}" NOT done: ${r.err}\n`
      : `[approve-hook] The owner's chat message did "${cmd.action}" for ${cmd.id}; ${r.note}. ${next}\n`);
    process.exit(0);
  }
  const m = String(input.prompt ?? '').trim().match(/^\/sdd-approve\s+(\S+)\s+(\S+)(\s+--revoke)?/);
  if (!m) process.exit(0);
  const r = approve(m[1], m[2], Boolean(m[3]));
  const msg = r.err
    ? `[approve-hook] Approval NOT recorded: ${r.err}`
    : `[approve-hook] The user ${m[3] ? 'revoked' : 'granted'} approval "${m[2]}" for ${m[1]}; specs/${m[1]}/.approvals.json updated` +
      (r.note ? `; ${r.note}.` : '.');
  process.stdout.write(msg + '\n'); // UserPromptSubmit stdout is added to the context
  process.exit(0);
}

const { id, what, revoke } = parse(process.argv.slice(2));
const r = approve(id, what, revoke);
if (r.err) {
  console.error(r.err);
  process.exit(1);
}
console.log(`OK: ${what} for ${id} ${revoke ? 'revoked' : 'approved'}${r.note ? ` (${r.note})` : ''}.`);

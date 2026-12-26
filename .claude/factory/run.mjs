#!/usr/bin/env node
// Factory CLI: the only way to move a feature run. Every command validates the transition and prints the next action.
//   node .claude/factory/run.mjs status [id]
//   node .claude/factory/run.mjs start <id> [--reviewers a,b,c]
//   node .claude/factory/run.mjs candidate <id>                      Builder finished: record HEAD as the candidate SHA
//   node .claude/factory/run.mjs judge <id>                          deterministic checks on a clean checkout of the candidate
//   node .claude/factory/run.mjs verdict <id> verifier --file <path>
//   node .claude/factory/run.mjs verdict <id> reviewer:<name> --file <path>
//   node .claude/factory/run.mjs escalated <id> --file <helpers report>
//   node .claude/factory/run.mjs wait <id> [--for <what>]             Lead waits for a background agent (lets the turn end)
//   node .claude/factory/run.mjs block <id> --reason "<text>"
//   node .claude/factory/run.mjs pause <id>
// Owner only (denied to agents in .claude/settings.json; run them yourself with `! node …`):
//   node .claude/factory/run.mjs resume <id>
//   node .claude/factory/run.mjs cancel <id>
import * as F from './state.mjs';
import { activeFeatureId } from '../hooks/lib.mjs';

const argv = process.argv.slice(2);
const cmd = argv[0];
const opt = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const positional = argv.slice(1).filter((a, i, arr) => !a.startsWith('--') && !(i > 0 && arr[i - 1].startsWith('--')));
const id = positional[0] ?? activeFeatureId();

function out(run) {
  console.log(F.summary(run));
}

try {
  switch (cmd) {
    case 'status': {
      const runs = id ? [F.loadRun(id)].filter(Boolean) : F.allRuns();
      if (!runs.length) console.log(id ? `No run for ${id}.` : 'No runs.');
      runs.forEach(out);
      if (argv.includes('--json')) console.log(JSON.stringify(runs, null, 2));
      break;
    }
    case 'start':
      out(F.start(id, { reviewers: opt('reviewers')?.split(',').map((s) => s.trim()).filter(Boolean) }));
      break;
    case 'candidate': out(F.candidate(id)); break;
    case 'judge': out(F.judge(id)); break;
    case 'verdict': out(F.verdict(id, positional[1], opt('file'))); break;
    case 'escalated': out(F.escalated(id, opt('file'))); break;
    case 'wait': out(F.wait(id, opt('for'))); break;
    case 'block': out(F.block(id, opt('reason'))); break;
    case 'pause': out(F.pause(id)); break;
    case 'resume': out(F.resume(id)); break;
    case 'cancel': out(F.cancel(id)); break;
    default:
      console.error('Usage: run.mjs <status|start|candidate|judge|verdict|escalated|wait|block|pause|resume|cancel> [id] …');
      process.exit(64);
  }
} catch (e) {
  if (e instanceof F.FactoryError) {
    console.error(`REFUSED: ${e.message}`);
    process.exit(1);
  }
  throw e;
}

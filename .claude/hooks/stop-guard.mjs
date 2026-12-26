// Stop: while an autonomous run is active, the Lead may not end its turn. It stops only at an owner gate
// (ready_for_owner), at BLOCKED/PAUSED with a recorded reason, or while waiting for a background agent (run.mjs wait).
// Bounded: after limits.maxAutoContinues forced continuations or limits.maxRunMinutes of wall clock, the run is
// BLOCKED for the owner instead (03-runtime.md: bounded attempts, no indefinite prompting).
import { readStdinJson, activeFeatureId } from './lib.mjs';
import { loadRun, allRuns, ACTIVE_STATES, factoryConfig, recordAutoContinue, blockForLimit } from '../factory/state.mjs';

readStdinJson(); // drain stdin; stop_hook_active is ignored on purpose: the counter below bounds the loop
const active = activeFeatureId();
const run = (active && loadRun(active)) || allRuns().find((r) => ACTIVE_STATES.includes(r.state));
if (!run || run.mode !== 'auto' || !ACTIVE_STATES.includes(run.state)) process.exit(0);

const { limits } = factoryConfig();
const now = Date.now();
if (run.waiting && now - Date.parse(run.waiting.at) < limits.maxWaitMinutes * 60_000) process.exit(0);

const minutes = (now - Date.parse(run.budgetWindowStart ?? run.startedAt)) / 60_000;
if (minutes > limits.maxRunMinutes) {
  blockForLimit(run.featureId, `wall-clock limit: ${Math.round(minutes)} min > maxRunMinutes ${limits.maxRunMinutes}`);
  process.exit(0);
}
if ((run.autoContinues ?? 0) >= limits.maxAutoContinues) {
  blockForLimit(run.featureId, `forced-continue limit ${limits.maxAutoContinues} reached (the Lead kept trying to stop mid-run)`);
  process.exit(0);
}
recordAutoContinue(run.featureId);
process.stderr.write(
  `factory stop-guard: run ${run.featureId} is "${run.state}" and the owner is away. Don't stop and don't ask the user.\n` +
    `Next action: ${run.nextAction}\n` +
    'Waiting for a background agent → `node .claude/factory/run.mjs wait ' + run.featureId + ' --for <agent>`, then end the turn.\n' +
    'Truly stuck (a decision only the owner can make, missing tool, broken environment) → ' +
    '`node .claude/factory/run.mjs block ' + run.featureId + ' --reason "<what and why>"`, then end the turn.\n'
);
process.exit(2);

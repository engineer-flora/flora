#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import {
  appendEvent,
  ensureState,
  jsonOutput,
  listShootFiles,
  latestShoot,
  nowIso,
  parseArgs,
  readJson,
  writeJson,
} from '../../runtime/lib/store.mjs';

const { args } = parseArgs();
const stateDir = args['state-dir'] || 'organisms/target/state';
const seedDir = args['seed-dir'] || 'seeds/flora';
const p = ensureState(stateDir);
const seed = readJson(path.join(seedDir, 'seed.json'), {});
const thresholds = seed.thresholds || { lignify: 0.75, abscise: 0.35, min_runs: 1 };

const allShoots = listShootFiles(stateDir)
  .map((file) => ({ file, shoot: readJson(file) }))
  .filter((item) => item.shoot);

const active = latestShoot(stateDir, (shoot) => shoot.status === 'tender_shoot');
let action = 'wait';
let reason = 'no active shoot or available candidate';
let selectedCandidate = null;
let selectedShootId = null;
let evaluation = null;

function evaluateShoot(shootFile) {
  const evaluator = path.join(seedDir, 'evaluators', 'fitness.mjs');
  const result = spawnSync(
    process.execPath,
    [evaluator, '--state-dir', stateDir, '--seed-dir', seedDir, '--shoot', shootFile],
    { encoding: 'utf8' },
  );
  if (result.status !== 0) {
    throw new Error(result.stderr || `evaluator failed with status ${result.status}`);
  }
  return JSON.parse(result.stdout);
}

if (active) {
  selectedShootId = active.shoot.id;
  evaluation = evaluateShoot(active.file);
  const runs = Array.isArray(active.shoot.runs) ? active.shoot.runs.length : 0;
  const minRuns = Number(thresholds.min_runs ?? 1);
  const score = Number(evaluation.score ?? 0);
  writeJson(path.join(p.eval, `${active.shoot.id}.json`), {
    ts: nowIso(),
    shootId: active.shoot.id,
    ...evaluation,
  });
  appendEvent(stateDir, 'evaluation_completed', {
    shootId: active.shoot.id,
    score,
    findings: evaluation.findings || [],
  });

  if (score >= Number(thresholds.lignify ?? 0.75) && runs >= minRuns) {
    action = 'lignify';
    reason = `score ${score} >= lignify threshold ${thresholds.lignify} with ${runs} run(s)`;
  } else if (score <= Number(thresholds.abscise ?? 0.35)) {
    action = 'abscise';
    reason = `score ${score} <= abscise threshold ${thresholds.abscise}`;
  } else {
    action = 'run';
    reason = `score ${score} needs more validation`;
  }
} else {
  const exhausted = new Set(
    allShoots
      .filter((item) => ['lignified', 'abscised'].includes(item.shoot.status))
      .map((item) => item.shoot.candidate?.id)
      .filter(Boolean),
  );
  selectedCandidate = (seed.candidates || []).find((candidate) => !exhausted.has(candidate.id)) || null;
  if (selectedCandidate) {
    action = 'probe';
    reason = `no active shoot; probe candidate ${selectedCandidate.id}`;
  } else {
    action = 'wait';
    reason = 'no active shoot and no unexhausted candidates';
  }
}

const decision = {
  id: `decision-${Date.now()}`,
  ts: nowIso(),
  action,
  reason,
  shootId: selectedShootId,
  candidate: selectedCandidate,
  evaluator: evaluation,
};
writeJson(path.join(p.decisions, 'latest.json'), decision);
appendEvent(stateDir, 'steering_decision', {
  decisionId: decision.id,
  action,
  reason,
  shootId: selectedShootId,
  candidateId: selectedCandidate?.id || null,
  score: evaluation?.score ?? null,
});
console.log(jsonOutput(decision));

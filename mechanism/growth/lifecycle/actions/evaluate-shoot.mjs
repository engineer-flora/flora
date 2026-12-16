#!/usr/bin/env node
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  appendEvent,
  jsonOutput,
  nowIso,
  parseArgs,
  writeJson,
} from '../../../runtime/lib/store.mjs';
import { findShoot, setup } from './_lib.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const { args } = parseArgs();
const { p, seedDir, stateDir } = setup(args, repoRoot);
const shootId = String(args['shoot-id'] || '');
const shoot = findShoot(p, stateDir, shootId);
if (!shoot) {
  console.error('no shoot to evaluate');
  process.exit(2);
}
const shootFile = path.join(p.shoots, `${shoot.id}.json`);
const evaluator = path.join(seedDir, 'evaluators', 'fitness.mjs');
const proc = spawnSync(
  process.execPath,
  [
    evaluator,
    '--state-dir',
    path.resolve(stateDir),
    '--seed-dir',
    path.resolve(repoRoot, seedDir),
    '--shoot',
    shootFile,
  ],
  { cwd: repoRoot, encoding: 'utf8' },
);
if (proc.status !== 0) {
  console.error(proc.stderr || `evaluator failed with status ${proc.status}`);
  process.exit(1);
}
const evaluation = JSON.parse(proc.stdout);
writeJson(path.join(p.eval, `${shoot.id}.json`), {
  ts: nowIso(),
  shootId: shoot.id,
  ...evaluation,
});
appendEvent(p.root, 'evaluation_completed', {
  shootId: shoot.id,
  score: Number(evaluation.score ?? 0),
  findings: evaluation.findings || [],
});
console.log(
  jsonOutput({
    shootId: shoot.id,
    score: Number(evaluation.score ?? 0),
    runs: Array.isArray(shoot.runs) ? shoot.runs.length : 0,
    findings: evaluation.findings || [],
  }),
);

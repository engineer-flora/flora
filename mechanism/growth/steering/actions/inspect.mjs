#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  appendEvent,
  ensureState,
  jsonOutput,
  latestShoot,
  listShootFiles,
  nowIso,
  parseArgs,
  readJson,
  writeJson,
} from '../../../runtime/lib/store.mjs';
import { verifyGenotype } from '../../../runtime/lib/genotype.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const { args } = parseArgs();
const stateDir = args['state-dir'] || 'organisms/target/state';
const seedDir = args['seed-dir'] || 'seeds/flora';
const p = ensureState(stateDir);
verifyGenotype(p.root, seedDir);
const seed = readJson(path.join(seedDir, 'seed.json'), {});
const thresholds = seed.thresholds || {};
const requestedMode = String(
  args.mode || process.env.FLORA_STEERING_MODE || seed.steering?.mode || 'llm',
).toLowerCase();
const mode = ['coded', 'shadow', 'llm', 'tournament'].includes(requestedMode) ? requestedMode : 'llm';

const allShoots = listShootFiles(stateDir)
  .map((file) => ({ file, shoot: readJson(file) }))
  .filter((item) => item.shoot);
const allCandidates = fs.existsSync(p.candidates)
  ? fs
      .readdirSync(p.candidates)
      .filter((name) => name.endsWith('.json'))
      .map((name) => readJson(path.join(p.candidates, name), null))
      .filter(Boolean)
  : [];

const active = latestShoot(stateDir, (shoot) => shoot.status === 'tender_shoot');
let shootId = '';
let score = 0;
let runs = 0;
if (active) {
  shootId = active.shoot.id;
  runs = Array.isArray(active.shoot.runs) ? active.shoot.runs.length : 0;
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
      active.file,
    ],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  if (proc.status !== 0) {
    console.error(proc.stderr || `evaluator failed with status ${proc.status}`);
    process.exit(1);
  }
  verifyGenotype(p.root, seedDir);
  const evaluation = JSON.parse(proc.stdout);
  score = Number(evaluation.score ?? 0);
  writeJson(path.join(p.eval, `${shootId}.json`), {
    ts: nowIso(),
    shootId,
    ...evaluation,
  });
  appendEvent(p.root, 'evaluation_completed', {
    shootId,
    score,
    findings: evaluation.findings || [],
  });
}

const exhausted = new Set(
  allShoots
    .filter((item) => ['lignified', 'abscised', 'failed'].includes(item.shoot.status))
    .map((item) => item.shoot.candidate?.id)
    .filter(Boolean),
);
const unexhausted = allCandidates.filter(
  (candidate) => !exhausted.has(candidate.id) && candidate.status !== 'retired',
);

console.log(
  jsonOutput({
    active: Boolean(active),
    shootId,
    score,
    runs,
    candidateCount: unexhausted.length,
    firstCandidateId: unexhausted[0]?.id || '',
    mode,
    lignify: Number(thresholds.lignify ?? 0.75),
    abscise: Number(thresholds.abscise ?? 0.35),
    minRuns: Number(thresholds.min_runs ?? 1),
  }),
);

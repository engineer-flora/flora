#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendEvent, jsonOutput, nowIso, parseArgs } from '../../../runtime/lib/store.mjs';
import { findShoot, result, runCandidate, saveShoot, setup } from './_lib.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const { args } = parseArgs();
const { p, seedDir, stateDir } = setup(args, repoRoot);
const shoot = findShoot(p, stateDir, String(args['shoot-id'] || ''));
if (!shoot) {
  console.log(jsonOutput(result('run', false, { reason: 'no active shoot to run' })));
  process.exit(0);
}
const run = runCandidate(shoot, { stateDir, seedDir, repoRoot });
shoot.runs = Array.isArray(shoot.runs) ? shoot.runs : [];
shoot.runs.push({ ts: nowIso(), ...run });
saveShoot(p, shoot);
appendEvent(p.root, 'shoot_validated', { shootId: shoot.id, runOk: run.ok });
console.log(
  jsonOutput(
    result('run', run.ok, {
      status: shoot.status,
      shootId: shoot.id,
      candidateId: shoot.candidate.id,
      reason: run.ok ? '' : 'candidate run failed',
    }),
  ),
);

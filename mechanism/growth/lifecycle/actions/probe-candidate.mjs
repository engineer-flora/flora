#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  appendEvent,
  jsonOutput,
  nowIso,
  parseArgs,
  readJson,
} from '../../../runtime/lib/store.mjs';
import { result, runCandidate, saveShoot, setup } from './_lib.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const { args } = parseArgs();
const { p, seedDir, stateDir } = setup(args, repoRoot);
const candidateId = String(args['candidate-id'] || '');
const candidate = readJson(path.join(p.candidates, `${candidateId}.json`), null);
if (!candidate) {
  console.log(jsonOutput(result('probe', false, { reason: 'no candidate available to probe' })));
  process.exit(0);
}
const candidateSource = path.resolve(repoRoot, candidate.entrypoint);
if (!fs.existsSync(candidateSource)) {
  console.log(jsonOutput(result('probe', false, { candidateId, reason: 'candidate source missing' })));
  process.exit(0);
}
const shoot = {
  id: `shoot-${candidate.id}-${Date.now()}`,
  ts: nowIso(),
  createdAt: nowIso(),
  updatedAt: nowIso(),
  status: 'tender_shoot',
  candidate,
  title: candidate.title || candidate.id,
  runs: [],
  evaluation: null,
};
const run = runCandidate(shoot, { stateDir, seedDir, repoRoot });
shoot.runs.push({ ts: nowIso(), ...run });
if (!run.ok) shoot.status = 'failed';
saveShoot(p, shoot);
appendEvent(p.root, 'shoot_probed', {
  shootId: shoot.id,
  candidateId: candidate.id,
  runOk: run.ok,
});
console.log(
  jsonOutput(
    result('probe', run.ok, {
      status: shoot.status,
      shootId: shoot.id,
      candidateId: candidate.id,
      reason: run.ok ? '' : 'candidate run failed',
    }),
  ),
);

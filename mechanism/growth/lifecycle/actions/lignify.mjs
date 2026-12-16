#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsonOutput, parseArgs } from '../../../runtime/lib/store.mjs';
import { findShoot, lignify, result, setup } from './_lib.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const { args } = parseArgs();
const { p, stateDir } = setup(args, repoRoot);
const shoot = findShoot(p, stateDir, String(args['shoot-id'] || ''));
if (!shoot) {
  console.log(jsonOutput(result('lignify', false, { reason: 'no active shoot to lignify' })));
  process.exit(0);
}
const moduleRecord = lignify(p, shoot, shoot.evaluation || null, { repoRoot });
console.log(
  jsonOutput(
    result('lignify', true, {
      status: shoot.status,
      shootId: shoot.id,
      candidateId: shoot.candidate.id,
      moduleId: moduleRecord.id,
    }),
  ),
);

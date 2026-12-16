#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsonOutput, parseArgs } from '../../../runtime/lib/store.mjs';
import { abscise, findShoot, result, setup } from './_lib.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const { args } = parseArgs();
const { p, stateDir } = setup(args, repoRoot);
const shoot = findShoot(p, stateDir, String(args['shoot-id'] || ''));
if (!shoot) {
  console.log(jsonOutput(result('abscise', false, { reason: 'no active shoot to abscise' })));
  process.exit(0);
}
const reason = String(args.reason || 'abscised');
abscise(p, shoot, shoot.evaluation || null, reason);
console.log(
  jsonOutput(
    result('abscise', true, {
      status: shoot.status,
      shootId: shoot.id,
      candidateId: shoot.candidate.id,
      reason,
    }),
  ),
);

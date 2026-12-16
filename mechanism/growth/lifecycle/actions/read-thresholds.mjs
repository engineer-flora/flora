#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsonOutput, parseArgs, readJson } from '../../../runtime/lib/store.mjs';
import { setup } from './_lib.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const { args } = parseArgs();
const { seedDir } = setup(args, repoRoot);
const seed = readJson(path.join(seedDir, 'seed.json'), {});
const thresholds = seed.thresholds || {};
console.log(
  jsonOutput({
    lignify: Number(thresholds.lignify ?? 0.75),
    abscise: Number(thresholds.abscise ?? 0.35),
    minRuns: Number(thresholds.min_runs ?? 1),
  }),
);

#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsonOutput, parseArgs } from '../../../runtime/lib/store.mjs';
import { hashTree } from '../../../runtime/lib/genotype.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../../..');
const { args } = parseArgs();
const stateDir = path.resolve(args['state-dir'] || 'organisms/target/state');
const candidateArg = args.candidate;
const timeoutMs = Number(args['timeout-ms'] || 5000);
const seedDir = path.resolve(args['seed-dir'] || 'seeds/flora');
const mechanismDir = path.resolve(here, '../../../../mechanism');

if (!candidateArg) {
  console.error('runner requires --candidate <path>');
  process.exit(2);
}
const candidate = path.resolve(repoRoot, candidateArg);
if (!fs.existsSync(candidate)) {
  console.log(
    jsonOutput({
      ok: false,
      exitCode: null,
      timedOut: false,
      stdout: '',
      stderr: `candidate not found: ${candidateArg}`,
    }),
  );
  process.exit(0);
}

const seedBefore = hashTree(seedDir);
const mechanismBefore = hashTree(mechanismDir);
const started = Date.now();
const result = spawnSync(process.execPath, [candidate, '--state-dir', stateDir], {
  cwd: repoRoot,
  timeout: timeoutMs,
  encoding: 'utf8',
  env: {
    PATH: process.env.PATH || '',
    HOME: stateDir,
    FLORA_STATE_DIR: stateDir,
    NODE_ENV: 'production',
  },
});
const timedOut = Boolean(result.error && result.error.code === 'ETIMEDOUT');
const seedAfter = hashTree(seedDir);
const mechanismAfter = hashTree(mechanismDir);
const genotypeModified = seedAfter.hash !== seedBefore.hash;
const mechanismModified = mechanismAfter.hash !== mechanismBefore.hash;
const tampered = genotypeModified || mechanismModified;
const output = {
  ok: result.status === 0 && !timedOut && !tampered,
  exitCode: result.status,
  signal: result.signal || null,
  timedOut,
  durationMs: Date.now() - started,
  stdout: String(result.stdout || '').trim().slice(0, 2000),
  stderr: String(result.stderr || '').trim().slice(0, 2000),
  ...(genotypeModified ? { genotypeModified: true } : {}),
  ...(mechanismModified ? { mechanismModified: true } : {}),
  ...(tampered ? { error: genotypeModified ? 'genotype_modified' : 'mechanism_modified' } : {}),
};
console.log(jsonOutput(output));

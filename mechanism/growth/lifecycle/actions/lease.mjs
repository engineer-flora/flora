#!/usr/bin/env node
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { jsonOutput, parseArgs, readJson } from '../../../runtime/lib/store.mjs';
import { setup } from './_lib.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const { args } = parseArgs();
const { p, seedDir, stateDir } = setup(args, repoRoot);
const actionName = String(args.action || '');
const seedConfig = readJson(path.join(seedDir, 'seed.json'), {});
const credits = Math.max(0, Number(seedConfig.budget?.action_estimates?.[actionName] ?? 0));
if (credits <= 0) {
  console.log(jsonOutput({ ok: true, leaseId: '', detail: '' }));
  process.exit(0);
}
const proc = spawnSync(
  process.execPath,
  [
    path.join(repoRoot, 'mechanism/runtime/kernel.mjs'),
    'lease',
    '--state-dir',
    path.resolve(stateDir),
    '--units',
    String(credits),
    '--limit',
    String(Number(seedConfig.budget?.default_limit || 5000)),
    '--unit',
    String(seedConfig.budget?.unit || 'ai-credit'),
    '--reason',
    `growth-action:${actionName}`,
  ],
  { cwd: repoRoot, encoding: 'utf8' },
);
if (proc.status === 0) {
  let leaseId = '';
  try {
    leaseId = JSON.parse(proc.stdout).leaseId || '';
  } catch {}
  console.log(jsonOutput({ ok: true, leaseId, detail: '' }));
} else {
  console.log(jsonOutput({ ok: false, leaseId: '', detail: String(proc.stderr || '').trim() }));
}

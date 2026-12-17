#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {
  appendEvent,
  ensureState,
  jsonOutput,
  nowIso,
  parseArgs,
  readJson,
  writeJson,
} from '../../runtime/lib/store.mjs';

const { args } = parseArgs();
const stateDir = args['state-dir'] || 'organisms/target/state';
const p = ensureState(stateDir);
const shootId = String(args['shoot-id'] || '');
const shootFile = path.join(p.shoots, `${shootId}.json`);
const shoot = readJson(shootFile, null);
if (!shoot) {
  console.log(jsonOutput({ ok: false, passed: false, error: `shoot not found: ${shootId}` }));
  process.exit(0);
}
const candidate = shoot.candidate || {};
const id = String(candidate.proposalId || candidate.id || '');
const specPath = path.join(p.root, 'specs', `${id}.json`);
const spec = readJson(specPath, null);
if (!spec) {
  console.log(jsonOutput({ ok: false, passed: false, error: `spec not found for ${id}` }));
  process.exit(0);
}
if (spec.feasible !== true) {
  console.log(jsonOutput({ ok: false, passed: false, error: 'spec is not feasible' }));
  process.exit(0);
}

const results = [];
for (const check of spec.acceptance || []) {
  const idCheck = String(check.id || results.length + 1);
  let passed = false;
  let detail = '';
  try {
    if (check.type === 'artifact_exists') {
      const file = path.resolve(p.root, check.path);
      if (!file.startsWith(p.root + path.sep) && file !== p.root) throw new Error('path escapes state dir');
      passed = fs.existsSync(file) && fs.statSync(file).isFile() && fs.statSync(file).size > 0;
      detail = passed ? `exists: ${check.path}` : `missing or empty: ${check.path}`;
    } else if (check.type === 'artifact_contains') {
      const file = path.resolve(p.root, check.path);
      if (!file.startsWith(p.root + path.sep) && file !== p.root) throw new Error('path escapes state dir');
      if (!fs.existsSync(file)) throw new Error(`missing artifact: ${check.path}`);
      const text = fs.readFileSync(file, 'utf8');
      const missing = (check.includes || []).filter((needle) => !text.includes(String(needle)));
      passed = missing.length === 0;
      detail = passed ? `contains ${check.includes.length} required string(s)` : `missing strings: ${missing.join(', ')}`;
    } else if (check.type === 'human_task_open') {
      const taskFiles = fs.existsSync(p.tasks)
        ? fs.readdirSync(p.tasks).filter((name) => name.endsWith('.json'))
        : [];
      const tasks = taskFiles.map((name) => readJson(path.join(p.tasks, name), null)).filter(Boolean);
      const match = tasks.find(
        (task) =>
          (task.candidateId === id || task.proposalId === id) &&
          (!check.platform || String(task.platform).toLowerCase() === String(check.platform).toLowerCase()) &&
          ['open', 'claimed', 'done'].includes(task.status),
      );
      passed = Boolean(match);
      detail = passed ? `human task ${match.id} exists on ${match.platform}` : `no human task for ${id} on ${check.platform || 'any platform'}`;
    } else {
      detail = `unsupported check type: ${check.type}`;
    }
  } catch (error) {
    detail = String(error.message || error);
  }
  results.push({ id: idCheck, type: check.type, passed, detail });
}

const passed = results.length > 0 && results.every((item) => item.passed);
const error = passed
  ? ''
  : results.filter((item) => !item.passed).map((item) => `${item.id}: ${item.detail}`).join('; ') || 'no acceptance checks';

writeJson(path.join(p.eval, `verify-${shootId}.json`), {
  ts: nowIso(),
  shootId,
  proposalId: id,
  passed,
  results,
});
appendEvent(p.root, 'verification_completed', {
  shootId,
  proposalId: id,
  passed,
  checks: results.length,
});
console.log(jsonOutput({ ok: passed, passed, error }));

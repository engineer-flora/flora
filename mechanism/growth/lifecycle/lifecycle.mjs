#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  appendEvent,
  appendJsonl,
  ensureState,
  jsonOutput,
  latestShoot,
  nowIso,
  parseArgs,
  readJson,
  writeJson,
} from '../../runtime/lib/store.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../..');
const { args } = parseArgs();
const stateDir = args['state-dir'] || 'organisms/target/state';
const seedDir = args['seed-dir'] || 'seeds/flora';
const p = ensureState(stateDir);
const decision = readJson(path.join(p.decisions, 'latest.json'), {});
const action = String(args.action || decision.action || 'wait');
const reason = String(args.reason || decision.reason || '');

function runCandidate(shoot) {
  const runner = path.join(repoRoot, 'mechanism/growth/runners/local/run-shoot.mjs');
  const candidate = path.resolve(repoRoot, shoot.candidate.entrypoint);
  const result = spawnSync(
    process.execPath,
    [
      runner,
      '--state-dir',
      path.resolve(stateDir),
      '--candidate',
      candidate,
      '--timeout-ms',
      String(args['timeout-ms'] || 5000),
    ],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  if (result.status !== 0) {
    throw new Error(result.stderr || `shoot runner failed with status ${result.status}`);
  }
  return JSON.parse(result.stdout);
}

function saveShoot(shoot) {
  shoot.updatedAt = nowIso();
  writeJson(path.join(p.shoots, `${shoot.id}.json`), shoot);
}

function findActiveShoot() {
  if (decision.shootId) {
    const file = path.join(p.shoots, `${decision.shootId}.json`);
    const shoot = readJson(file, null);
    if (shoot) return shoot;
  }
  return latestShoot(stateDir, (shoot) => shoot.status === 'tender_shoot')?.shoot || null;
}

let result = { action, ok: true, reason };

if (action === 'probe') {
  const candidate = decision.candidate || readJson(path.join(seedDir, 'seed.json'), {}).candidates?.[0];
  if (!candidate) {
    result = { action, ok: false, reason: 'no candidate available to probe' };
  } else {
    const shoot = {
      id: `shoot-${candidate.id}-${Date.now()}`,
      ts: nowIso(),
      createdAt: nowIso(),
      updatedAt: nowIso(),
      status: 'tender_shoot',
      candidate,
      title: candidate.title || candidate.id,
      runs: [],
      evaluation: decision.evaluator || null,
    };
    const run = runCandidate(shoot);
    shoot.runs.push({ ts: nowIso(), ...run });
    if (!run.ok) shoot.status = 'failed';
    saveShoot(shoot);
    appendEvent(stateDir, 'shoot_probed', {
      shootId: shoot.id,
      candidateId: candidate.id,
      runOk: run.ok,
    });
    result = {
      action,
      ok: run.ok,
      shootId: shoot.id,
      candidateId: candidate.id,
      status: shoot.status,
      score: decision.evaluator?.score ?? null,
    };
  }
} else if (action === 'run') {
  const shoot = findActiveShoot();
  if (!shoot) {
    result = { action, ok: false, reason: 'no active shoot to run' };
  } else {
    const run = runCandidate(shoot);
    shoot.runs = Array.isArray(shoot.runs) ? shoot.runs : [];
    shoot.runs.push({ ts: nowIso(), ...run });
    shoot.evaluation = decision.evaluator || shoot.evaluation || null;
    saveShoot(shoot);
    appendEvent(stateDir, 'shoot_validated', { shootId: shoot.id, runOk: run.ok });
    result = { action, ok: run.ok, shootId: shoot.id, candidateId: shoot.candidate.id, status: shoot.status };
  }
} else if (action === 'lignify') {
  const shoot = findActiveShoot();
  if (!shoot) {
    result = { action, ok: false, reason: 'no active shoot to lignify' };
  } else {
    const moduleId = shoot.candidate.id;
    const moduleDir = path.join(p.modules, moduleId);
    fs.mkdirSync(moduleDir, { recursive: true });
    const candidateSource = path.resolve(repoRoot, shoot.candidate.entrypoint);
    const moduleEntry = path.join(moduleDir, 'entry.mjs');
    if (fs.existsSync(candidateSource)) {
      fs.copyFileSync(candidateSource, moduleEntry);
    }
    const moduleRecord = {
      id: moduleId,
      title: shoot.title,
      status: 'lignified',
      shootId: shoot.id,
      source: path.relative(repoRoot, candidateSource),
      entrypoint: path.relative(repoRoot, moduleEntry),
      lignifiedAt: nowIso(),
      runs: shoot.runs?.length || 0,
      evaluation: decision.evaluator || shoot.evaluation || null,
    };
    writeJson(path.join(p.modules, `${moduleId}.json`), moduleRecord);
    shoot.status = 'lignified';
    shoot.lignifiedAt = moduleRecord.lignifiedAt;
    shoot.moduleId = moduleId;
    saveShoot(shoot);
    appendEvent(stateDir, 'shoot_lignified', {
      shootId: shoot.id,
      moduleId,
      score: decision.evaluator?.score ?? null,
    });
    result = { action, ok: true, shootId: shoot.id, moduleId, status: shoot.status };
  }
} else if (action === 'abscise') {
  const shoot = findActiveShoot();
  if (!shoot) {
    result = { action, ok: false, reason: 'no active shoot to abscise' };
  } else {
    shoot.status = 'abscised';
    shoot.abscisedAt = nowIso();
    shoot.absciseReason = reason;
    saveShoot(shoot);
    const lesson = {
      id: `lesson-${shoot.id}`,
      ts: nowIso(),
      shootId: shoot.id,
      candidateId: shoot.candidate.id,
      reason,
      findings: decision.evaluator?.findings || shoot.evaluation?.findings || [],
    };
    appendJsonl(p.lessons, lesson);
    appendEvent(stateDir, 'shoot_abscised', {
      shootId: shoot.id,
      candidateId: shoot.candidate.id,
      reason,
    });
    result = { action, ok: true, shootId: shoot.id, candidateId: shoot.candidate.id, status: shoot.status };
  }
} else if (action === 'wait') {
  appendEvent(stateDir, 'dormant', { reason: reason || 'wait requested' });
  result = { action: 'wait', ok: true, reason: reason || 'wait requested' };
} else {
  result = { action, ok: false, reason: `unknown action: ${action}` };
}

if (result.action === 'wait' && !result.ok) {
  appendEvent(stateDir, 'dormant', { reason: result.reason });
}
console.log(jsonOutput(result));
if (!result.ok) process.exit(1);

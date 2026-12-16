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
const seedConfig = readJson(path.join(seedDir, 'seed.json'), {});
const actionEstimates = seedConfig.budget?.action_estimates || {};
const budgetLimit = Number(seedConfig.budget?.default_limit || 5000);
const budgetUnit = String(seedConfig.budget?.unit || 'ai-credit');
const BILLABLE_ACTIONS = new Set(['probe', 'run', 'lignify', 'abscise']);

function actionCredits(actionName) {
  return Math.max(0, Number(actionEstimates[actionName] ?? 0));
}

function leaseCycle(units) {
  const result = spawnSync(
    process.execPath,
    [
      path.join(repoRoot, 'mechanism/runtime/kernel.mjs'),
      'lease',
      '--state-dir',
      path.resolve(stateDir),
      '--units',
      String(units),
      '--limit',
      String(budgetLimit),
      '--unit',
      budgetUnit,
      '--reason',
      `growth-action:${action}`,
    ],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  if (result.status === 0) return { ok: true };
  return { ok: false, detail: String(result.stderr || '').trim() };
}

function runCandidate(shoot) {
  const runner = path.join(repoRoot, 'mechanism/growth/runners/local/run-shoot.mjs');
  const candidate = path.resolve(repoRoot, shoot.candidate.entrypoint);
  const result = spawnSync(
    process.execPath,
    [
      runner,
      '--state-dir',
      path.resolve(stateDir),
      '--seed-dir',
      path.resolve(repoRoot, seedDir),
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

function copyModuleEntry(candidateSource, moduleDir) {
  const source = fs.readFileSync(candidateSource, 'utf8');
  const sourceDir = path.dirname(candidateSource);
  const target = path.join(moduleDir, 'entry.mjs');
  const rewritten = source.replace(/(from\s+['"])(\.[^'"]+)(['"])/g, (match, prefix, specifier, suffix) => {
    const resolved = path.resolve(sourceDir, specifier);
    if (!fs.existsSync(resolved) || !resolved.startsWith(repoRoot + path.sep)) return match;
    const rel = path.relative(moduleDir, resolved).split(path.sep).join('/');
    return `${prefix}${rel.startsWith('.') ? rel : `./${rel}`}${suffix}`;
  });
  fs.writeFileSync(target, rewritten);
  return target;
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

const actionCost = BILLABLE_ACTIONS.has(action) ? actionCredits(action) : 0;

if (actionCost > 0) {
  const lease = leaseCycle(actionCost);
  if (!lease.ok) {
    const dormantReason = 'budget-denied';
    appendEvent(stateDir, 'dormant', { reason: dormantReason });
    console.log(
      jsonOutput({
        action: 'wait',
        ok: true,
        reason: dormantReason,
        requestedAction: action,
        detail: lease.detail,
      }),
    );
    process.exit(0);
  }
}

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
      copyModuleEntry(candidateSource, moduleDir);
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

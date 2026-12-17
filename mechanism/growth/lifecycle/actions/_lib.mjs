import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  appendEvent,
  appendJsonl,
  ensureState,
  latestShoot,
  nowIso,
  readJson,
  writeJson,
} from '../../../runtime/lib/store.mjs';

export function setup(args, repoRoot) {
  const stateDir = args['state-dir'] || 'organisms/target/state';
  const seedDir = args['seed-dir'] || 'seeds/flora';
  const p = ensureState(stateDir);
  return { stateDir, seedDir, p, repoRoot };
}

export function result(action, ok, fields = {}) {
  return {
    action,
    ok,
    status: fields.status || '',
    shootId: fields.shootId || '',
    candidateId: fields.candidateId || '',
    moduleId: fields.moduleId || '',
    reason: fields.reason || '',
  };
}

export function findShoot(p, stateDir, shootId) {
  if (shootId) {
    const direct = readJson(path.join(p.shoots, `${shootId}.json`), null);
    if (direct) return direct;
  }
  return latestShoot(stateDir, (shoot) => shoot.status === 'tender_shoot')?.shoot || null;
}

export function saveShoot(p, shoot) {
  shoot.updatedAt = nowIso();
  writeJson(path.join(p.shoots, `${shoot.id}.json`), shoot);
}

export function runCandidate(shoot, { stateDir, seedDir, repoRoot }) {
  const runner = path.join(repoRoot, 'mechanism/growth/runners/local/run-shoot.mjs');
  const candidate = path.resolve(repoRoot, shoot.candidate.entrypoint);
  const proc = spawnSync(
    process.execPath,
    [
      runner,
      '--state-dir',
      path.resolve(stateDir),
      '--seed-dir',
      path.resolve(repoRoot, seedDir),
      '--candidate',
      candidate,
    ],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  if (proc.status !== 0) {
    throw new Error(proc.stderr || `shoot runner failed with status ${proc.status}`);
  }
  return JSON.parse(proc.stdout);
}

export function copyModuleEntry(candidateSource, moduleDir, repoRoot) {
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

export function setCandidateStatus(p, candidateId, status) {
  const file = path.join(p.candidates, `${candidateId}.json`);
  const record = readJson(file, null);
  if (!record) return;
  record.status = status;
  record.updatedAt = nowIso();
  writeJson(file, record);
}

export function lignify(p, shoot, evaluation, { repoRoot }) {
  const moduleId = shoot.candidate.id;
  const moduleDir = path.join(p.modules, moduleId);
  fs.mkdirSync(moduleDir, { recursive: true });
  const candidateSource = shoot.candidate.entrypoint
    ? path.resolve(repoRoot, shoot.candidate.entrypoint)
    : null;
  let moduleEntry = null;
  if (candidateSource && fs.existsSync(candidateSource)) {
    moduleEntry = path.join(moduleDir, 'entry.mjs');
    copyModuleEntry(candidateSource, moduleDir, repoRoot);
  } else if (shoot.candidate.taskId) {
    const taskFile = path.join(p.tasks, `${shoot.candidate.taskId}.json`);
    if (fs.existsSync(taskFile)) {
      moduleEntry = path.join(moduleDir, 'task.json');
      fs.copyFileSync(taskFile, moduleEntry);
    }
  }
  const moduleRecord = {
    id: moduleId,
    title: shoot.title,
    status: 'lignified',
    kind: shoot.candidate.kind || null,
    implementation: shoot.candidate.implementation || null,
    platform: shoot.candidate.platform || null,
    taskId: shoot.candidate.taskId || null,
    shootId: shoot.id,
    source: candidateSource && fs.existsSync(candidateSource)
      ? path.relative(repoRoot, candidateSource)
      : shoot.candidate.taskId
        ? `human-task:${shoot.candidate.taskId}`
        : 'unknown',
    entrypoint: moduleEntry ? path.relative(repoRoot, moduleEntry) : '',
    lignifiedAt: nowIso(),
    runs: shoot.runs?.length || 0,
    evaluation: evaluation || shoot.evaluation || null,
  };
  writeJson(path.join(p.modules, `${moduleId}.json`), moduleRecord);
  shoot.status = 'lignified';
  shoot.lignifiedAt = moduleRecord.lignifiedAt;
  shoot.moduleId = moduleId;
  shoot.evaluation = evaluation || shoot.evaluation || null;
  saveShoot(p, shoot);
  setCandidateStatus(p, moduleId, 'lignified');
  appendEvent(p.root, 'shoot_lignified', {
    shootId: shoot.id,
    moduleId,
    score: evaluation?.score ?? null,
  });
  return moduleRecord;
}

export function abscise(p, shoot, evaluation, reasonText) {
  shoot.status = 'abscised';
  shoot.abscisedAt = nowIso();
  shoot.absciseReason = reasonText;
  shoot.evaluation = evaluation || shoot.evaluation || null;
  saveShoot(p, shoot);
  setCandidateStatus(p, shoot.candidate.id, 'abscised');
  const lesson = {
    id: `lesson-${shoot.id}`,
    ts: nowIso(),
    shootId: shoot.id,
    candidateId: shoot.candidate.id,
    reason: reasonText,
    findings: evaluation?.findings || shoot.evaluation?.findings || [],
  };
  appendJsonl(p.lessons, lesson);
  appendEvent(p.root, 'shoot_abscised', {
    shootId: shoot.id,
    candidateId: shoot.candidate.id,
    reason: reasonText,
  });
}

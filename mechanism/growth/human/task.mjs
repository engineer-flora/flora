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

const { args, positional } = parseArgs();
const command = positional[0] || 'list';
const stateDir = args['state-dir'] || 'organisms/target/state';
const p = ensureState(stateDir);

function listTasks(status) {
  const names = fs.existsSync(p.tasks)
    ? fs.readdirSync(p.tasks).filter((name) => name.endsWith('.json'))
    : [];
  return names
    .map((name) => readJson(path.join(p.tasks, name), null))
    .filter(Boolean)
    .filter((task) => !status || task.status === status)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

if (command === 'list') {
  const tasks = listTasks(args.status ? String(args.status) : null);
  console.log(
    jsonOutput(
      tasks.map((task) => ({
        id: task.id,
        title: task.title,
        platform: task.platform,
        status: task.status,
        createdAt: task.createdAt,
        completedAt: task.completedAt || null,
        result: task.result || null,
      })),
    ),
  );
  process.exit(0);
}

if (command === 'complete') {
  const taskId = String(args['task-id'] || '');
  if (!taskId) {
    console.error('complete requires --task-id <id>');
    process.exit(2);
  }
  const taskFile = path.join(p.tasks, `${taskId}.json`);
  const task = readJson(taskFile, null);
  if (!task) {
    console.error(`task not found: ${taskId}`);
    process.exit(2);
  }
  if (task.status === 'done') {
    console.error(`task already completed: ${taskId}`);
    process.exit(2);
  }
  const url = String(args.url || '').trim();
  if (!url) {
    console.error('complete requires --url <permalink>');
    process.exit(2);
  }
  let metrics = {};
  if (args.metrics) {
    try {
      metrics = JSON.parse(String(args.metrics));
      if (!metrics || typeof metrics !== 'object' || Array.isArray(metrics)) {
        throw new Error('metrics must be a JSON object');
      }
    } catch (error) {
      console.error(`invalid --metrics JSON: ${error.message}`);
      process.exit(2);
    }
  }
  const note = String(args.note || '').trim();
  const result = { url, note, metrics };
  task.status = 'done';
  task.completedAt = nowIso();
  task.result = result;
  writeJson(taskFile, task);

  const shootIds = fs.existsSync(p.shoots)
    ? fs.readdirSync(p.shoots).filter((name) => name.endsWith('.json')).sort().reverse()
    : [];
  let updatedShootId = task.shootId || '';
  for (const name of shootIds) {
    const shoot = readJson(path.join(p.shoots, name), null);
    if (!shoot) continue;
    if (shoot.taskId !== taskId && shoot.id !== task.shootId) continue;
    shoot.status = 'tender_shoot';
    shoot.taskResult = result;
    shoot.runs = Array.isArray(shoot.runs) ? shoot.runs : [];
    shoot.runs.push({ ts: nowIso(), ok: true, human: true, taskId, url });
    shoot.updatedAt = nowIso();
    writeJson(path.join(p.shoots, name), shoot);
    updatedShootId = shoot.id;
    const candidateFile = path.join(p.candidates, `${shoot.candidate?.id}.json`);
    const candidate = readJson(candidateFile, null);
    if (candidate) {
      candidate.status = 'tender_shoot';
      candidate.updatedAt = nowIso();
      writeJson(candidateFile, candidate);
    }
    break;
  }

  appendEvent(p.root, 'human_task_completed', {
    taskId,
    proposalId: task.proposalId,
    candidateId: task.candidateId,
    shootId: updatedShootId,
    platform: task.platform,
    url,
    metricKeys: Object.keys(metrics),
  });
  console.log(
    jsonOutput({
      ok: true,
      taskId,
      status: 'done',
      shootId: updatedShootId,
      url,
      metrics,
    }),
  );
  process.exit(0);
}

console.error('usage: task.mjs <list|complete> [--state-dir ...] [--task-id ...] --url ... [--metrics JSON]');
process.exit(2);

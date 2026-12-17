#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  appendEvent,
  ensureState,
  jsonOutput,
  nowIso,
  parseArgs,
  readJson,
  writeJson,
} from '../../runtime/lib/store.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const { args } = parseArgs();
const stateDir = args['state-dir'] || 'organisms/target/state';
const seedDir = args['seed-dir'] || 'seeds/flora';
const p = ensureState(stateDir);
const seed = readJson(path.join(seedDir, 'seed.json'), {});
const decision = readJson(path.join(p.decisions, 'latest.json'), {});
const proposal = decision.proposal;
if (!proposal || !proposal.id) {
  console.error('no valid proposal in latest decision');
  process.exit(2);
}
const platform = String(proposal.platform || '').toLowerCase();
const gated = new Set(
  (seed.human_policy?.human_gated_platforms || []).map((item) => String(item).toLowerCase()),
);
if (!platform || !gated.has(platform)) {
  console.error(`human task requires a human-gated platform; got ${platform || '(missing)'}`);
  process.exit(2);
}
if (proposal.implementation && proposal.implementation !== 'human') {
  console.error(`proposal implementation is ${proposal.implementation}, not human`);
  process.exit(2);
}

const id = String(proposal.id);
const now = Date.now();
const taskId = `task-${id}-${now}`;
const shootId = `shoot-${id}-${now}`;
const reason = String(decision.reason || '');

const task = {
  id: taskId,
  proposalId: id,
  candidateId: id,
  shootId,
  title: proposal.title || id,
  description: proposal.description || '',
  kind: proposal.kind || 'leaf',
  implementation: 'human',
  platform,
  taskType: proposal.taskType || 'post',
  instructions: proposal.expectedArtifact || proposal.description || '',
  expectedSignal: proposal.expectedSignal || '',
  hypothesis: proposal.hypothesis || null,
  expectedArtifact: proposal.expectedArtifact || null,
  status: 'open',
  createdAt: nowIso(),
  completedAt: null,
  result: null,
  reason,
};
writeJson(path.join(p.tasks, `${taskId}.json`), task);

const candidate = {
  id,
  title: proposal.title || id,
  description: proposal.description || '',
  kind: proposal.kind || 'leaf',
  implementation: 'human',
  platform,
  expectedSignal: proposal.expectedSignal || null,
  hypothesis: proposal.hypothesis || null,
  expectedArtifact: proposal.expectedArtifact || null,
  entrypoint: '',
  taskId,
  status: 'awaiting_human',
  origin: 'proposed',
  proposalId: id,
  createdAt: nowIso(),
};
writeJson(path.join(p.candidates, `${id}.json`), candidate);

const shoot = {
  id: shootId,
  ts: nowIso(),
  createdAt: nowIso(),
  updatedAt: nowIso(),
  status: 'awaiting_human',
  candidate,
  title: candidate.title,
  taskId,
  runs: [],
  evaluation: null,
};
writeJson(path.join(p.shoots, `${shootId}.json`), shoot);

const proposalRecord = readJson(path.join(p.proposals, `${id}.json`), {
  ...proposal,
  ts: nowIso(),
  reason,
});
proposalRecord.status = 'awaiting_human';
proposalRecord.kind = candidate.kind;
proposalRecord.implementation = 'human';
proposalRecord.platform = platform;
proposalRecord.candidateId = id;
proposalRecord.taskId = taskId;
proposalRecord.shootId = shootId;
writeJson(path.join(p.proposals, `${id}.json`), proposalRecord);

appendEvent(p.root, 'candidate_proposed', {
  proposalId: id,
  title: candidate.title,
  reason,
  kind: candidate.kind,
  implementation: 'human',
  platform,
});
appendEvent(p.root, 'human_task_created', {
  taskId,
  proposalId: id,
  candidateId: id,
  shootId,
  platform,
  title: candidate.title,
});

console.log(
  jsonOutput({
    action: 'propose',
    ok: true,
    status: 'awaiting_human',
    shootId,
    candidateId: id,
    moduleId: '',
    reason: `awaiting human task ${taskId} on ${platform}`,
  }),
);

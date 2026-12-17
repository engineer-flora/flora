#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  appendEvent,
  ensureState,
  nowIso,
  parseArgs,
  readJson,
  writeJson,
} from '../../runtime/lib/store.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const { args } = parseArgs();
const stateDir = args['state-dir'] || 'organisms/target/state';
const p = ensureState(stateDir);
const decision = readJson(path.join(p.decisions, 'latest.json'), {});
const proposal = decision.proposal;
if (!proposal || !/^[a-z0-9][a-z0-9-]{1,47}$/.test(String(proposal.id || ''))) {
  console.error('no valid proposal in latest decision');
  process.exit(2);
}
const id = String(proposal.id);
const sourcePath = path.join(p.candidates, `${id}.mjs`);
const specFile = args['spec-file']
  ? path.resolve(repoRoot, String(args['spec-file']))
  : path.join(p.root, 'specs', `${id}.json`);
if (!fs.existsSync(specFile)) {
  console.error(`refined spec missing; cannot implement: ${specFile}`);
  process.exit(2);
}
const spec = readJson(specFile, null);
if (!spec || spec.feasible !== true) {
  console.error(`refined spec is invalid or infeasible: ${specFile}`);
  process.exit(2);
}
if (spec.proposalId !== id) {
  console.error(`refined spec proposal mismatch: expected ${id}, got ${spec.proposalId}`);
  process.exit(2);
}
if (!Array.isArray(spec.acceptance) || !spec.acceptance.length) {
  console.error(`refined spec has no acceptance criteria: ${specFile}`);
  process.exit(2);
}
const reason = String(decision.reason || '');
const specFileRepoRelative = path.relative(repoRoot, specFile).split(path.sep).join('/');

const proposalRecord = {
  ...proposal,
  status: 'implementing',
  ts: nowIso(),
  reason,
  expectedValue: decision.expectedValue || decision.steering?.llm?.validated?.expectedValue || null,
  confidence: decision.steering?.llm?.validated?.confidence ?? null,
  source: decision.steering?.llm?.model || decision.steering?.source || 'unknown',
  specFile: specFileRepoRelative,
};
writeJson(path.join(p.proposals, `${id}.json`), proposalRecord);
appendEvent(p.root, 'candidate_proposed', {
  proposalId: id,
  title: proposal.title || id,
  reason,
});

const handoffFile = path.join(repoRoot, '.flora', 'handoff', 'implementation.json');
writeJson(handoffFile, {
  proposalId: id,
  proposal,
  reason,
  spec,
  paths: {
    repoRoot,
    stateDir: p.root,
    specFile,
    specFileRelative: `specs/${id}.json`,
    candidateSource: sourcePath,
    candidateSourceRelative: `candidates/${id}.mjs`,
    outputDir: path.join(p.root, 'outputs'),
    outputRelative: `outputs/${id}.md`,
  },
});
process.stdout.write('ready');

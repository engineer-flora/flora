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

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../..');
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
const sourcePathForPrompt = path.relative(repoRoot, sourcePath).split(path.sep).join('/');
const stateDirForPrompt = path.relative(repoRoot, p.root).split(path.sep).join('/') || '.';
const reason = String(decision.reason || '');

const proposalRecord = {
  ...proposal,
  status: 'implementing',
  ts: nowIso(),
  reason,
  expectedValue: decision.expectedValue || decision.steering?.llm?.validated?.expectedValue || null,
  confidence: decision.steering?.llm?.validated?.confidence ?? null,
  source: decision.steering?.llm?.model || decision.steering?.source || 'unknown',
};
writeJson(path.join(p.proposals, `${id}.json`), proposalRecord);
appendEvent(p.root, 'candidate_proposed', {
  proposalId: id,
  title: proposal.title || id,
  reason,
});

const prompt = [
  'You are the growth implementation unit of a Digital Flora organism.',
  'Implement the approved proposal as a self-contained Node.js ESM candidate script.',
  '',
  'Proposal:',
  `- id: ${id}`,
  `- title: ${proposal.title || id}`,
  `- description: ${proposal.description || ''}`,
  `- hypothesis: ${proposal.hypothesis || ''}`,
  `- expectedArtifact: ${proposal.expectedArtifact || ''}`,
  `- kind: ${proposal.kind || 'leaf'}`,
  `- implementation: ${proposal.implementation || 'agent'}`,
  `- platform: ${proposal.platform || 'n/a'}`,
  `- expectedSignal: ${proposal.expectedSignal || ''}`,
  '',
  `Create exactly one new file: ${sourcePathForPrompt}`,
  'Do not modify any other file. Do not commit. Do not create extra files.',
  '',
  'Candidate contract:',
  `- Invoked as: node entry.mjs --state-dir <path> (default ${stateDirForPrompt})`,
  '- Allowed imports: node:fs and node:path only.',
  '- State layout under --state-dir: memory/facts.jsonl (fields: text, source, confidence, tags), memory/inferences.jsonl, memory/lessons.jsonl, proposals/*.json, modules/*.json, public/progress.json, public/digest.md, outputs/.',
  `- Write the main artifact under <state-dir>/outputs/${id}.md (or .json), creating directories if needed.`,
  '- Print one JSON line to stdout: {"ok":true,"output":"<path>",...}.',
  '- Hard rules: no network, no child_process, no eval/new Function, no dynamic import/require, no appendFile; never write outside <state-dir>; only write under <state-dir>/outputs/; never write memory/, proposals/, or lessons/ (only perception writes facts); never modify seeds/ or mechanism/; no external side effects or posting.',
  '- Be truthful and provenance-grounded: read facts.jsonl at runtime and quote sources; do not invent facts. If there is not enough data, write a clear report saying so.',
  '- Keep it simple, deterministic, and inspectable (under ~200 lines).',
  '- Verify with node --check on the new file. Do not execute it against the live state; the lifecycle runner will run it.',
  '',
  `Live state directory: ${p.root}`,
].join('\n');

process.stdout.write(prompt);

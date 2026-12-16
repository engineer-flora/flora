#!/usr/bin/env node
import fs from 'node:fs';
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
} from '../../../runtime/lib/store.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const { args } = parseArgs();
const stateDir = args['state-dir'] || 'organisms/target/state';
const p = ensureState(stateDir);
const action = String(args.action || 'wait');
const reason = String(args.reason || '');
const shootId = String(args['shoot-id'] || '');
const candidateId = String(args['candidate-id'] || '');
const expectedValueArg = String(args['expected-value'] || '');
const confidenceArg = Number(args.confidence || 0);
const mode = String(args.mode || 'coded');
const source = String(args.source || 'coded');
const skippedLlm = String(args['skipped-llm'] || '');
const metaFileArg = String(args['meta-file'] || '');

let steeringInfo;
if (metaFileArg) {
  const metaPath = path.isAbsolute(metaFileArg) ? metaFileArg : path.resolve(repoRoot, metaFileArg);
  steeringInfo = readJson(metaPath, null);
}
if (!steeringInfo) {
  steeringInfo = { mode, source };
  if (skippedLlm) steeringInfo.skippedLlm = skippedLlm;
}

const candidate = candidateId ? readJson(path.join(p.candidates, `${candidateId}.json`), null) : null;
let evaluation = null;
if (shootId) {
  const evalFile = readJson(path.join(p.eval, `${shootId}.json`), null);
  if (evalFile) {
    const { ts, shootId: evalShootId, ...rest } = evalFile;
    evaluation = rest;
  }
}

let proposal = null;
let expectedValue = expectedValueArg || null;
let confidence = Number.isFinite(confidenceArg) ? confidenceArg : null;
if (action === 'propose') {
  const validated = steeringInfo.validated || {};
  proposal = validated.proposal || null;
  expectedValue = validated.expectedValue || expectedValue || null;
  if (typeof validated.confidence === 'number') confidence = validated.confidence;
}

const decision = {
  id: `decision-${Date.now()}`,
  ts: nowIso(),
  action,
  reason,
  shootId: shootId || null,
  candidate,
  ...(action === 'propose' ? { proposal, expectedValue } : {}),
  evaluator: evaluation,
  steering: steeringInfo,
};
writeJson(path.join(p.decisions, 'latest.json'), decision);
appendEvent(p.root, 'steering_decision', {
  decisionId: decision.id,
  action,
  reason,
  shootId: shootId || null,
  candidateId: candidateId || null,
  proposalId: proposal?.id || steeringInfo.validated?.proposal?.id || null,
  score: evaluation?.score ?? null,
  source: steeringInfo.source,
  mode: steeringInfo.mode,
  ...(steeringInfo.llm?.model ? { model: steeringInfo.llm.model } : {}),
  ...(Number.isFinite(steeringInfo.llm?.credits) ? { credits: steeringInfo.llm.credits } : {}),
});
console.log(jsonOutput(decision));

#!/usr/bin/env node
import path from 'node:path';
import {
  appendEvent,
  appendJsonl,
  ensureState,
  hashId,
  jsonOutput,
  nowIso,
  parseArgs,
  readJson,
  readJsonl,
} from '../../runtime/lib/store.mjs';

const { args } = parseArgs();
const stateDir = args['state-dir'] || 'organisms/target/state';
const inputFile = args.input || 'organisms/target/inputs/cycle-001.json';

const p = ensureState(stateDir);
const input = readJson(inputFile, null);
if (!input) {
  console.error(`input not found: ${inputFile}`);
  process.exit(2);
}

const signals = Array.isArray(input) ? input : input.signals || input.observations || [];
const existingFactIds = new Set(readJsonl(p.facts).map((r) => r.id));
const existingInferenceIds = new Set(readJsonl(p.inferences).map((r) => r.id));

let factsRecorded = 0;
let inferencesQuarantined = 0;
let observations = 0;
let duplicates = 0;

for (const signal of signals) {
  const text = String(signal.text || '').trim();
  if (!text) continue;
  const source = String(signal.source || '').trim();
  const kind = String(signal.kind || 'observation').toLowerCase();
  const confidence = Number.isFinite(Number(signal.confidence)) ? Number(signal.confidence) : 0.5;
  const tags = Array.isArray(signal.tags) ? signal.tags.map(String) : [];
  const id = signal.id ? String(signal.id) : `mem-${hashId(kind, source, text)}`;

  if (kind === 'fact' && source) {
    if (existingFactIds.has(id)) {
      duplicates++;
      continue;
    }
    existingFactIds.add(id);
    const record = {
      id,
      ts: nowIso(),
      kind: 'fact',
      text,
      source,
      confidence,
      tags,
      inputId: input.id || null,
    };
    appendJsonl(p.facts, record);
    appendEvent(stateDir, 'fact_recorded', { id, source, confidence, tags });
    factsRecorded++;
  } else if (kind === 'inference' || (kind === 'fact' && !source)) {
    if (existingInferenceIds.has(id)) {
      duplicates++;
      continue;
    }
    existingInferenceIds.add(id);
    const record = {
      id,
      ts: nowIso(),
      kind: 'inference',
      text,
      source: source || null,
      confidence,
      tags,
      reason: kind === 'inference' ? 'declared_inference' : 'missing_provenance',
      inputId: input.id || null,
    };
    appendJsonl(p.inferences, record);
    appendEvent(stateDir, 'inference_quarantined', {
      id,
      reason: record.reason,
      confidence,
    });
    inferencesQuarantined++;
  } else {
    observations++;
    appendEvent(stateDir, 'observation_recorded', { text, source: source || null, tags });
  }
}

const summary = {
  input: path.basename(inputFile),
  factsRecorded,
  inferencesQuarantined,
  observations,
  duplicates,
  factsTotal: existingFactIds.size,
  inferencesTotal: existingInferenceIds.size,
};
appendEvent(stateDir, 'perception_completed', summary);
console.log(jsonOutput(summary));

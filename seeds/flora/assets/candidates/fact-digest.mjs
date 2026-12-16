#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {
  ensureState,
  jsonOutput,
  nowIso,
  parseArgs,
  readJsonl,
} from '../../../../mechanism/runtime/lib/store.mjs';

const { args } = parseArgs();
const stateDir = args['state-dir'] || 'organisms/target/state';
const p = ensureState(stateDir);
const facts = readJsonl(p.facts);
const inferences = readJsonl(p.inferences);
const outputFile = path.join(p.outputs, 'fact-digest.md');

const lines = [
  '# Digital Flora fact digest',
  '',
  `Generated: ${nowIso()}`,
  `Accepted facts: ${facts.length}`,
  `Quarantined inferences: ${inferences.length}`,
  '',
  '## Accepted facts',
  '',
];

if (!facts.length) {
  lines.push('_No accepted facts yet._');
} else {
  for (const fact of facts.slice(-20)) {
    const source = fact.source ? ` (${fact.source})` : '';
    lines.push(`- ${fact.text}${source}`);
  }
}

lines.push('');

fs.mkdirSync(p.outputs, { recursive: true });
fs.writeFileSync(outputFile, lines.join('\n'));
console.log(jsonOutput({ ok: true, output: outputFile, facts: facts.length, inferences: inferences.length }));

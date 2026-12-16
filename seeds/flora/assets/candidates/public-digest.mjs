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

const PUBLIC_TAGS = new Set(['public', 'public-feed', 'publishing', 'social', 'protocol']);
const PRIVATE_TAGS = new Set(['host-feedback', 'balance', 'account-status', 'charges', 'useful']);

const publicFacts = facts.filter((fact) => {
  const tags = Array.isArray(fact.tags) ? fact.tags : [];
  return tags.some((tag) => PUBLIC_TAGS.has(tag)) && !tags.some((tag) => PRIVATE_TAGS.has(tag));
});

const lines = [
  '# Digital Flora public digest',
  '',
  `Generated: ${nowIso()}`,
  '',
  '_Generated only from accepted, provenance-tagged facts. Inferences stay quarantined._',
  '',
];

if (!publicFacts.length) {
  lines.push('_No public facts have been accepted yet._');
} else {
  for (const fact of publicFacts.slice(-30)) {
    const source = fact.source ? ` (${fact.source})` : '';
    lines.push(`- ${fact.text}${source}`);
  }
}

lines.push(
  '',
  `Accepted facts: ${facts.length} · Public facts: ${publicFacts.length} · Quarantined inferences: ${inferences.length}`,
  '',
);

const outputFile = path.join(p.public, 'digest.md');
fs.mkdirSync(p.public, { recursive: true });
fs.writeFileSync(outputFile, lines.join('\n'));

console.log(
  jsonOutput({
    ok: true,
    output: outputFile,
    publicFacts: publicFacts.length,
    totalFacts: facts.length,
    inferences: inferences.length,
  }),
);

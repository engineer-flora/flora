#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureState, parseArgs, readJson, writeJson } from '../../runtime/lib/store.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const { args } = parseArgs();
const stateDir = args['state-dir'] || 'organisms/target/state';
const seedDir = args['seed-dir'] || 'seeds/flora';
const p = ensureState(stateDir);
const decision = readJson(path.join(p.decisions, 'latest.json'), {});
const proposal = decision.proposal;
if (!proposal || !proposal.id) {
  console.error('no valid proposal in latest decision');
  process.exit(2);
}
const id = String(proposal.id);
const specPath = path.join(p.root, 'specs', `${id}.json`);
if (fs.existsSync(specPath)) {
  process.stdout.write('');
  process.exit(0);
}
const seed = readJson(path.join(seedDir, 'seed.json'), {});
const handoffFile = path.join(repoRoot, '.flora', 'handoff', 'refinement.json');
writeJson(handoffFile, {
  proposalId: id,
  proposal,
  reason: decision.reason || '',
  corePrinciple: seed.core_principle || '',
  arenas: seed.arenas || {},
  humanPolicy: seed.human_policy || {},
  paths: {
    repoRoot,
    stateDir: p.root,
    specFile: specPath,
    specFileRelative: `specs/${id}.json`,
  },
});
process.stdout.write('ready');

#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsonOutput, parseArgs, readJson } from '../../../runtime/lib/store.mjs';
import { setup } from './_lib.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const { args } = parseArgs();
const { p } = setup(args, repoRoot);
const decision = readJson(path.join(p.decisions, 'latest.json'), {});
const action = String(decision.action || 'wait');
console.log(
  jsonOutput({
    action: ['probe', 'run', 'lignify', 'abscise', 'propose', 'wait'].includes(action) ? action : 'wait',
    reason: String(decision.reason || ''),
    shootId: String(decision.shootId || ''),
    candidateId: String(decision.candidate?.id || ''),
    proposalId: String(decision.proposal?.id || ''),
    proposalKind: String(decision.proposal?.kind || ''),
    proposalImplementation: String(decision.proposal?.implementation || 'agent'),
    proposalPlatform: String(decision.proposal?.platform || ''),
  }),
);

#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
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

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../..');
const { args } = parseArgs();
const stateDir = args['state-dir'] || 'organisms/target/state';
const p = ensureState(stateDir);
const decision = readJson(path.join(p.decisions, 'latest.json'), {});
const proposal = decision.proposal;
if (!proposal || !/^[a-z0-9][a-z0-9-]{1,47}$/.test(String(proposal.id || ''))) {
  console.log(jsonOutput({ ok: false, candidateId: '', error: 'no valid proposal in latest decision' }));
  process.exit(0);
}
const id = String(proposal.id);
const sourcePath = path.join(p.candidates, `${id}.mjs`);
const proposalFile = path.join(p.proposals, `${id}.json`);
const proposalRecord = readJson(proposalFile, { ...proposal, ts: nowIso() });

function fail(error) {
  proposalRecord.status = 'implementation_failed';
  proposalRecord.error = String(error).slice(0, 500);
  writeJson(proposalFile, proposalRecord);
  appendEvent(p.root, 'candidate_implementation_failed', {
    proposalId: id,
    error: String(error).slice(0, 500),
  });
  console.log(jsonOutput({ ok: false, candidateId: '', error: String(error).slice(0, 500) }));
  process.exit(0);
}

const FORBIDDEN = [
  /child_process/,
  /\bfetch\s*\(/,
  /\bhttps?:\/\//,
  /\beval\s*\(/,
  /\bnew\s+Function\b/,
  /\brequire\s*\(/,
  /\bimport\s*\(/,
  /\bappendFile(Sync)?\b/,
];

if (!fs.existsSync(sourcePath)) {
  fail(`opencode did not create candidate source at ${path.relative(repoRoot, sourcePath)}`);
}
const code = fs.readFileSync(sourcePath, 'utf8');
if (code.trim().length < 80) fail('generated code is empty or too short');
if (code.length > 60000) fail('generated code exceeds 60k characters');
for (const pattern of FORBIDDEN) {
  if (pattern.test(code)) fail(`generated code contains forbidden pattern: ${pattern}`);
}
if (/\bseeds\//.test(code) || /\bmechanism\//.test(code)) {
  fail('generated code references seed or mechanism paths');
}
if (
  /\b(writeFileSync|writeFile|createWriteStream|copyFileSync|copyFile|renameSync|unlinkSync|rmSync)\b[\s\S]{0,240}\b(factsPath|factsFile|inferences|lessons|memory|proposals)\b/.test(
    code,
  )
) {
  fail('generated code must not write to memory, proposals, or lessons');
}
const syntax = spawnSync(process.execPath, ['--check', sourcePath], {
  cwd: repoRoot,
  encoding: 'utf8',
});
if (syntax.status !== 0) {
  fs.rmSync(sourcePath, { force: true });
  fail(`generated code failed node --check: ${String(syntax.stderr || '').slice(0, 500)}`);
}

const candidate = {
  id,
  title: proposal.title || id,
  description: proposal.description || '',
  kind: proposal.kind || 'leaf',
  implementation: proposal.implementation || 'agent',
  platform: proposal.platform || null,
  expectedSignal: proposal.expectedSignal || null,
  hypothesis: proposal.hypothesis || null,
  expectedArtifact: proposal.expectedArtifact || null,
  entrypoint: path.relative(repoRoot, sourcePath).split(path.sep).join('/'),
  status: 'implemented',
  origin: 'proposed',
  proposalId: id,
  specFile: path.relative(repoRoot, path.join(p.root, 'specs', `${id}.json`)).split(path.sep).join('/'),
  createdAt: nowIso(),
  generatedBy: 'opencode',
};
writeJson(path.join(p.candidates, `${id}.json`), candidate);
proposalRecord.status = 'implemented';
proposalRecord.candidateId = id;
proposalRecord.implementedAt = nowIso();
writeJson(proposalFile, proposalRecord);
appendEvent(p.root, 'candidate_implemented', {
  proposalId: id,
  candidateId: id,
  entrypoint: candidate.entrypoint,
});
console.log(jsonOutput({ ok: true, candidateId: id, error: '' }));

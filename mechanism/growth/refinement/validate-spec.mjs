#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  appendEvent,
  appendJsonl,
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
  console.log(jsonOutput({ ok: false, feasible: false, specFile: '', error: 'no proposal in latest decision' }));
  process.exit(0);
}
const id = String(proposal.id);
const specPath = path.join(p.root, 'specs', `${id}.json`);
const proposalFile = path.join(p.proposals, `${id}.json`);
const proposalRecord = readJson(proposalFile, { ...proposal, ts: nowIso() });
const specFileRel = specPath.startsWith(repoRoot + path.sep)
  ? path.relative(repoRoot, specPath).split(path.sep).join('/')
  : specPath;

function fail(error, feasible = false) {
  proposalRecord.status = feasible ? 'refinement_failed' : 'refinement_rejected';
  proposalRecord.error = String(error).slice(0, 500);
  proposalRecord.updatedAt = nowIso();
  writeJson(proposalFile, proposalRecord);
  appendEvent(p.root, 'spec_validation_failed', { proposalId: id, error: String(error).slice(0, 500) });
  if (!feasible) {
    appendJsonl(p.lessons, {
      id: `lesson-refinement-${id}`,
      ts: nowIso(),
      proposalId: id,
      candidateId: id,
      reason: String(error).slice(0, 500),
      findings: ['refinement rejected proposal before implementation'],
    });
  }
  console.log(jsonOutput({ ok: false, feasible: false, specFile: '', error: String(error).slice(0, 500) }));
  process.exit(0);
}

if (!fs.existsSync(specPath)) fail('refinement did not produce a spec file', true);
let spec;
try {
  spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
} catch (error) {
  fail(`invalid spec JSON: ${error.message}`, true);
}
if (!spec || typeof spec !== 'object') fail('spec is not an object', true);
if (spec.proposalId !== id) fail(`spec.proposalId must be ${id}`, true);
if (typeof spec.feasible !== 'boolean') fail('spec.feasible must be a boolean', true);
if (!spec.feasible) {
  const reason = String(spec.reason || spec.error || 'proposal marked infeasible during refinement');
  fail(reason, false);
}
const requiredText = [
  ['value.recipient', spec.value?.recipient],
  ['value.endToEndFlow', spec.value?.endToEndFlow],
  ['value.whyItMatters', spec.value?.whyItMatters],
  ['deliverable.type', spec.deliverable?.type],
  ['deliverable.integration', Array.isArray(spec.deliverable?.integration) ? spec.deliverable.integration.filter(Boolean).join(' ') : ''],
  ['scope.in', Array.isArray(spec.scope?.in) ? spec.scope.in.filter(Boolean).join(' ') : ''],
  ['acceptance', Array.isArray(spec.acceptance) && spec.acceptance.length ? 'ok' : ''],
  ['failureMode', spec.failureMode],
];
for (const [name, value] of requiredText) {
  if (typeof value !== 'string' || !value.trim()) fail(`spec missing required ${name}`, true);
}
const kind = String(spec.kind || proposal.kind || 'leaf').toLowerCase();
const implementation = String(spec.implementation || proposal.implementation || 'agent').toLowerCase();
if (!['root', 'leaf', 'ops'].includes(kind)) fail(`invalid spec.kind: ${kind}`, true);
if (!['code', 'agent', 'human'].includes(implementation)) fail(`invalid spec.implementation: ${implementation}`, true);
const deliverableType = String(spec.deliverable.type || '').toLowerCase();
if (!['artifact', 'human_task'].includes(deliverableType)) {
  fail(`deliverable.type "${deliverableType}" is not supported by the current implementation runner; connector/ops runtime integrations need a real runner. Mark feasible=false instead of degrading to a report.`, false);
}
if (implementation === 'human' && deliverableType !== 'human_task') {
  fail('human implementation requires deliverable.type human_task', true);
}
if ((kind === 'root' || kind === 'ops') && deliverableType === 'artifact') {
  fail(
    `${kind} growth needs a real end-to-end integration (connector sensing or operational wiring); a state artifact/report is not a ${kind} capability. Mark feasible=false until the matching runner exists.`,
    false,
  );
}
const safePath = (value) => {
  const rel = String(value || '').replace(/\\/g, '/');
  if (!rel || rel.startsWith('/') || rel.includes('..')) return null;
  if (/^(memory|proposals|lessons|seeds|mechanism)(\/|$)/.test(rel)) return null;
  if (!/^(outputs|public)\//.test(rel)) return null;
  return rel;
};
const checks = [];
for (const [index, check] of (spec.acceptance || []).entries()) {
  const type = String(check?.type || '').toLowerCase();
  const checkId = String(check?.id || `A${index + 1}`);
  if (!['artifact_exists', 'artifact_contains', 'human_task_open'].includes(type)) {
    fail(`acceptance ${checkId} has unsupported type: ${type || '(empty)'}`, true);
  }
  if (type === 'artifact_exists') {
    const rel = safePath(check.path);
    if (!rel) fail(`acceptance ${checkId} path must stay under outputs/ or public/`, true);
    checks.push({ id: checkId, type, path: rel });
  } else if (type === 'artifact_contains') {
    const rel = safePath(check.path);
    if (!rel || !Array.isArray(check.includes) || !check.includes.length) {
      fail(`acceptance ${checkId} needs a valid path and non-empty includes`, true);
    }
    checks.push({ id: checkId, type, path: rel, includes: check.includes.map(String) });
  } else {
    const platform = String(check.platform || spec.platform || proposal.platform || '').toLowerCase();
    const gated = new Set((seed.human_policy?.human_gated_platforms || []).map((item) => String(item).toLowerCase()));
    if (!platform || !gated.has(platform)) {
      fail(`acceptance ${checkId} human_task_open requires a human-gated platform`, true);
    }
    checks.push({ id: checkId, type, platform });
  }
}
if (deliverableType === 'artifact' && !checks.some((check) => check.type.startsWith('artifact_'))) {
  fail('artifact deliverable requires at least one artifact acceptance check', true);
}
if (deliverableType === 'human_task' && !checks.some((check) => check.type === 'human_task_open')) {
  fail('human_task deliverable requires a human_task_open acceptance check', true);
}

const normalized = {
  ...spec,
  proposalId: id,
  feasible: true,
  kind,
  implementation,
  specFile: specFileRel,
  validatedAt: nowIso(),
  acceptance: checks,
};
writeJson(specPath, normalized);
const md = [
  `# Spec — ${spec.value?.recipient || id}`,
  '',
  `- Proposal: ${id}`,
  `- Kind: ${kind}`,
  `- Implementation: ${implementation}`,
  `- Deliverable: ${deliverableType}`,
  `- Integrated into: ${(spec.deliverable?.integration || []).join('; ')}`,
  '',
  '## Value',
  spec.value?.whyItMatters || '',
  '',
  '## End-to-end flow',
  spec.value?.endToEndFlow || '',
  '',
  '## Scope in',
  ...(spec.scope?.in || []).map((item) => `- ${item}`),
  '',
  '## Scope out / non-goals',
  ...[...(spec.nonGoals || []), ...(spec.scope?.out || [])].map((item) => `- ${item}`),
  '',
  '## Acceptance criteria',
  ...checks.map((check) => `- ${check.id}: ${check.type} ${check.path || check.platform || ''}${check.includes ? ` includes ${JSON.stringify(check.includes)}` : ''}`),
  '',
  '## Failure mode',
  spec.failureMode || '',
  '',
].join('\n');
writeJson(specPath, normalized);
fs.writeFileSync(path.join(p.root, 'specs', `${id}.md`), md);
proposalRecord.status = 'spec_ready';
proposalRecord.specFile = specFileRel;
proposalRecord.updatedAt = nowIso();
delete proposalRecord.error;
writeJson(proposalFile, proposalRecord);
appendEvent(p.root, 'spec_validated', {
  proposalId: id,
  specFile: specFileRel,
  kind,
  implementation,
  deliverableType,
  checks: checks.length,
});
console.log(jsonOutput({ ok: true, feasible: true, specFile: specPath, error: '' }));

#!/usr/bin/env node
import {
  jsonOutput,
  latestShoot,
  parseArgs,
  readJson,
  readJsonl,
  statePaths,
} from '../../../mechanism/runtime/lib/store.mjs';

const { args } = parseArgs();
const stateDir = args['state-dir'] || 'organisms/target/state';
const p = statePaths(stateDir);

const facts = readJsonl(p.facts);
const inferences = readJsonl(p.inferences);
const shootFile = args.shoot;
const shoot = shootFile ? readJson(shootFile, null) : latestShoot(stateDir, (s) => s.status === 'tender_shoot')?.shoot || null;

const runs = Array.isArray(shoot?.runs) ? shoot.runs : [];
const successfulRuns = runs.filter((run) => run.ok).length;
const successRate = runs.length ? successfulRuns / runs.length : 0;
const avgConfidence = facts.length
  ? facts.reduce((sum, fact) => sum + Number(fact.confidence || 0), 0) / facts.length
  : 0;
const factCoverage = Math.min(facts.length / 5, 1);

const score = shoot
  ? Math.min(1, Math.max(0, 0.25 + 0.35 * successRate + 0.2 * factCoverage + 0.2 * avgConfidence))
  : Math.min(1, Math.max(0, 0.2 + 0.2 * factCoverage + 0.2 * avgConfidence));

const findings = [];
if (shoot) {
  findings.push(`Shoot ${shoot.id} has ${successfulRuns}/${runs.length} successful runs.`);
} else {
  findings.push('No active tender shoot; probing is needed before evaluation.');
}
findings.push(`${facts.length} accepted fact(s), ${inferences.length} quarantined inference(s).`);
if (avgConfidence < 0.6) findings.push('Average fact confidence is low; gather better-provenanced nutrients.');
if (runs.length === 0 && shoot) findings.push('Shoot has not been run yet; run it once to gather evidence.');

console.log(
  jsonOutput({
    score: Number(score.toFixed(3)),
    metrics: {
      facts: facts.length,
      inferences: inferences.length,
      shootRuns: runs.length,
      successfulRuns,
      successRate: Number(successRate.toFixed(3)),
      avgFactConfidence: Number(avgConfidence.toFixed(3)),
      factCoverage: Number(factCoverage.toFixed(3)),
    },
    findings,
  }),
);

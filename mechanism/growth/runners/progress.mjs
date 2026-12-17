#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {
  ensureState,
  jsonOutput,
  nowIso,
  parseArgs,
  readJson,
  readJsonl,
  statePaths,
  writeJson,
} from '../../runtime/lib/store.mjs';

const { args } = parseArgs();
const stateDir = args['state-dir'] || 'organisms/target/state';
const p = ensureState(stateDir);

const events = readJsonl(p.events);
const facts = readJsonl(p.facts);
const inferences = readJsonl(p.inferences);
const lessons = readJsonl(p.lessons);
const budget = readJson(p.budget, { limit: 0, used: 0 });
const shootFiles = fs.existsSync(p.shoots)
  ? fs.readdirSync(p.shoots).filter((name) => name.endsWith('.json'))
  : [];
const shoots = shootFiles.map((name) => readJson(path.join(p.shoots, name))).filter(Boolean);
const moduleFiles = fs.existsSync(p.modules)
  ? fs.readdirSync(p.modules).filter((name) => name.endsWith('.json'))
  : [];
const modules = moduleFiles.map((name) => readJson(path.join(p.modules, name))).filter(Boolean);
const proposalFiles = fs.existsSync(p.proposals)
  ? fs.readdirSync(p.proposals).filter((name) => name.endsWith('.json'))
  : [];
const proposals = proposalFiles.map((name) => readJson(path.join(p.proposals, name))).filter(Boolean);
const taskFiles = fs.existsSync(p.tasks)
  ? fs.readdirSync(p.tasks).filter((name) => name.endsWith('.json'))
  : [];
const tasks = taskFiles.map((name) => readJson(path.join(p.tasks, name))).filter(Boolean);
const latestDecision = readJson(path.join(p.decisions, 'latest.json'), null);
const publicEvents = events.map((event) => ({
  ts: event.ts,
  type: event.type,
  ...(event.action ? { action: event.action } : {}),
  ...(event.shootId ? { shootId: event.shootId } : {}),
  ...(event.candidateId ? { candidateId: event.candidateId } : {}),
  ...(event.proposalId ? { proposalId: event.proposalId } : {}),
  ...(event.reason ? { reason: event.reason } : {}),
  ...(event.score !== undefined && event.score !== null ? { score: event.score } : {}),
  ...(event.source ? { source: event.source } : {}),
  ...(event.mode ? { mode: event.mode } : {}),
  ...(event.model ? { model: event.model } : {}),
  ...(event.credits !== undefined ? { credits: event.credits } : {}),
  ...(event.runOk !== undefined ? { runOk: event.runOk } : {}),
  ...(event.used !== undefined ? { used: event.used } : {}),
  ...(event.remaining !== undefined ? { remaining: event.remaining } : {}),
}));

const summary = {
  generatedAt: nowIso(),
  cycles: events.filter((event) => event.type === 'steering_decision').length,
  memory: {
    facts: facts.length,
    inferences: inferences.length,
    lessons: lessons.length,
  },
  shoots: {
    total: shoots.length,
    tender: shoots.filter((shoot) => shoot.status === 'tender_shoot').length,
    lignified: shoots.filter((shoot) => shoot.status === 'lignified').length,
    abscised: shoots.filter((shoot) => shoot.status === 'abscised').length,
    failed: shoots.filter((shoot) => shoot.status === 'failed').length,
  },
  modules: {
    total: modules.length,
    active: modules.filter((module) => module.status === 'lignified').length,
    ids: modules.map((module) => module.id),
    byArena: {
      root: modules.filter((module) => module.kind === 'root').length,
      leaf: modules.filter((module) => module.kind === 'leaf').length,
      ops: modules.filter((module) => module.kind === 'ops').length,
    },
  },
  humanTasks: {
    total: tasks.length,
    open: tasks.filter((task) => task.status === 'open' || task.status === 'claimed').length,
    done: tasks.filter((task) => task.status === 'done').length,
    ids: tasks.filter((task) => task.status !== 'done').map((task) => task.id),
  },
  proposals: {
    total: proposals.length,
    ids: proposals.map((proposal) => proposal.id),
  },
  budget: {
    limit: Number(budget.limit || 0),
    used: Number(budget.used || 0),
    remaining: Number(budget.limit || 0) - Number(budget.used || 0),
  },
  latestDecision,
  eventsTotal: publicEvents.length,
  recentEvents: publicEvents.slice(-15),
};

writeJson(path.join(p.public, 'progress.json'), summary);
writeJson(path.join(p.public, 'events.json'), {
  generatedAt: summary.generatedAt,
  total: publicEvents.length,
  events: [...publicEvents].reverse(),
});
console.log(jsonOutput(summary));

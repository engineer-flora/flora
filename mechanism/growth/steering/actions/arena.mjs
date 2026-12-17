import fs from 'node:fs';
import path from 'node:path';
import { readJson, readJsonl } from '../../../runtime/lib/store.mjs';

function clamp(value) {
  return Math.max(0, Math.min(1, Number(value) || 0));
}

export function computeArenaState({ p, seed, facts, allShoots, allCandidates }) {
  const arenas = seed.arenas || {};
  const rootConfig = arenas.root || {};
  const leafConfig = arenas.leaf || {};
  const opsConfig = arenas.ops || {};
  const events = readJsonl(p.events);
  const latestCollection = [...events].reverse().find((event) => event.type === 'connector_collection');
  const connectorResults = Array.isArray(latestCollection?.connectors) ? latestCollection.connectors : [];
  const connectorFailures = connectorResults.filter((connector) => connector.ok === false).length;
  const connectorCount = connectorResults.length;

  const externalSignalTags = new Set([
    'external-response',
    'human-task',
    'engagement',
    'published-artifact',
    'url',
  ]);
  const externalSignals = facts.filter((fact) =>
    (fact.tags || []).some((tag) => externalSignalTags.has(tag)),
  ).length;

  const moduleFiles = fs.existsSync(p.modules)
    ? fs.readdirSync(p.modules).filter((name) => name.endsWith('.json'))
    : [];
  const modules = moduleFiles.map((name) => readJson(path.join(p.modules, name), null)).filter(Boolean);
  const opsCandidates = allCandidates.filter((candidate) => (candidate.kind || candidate.arena) === 'ops');
  const opsModules = modules.filter((module) => module.kind === 'ops').length;

  const taskFiles = fs.existsSync(p.tasks)
    ? fs.readdirSync(p.tasks).filter((name) => name.endsWith('.json'))
    : [];
  const tasks = taskFiles.map((name) => readJson(path.join(p.tasks, name), null)).filter(Boolean);
  const openHumanTasks = tasks.filter((task) => task.status === 'open' || task.status === 'claimed').length;

  const minFacts = Number(rootConfig.min_facts || 20);
  const minConnectors = Number(rootConfig.min_connectors || 5);
  const minExternal = Number(leafConfig.min_external_signals || 3);
  const minOpsModules = Number(opsConfig.min_ops_modules || 1);

  const rootDeficit = clamp(
    Math.max(
      facts.length < minFacts ? (minFacts - facts.length) / minFacts : 0,
      connectorFailures > 0 ? 0.85 : 0,
      connectorCount > 0 && connectorCount < minConnectors ? 0.4 : 0,
    ),
  );
  const leafDeficit = clamp(
    Math.max(
      externalSignals < minExternal ? (minExternal - externalSignals) / minExternal : 0,
      tasks.some((task) => task.status === 'done' && !task.result?.url) ? 0.6 : 0,
    ),
  );
  const opsDeficit = clamp(
    Math.max(
      openHumanTasks > 0 ? 0.75 : 0,
      opsModules < minOpsModules && opsCandidates.length < minOpsModules ? 0.8 : opsModules < minOpsModules ? 0.5 : 0.15,
      connectorFailures > 0 ? 0.9 : 0,
    ),
  );

  const deficits = {
    root: Number(rootDeficit.toFixed(3)),
    leaf: Number(leafDeficit.toFixed(3)),
    ops: Number(opsDeficit.toFixed(3)),
  };
  const leading = Object.entries(deficits).sort((a, b) => b[1] - a[1])[0]?.[0] || 'root';

  return {
    deficits,
    leadingArena: leading,
    signals: {
      facts: facts.length,
      externalSignals,
      connectorCount,
      connectorFailures,
      opsModules,
      openHumanTasks,
      modules: modules.length,
      shoots: allShoots.length,
    },
    guidance:
      `Current arena deficits: root=${deficits.root}, leaf=${deficits.leaf}, ops=${deficits.ops}. ` +
      `Leading deficit: ${leading}. Ops covers repeated, low-cognition operational work and should prefer deterministic code. ` +
      'Use implementation="human" only when the target platform is human-gated or automation-hostile; otherwise prefer code or agent. ' +
      'Apply the core principle: proposals must deliver end-to-end value to a real recipient or feedback loop, not toy pieces, report-shaped placeholders, or dangling artifacts.',
  };
}

#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  appendEvent,
  ensureState,
  hashId,
  jsonOutput,
  nowIso,
  parseArgs,
  readJson,
  writeJson,
} from '../../runtime/lib/store.mjs';

const { args } = parseArgs();
const stateDir = args['state-dir'] || 'organisms/target/state';
const manifestPath = path.resolve(args.manifest || 'organisms/target/connectors/manifest.json');
const outputPath = path.resolve(args.output || path.join(stateDir, 'inbox', 'latest.json'));
const only = args.only
  ? new Set(String(args.only).split(',').map((id) => id.trim()).filter(Boolean))
  : null;

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return {};
  const env = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[trimmed.slice(0, eq).trim()] = value;
  }
  return env;
}

const p = ensureState(stateDir);
const manifest = readJson(manifestPath, null);
if (!manifest || !Array.isArray(manifest.connectors)) {
  console.error(`connector manifest missing or invalid: ${manifestPath}`);
  process.exit(2);
}

const workspaceRoot = process.cwd();
const env = { ...loadDotEnv(path.resolve(args['env-file'] || '.env')), ...process.env };
const manifestDir = path.dirname(manifestPath);
const connectorResults = [];
const signals = [];

for (const entry of manifest.connectors) {
  if (entry.enabled === false) continue;
  if (only && !only.has(entry.id)) continue;
  const started = Date.now();
  const result = { id: entry.id, source: entry.source, ok: false, signalCount: 0 };
  try {
    const modulePath = path.resolve(manifestDir, entry.module);
    const mod = await import(pathToFileURL(modulePath).href);
    const connector = mod.default || mod;
    const collectFn = connector.collect || mod.collect;
    if (typeof collectFn !== 'function') {
      throw new Error(`connector ${entry.id} has no collect() export`);
    }
    const context = {
      id: entry.id,
      source: entry.source || connector.source || entry.id,
      tags: entry.tags || [],
      workspaceRoot,
      organismDir: manifestDir,
      stateDir: path.resolve(stateDir),
      env,
      now: nowIso,
    };
    const emitted = (await collectFn(context)) || [];
    if (!Array.isArray(emitted)) {
      throw new Error(`connector ${entry.id} collect() must return an array`);
    }
    for (const raw of emitted) {
      if (!raw || typeof raw.text !== 'string' || !raw.text.trim()) continue;
      const kind = ['fact', 'inference', 'observation'].includes(raw.kind) ? raw.kind : 'observation';
      const source = String(raw.source || context.source);
      const text = raw.text.trim();
      const signal = {
        id: raw.id || `conn-${hashId(context.id, kind, source, text)}`,
        kind,
        source,
        text,
        confidence: Number.isFinite(Number(raw.confidence)) ? Number(raw.confidence) : kind === 'fact' ? 1 : 0.5,
        tags: [...new Set([...(context.tags || []), ...(Array.isArray(raw.tags) ? raw.tags : [])])],
        observedAt: raw.observedAt || context.now(),
        connector: context.id,
      };
      signals.push(signal);
      result.signalCount++;
    }
    result.ok = true;
  } catch (error) {
    result.ok = false;
    result.error = String(error?.message || error);
  }
  result.durationMs = Date.now() - started;
  connectorResults.push(result);
}

const collected = {
  id: `collected-${new Date().toISOString().replace(/[:.]/g, '-')}`,
  collectedAt: nowIso(),
  manifest: path.relative(workspaceRoot, manifestPath),
  connectors: connectorResults,
  signals,
};
writeJson(outputPath, collected);
appendEvent(stateDir, 'connector_collection', {
  collectionId: collected.id,
  manifest: collected.manifest,
  connectors: connectorResults.map((c) => ({ id: c.id, ok: c.ok, signalCount: c.signalCount, error: c.error })),
  signals: signals.length,
});
console.log(
  jsonOutput({
    ok: true,
    output: outputPath,
    collectedAt: collected.collectedAt,
    connectors: connectorResults,
    signals: signals.length,
  }),
);

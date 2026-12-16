#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  appendEvent,
  appendJsonl,
  ensureState,
  jsonOutput,
  nowIso,
  parseArgs,
  readJson,
  readJsonl,
  statePaths,
  writeJson,
} from './lib/store.mjs';
import { lockGenotype, verifyGenotype } from './lib/genotype.mjs';

const { args, positional } = parseArgs();
const command = positional[0];
const stateDir = args['state-dir'] || 'organisms/target/state';

function budgetPath(stateDir) {
  return statePaths(stateDir).budget;
}

function loadBudget(stateDir, defaultLimit = 5000) {
  const p = statePaths(stateDir);
  const budget = readJson(p.budget, null);
  if (budget) return budget;
  const created = {
    unit: String(args.unit || 'ai-credit'),
    limit: Number(args.limit || defaultLimit),
    used: 0,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  writeJson(p.budget, created);
  return created;
}

function lease() {
  const p = ensureState(stateDir);
  const units = Number(args.units || 40);
  const reason = String(args.reason || 'growth-cycle');
  if (!Number.isFinite(units) || units <= 0) {
    console.error('lease units must be a positive number');
    process.exit(2);
  }
  const budget = loadBudget(stateDir, Number(args.limit || 5000));
  if (budget.used + units > budget.limit) {
    appendEvent(stateDir, 'budget_denied', {
      units,
      reason,
      used: budget.used,
      limit: budget.limit,
    });
    console.error(
      jsonOutput({
        ok: false,
        reason: 'insufficient_budget',
        requested: units,
        used: budget.used,
        limit: budget.limit,
      }),
    );
    process.exit(3);
  }
  const leaseRecord = {
    type: 'lease',
    id: `lease-${crypto.randomUUID().slice(0, 8)}`,
    ts: nowIso(),
    units,
    unit: String(budget.unit || args.unit || 'ai-credit'),
    reason,
  };
  budget.used += units;
  budget.updatedAt = nowIso();
  writeJson(p.budget, budget);
  appendJsonl(p.leases, leaseRecord);
  appendEvent(stateDir, 'budget_leased', {
    leaseId: leaseRecord.id,
    units,
    reason,
    used: budget.used,
    remaining: budget.limit - budget.used,
  });
  console.log(
    jsonOutput({
      ok: true,
      leaseId: leaseRecord.id,
      units,
      used: budget.used,
      remaining: budget.limit - budget.used,
    }),
  );
}

function settle() {
  const p = ensureState(stateDir);
  const leaseId = String(args.lease || '');
  if (!leaseId) {
    console.error('settle requires --lease <leaseId>');
    process.exit(2);
  }
  const leases = readJsonl(p.leases);
  const record = leases.find((entry) => entry.id === leaseId && (!entry.type || entry.type === 'lease'));
  if (!record) {
    console.error(`lease not found: ${leaseId}`);
    process.exit(2);
  }
  if (leases.some((entry) => entry.type === 'settlement' && entry.leaseId === leaseId)) {
    console.error(`lease already settled: ${leaseId}`);
    process.exit(2);
  }
  const requestedActual = Number(args.actual ?? 0);
  if (!Number.isFinite(requestedActual) || requestedActual < 0) {
    console.error('actual credits must be a non-negative number');
    process.exit(2);
  }
  const budget = loadBudget(stateDir, Number(args.limit || 5000));
  const reserved = Number(record.units || 0);
  const usedWithoutReserve = Math.max(0, Number(budget.used || 0) - reserved);
  const available = Math.max(0, Number(budget.limit || 0) - usedWithoutReserve);
  const actual = Math.min(requestedActual, available);
  budget.used = usedWithoutReserve + actual;
  budget.updatedAt = nowIso();
  writeJson(p.budget, budget);
  const settlement = {
    type: 'settlement',
    leaseId,
    ts: nowIso(),
    reserved,
    requestedActual,
    actual,
    capped: actual < requestedActual,
    reason: String(args.reason || record.reason || 'settled'),
    ...(args.model ? { model: String(args.model) } : {}),
    ...(args.tokens ? { tokens: Number(args.tokens) } : {}),
  };
  appendJsonl(p.leases, settlement);
  appendEvent(stateDir, 'budget_settled', {
    leaseId,
    reserved,
    actual,
    requestedActual,
    capped: settlement.capped,
    used: budget.used,
    remaining: budget.limit - budget.used,
    ...(settlement.model ? { model: settlement.model } : {}),
    ...(settlement.tokens ? { tokens: settlement.tokens } : {}),
  });
  console.log(
    jsonOutput({
      ok: true,
      leaseId,
      reserved,
      actual,
      capped: settlement.capped,
      used: budget.used,
      remaining: budget.limit - budget.used,
    }),
  );
}

function status() {
  const budget = loadBudget(stateDir);
  console.log(
    jsonOutput({
      unit: budget.unit || args.unit || 'ai-credit',
      limit: budget.limit,
      used: budget.used,
      remaining: budget.limit - budget.used,
      updatedAt: budget.updatedAt,
    }),
  );
}

function copySnapshotContents(source, target) {
  fs.mkdirSync(target, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    if (entry.name === 'snapshots') continue;
    const from = path.join(source, entry.name);
    const to = path.join(target, entry.name);
    if (entry.isDirectory()) {
      fs.cpSync(from, to, { recursive: true });
    } else {
      fs.copyFileSync(from, to);
    }
  }
}

function snapshot() {
  const p = ensureState(stateDir);
  const id = `snap-${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomUUID().slice(0, 4)}`;
  const target = path.join(p.snapshots, id);
  copySnapshotContents(p.root, target);
  writeJson(path.join(target, 'manifest.json'), {
    id,
    createdAt: nowIso(),
    label: String(args.label || 'snapshot'),
  });
  appendEvent(stateDir, 'snapshot_created', {
    snapshotId: id,
    label: String(args.label || 'snapshot'),
  });
  console.log(jsonOutput({ ok: true, snapshotId: id }));
}

function rollback() {
  const p = ensureState(stateDir);
  const id = String(args.snapshot || '');
  if (!id) {
    console.error('rollback requires --snapshot <id>');
    process.exit(2);
  }
  const source = path.join(p.snapshots, id);
  if (!fs.existsSync(source)) {
    console.error(`snapshot not found: ${id}`);
    process.exit(2);
  }
  copySnapshotContents(source, p.root);
  appendEvent(stateDir, 'snapshot_rolled_back', { snapshotId: id });
  console.log(jsonOutput({ ok: true, snapshotId: id }));
}

function lockGenotypeCommand() {
  const p = ensureState(stateDir);
  const seedDir = String(args['seed-dir'] || 'seeds/flora');
  const lock = lockGenotype(p.root, seedDir);
  console.log(jsonOutput({ ok: true, seedDir: lock.seedDir, hash: lock.hash, files: lock.files.length }));
}

function verifyGenotypeCommand() {
  const p = ensureState(stateDir);
  const seedDir = String(args['seed-dir'] || 'seeds/flora');
  try {
    const result = verifyGenotype(p.root, seedDir);
    console.log(jsonOutput({ ok: true, created: result.created, hash: result.lock.hash }));
  } catch (error) {
    console.error(jsonOutput({ ok: false, reason: 'genotype_changed', changed: error.changed || [], message: String(error.message || error) }));
    process.exit(4);
  }
}

if (command === 'lease') {
  lease();
} else if (command === 'settle') {
  settle();
} else if (command === 'status' || command === 'budget') {
  status();
} else if (command === 'snapshot') {
  snapshot();
} else if (command === 'rollback') {
  rollback();
} else if (command === 'lock-genotype') {
  lockGenotypeCommand();
} else if (command === 'verify-genotype') {
  verifyGenotypeCommand();
} else {
  console.error('usage: kernel.mjs <lease|settle|status|snapshot|rollback|lock-genotype|verify-genotype> [--state-dir <dir>]');
  process.exit(2);
}

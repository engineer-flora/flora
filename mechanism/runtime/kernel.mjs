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
  statePaths,
  writeJson,
} from './lib/store.mjs';

const { args, positional } = parseArgs();
const command = positional[0];
const stateDir = args['state-dir'] || 'organisms/target/state';

function budgetPath(stateDir) {
  return statePaths(stateDir).budget;
}

function loadBudget(stateDir, defaultLimit = 500) {
  const p = statePaths(stateDir);
  const budget = readJson(p.budget, null);
  if (budget) return budget;
  const created = {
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
  const budget = loadBudget(stateDir);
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
    id: `lease-${crypto.randomUUID().slice(0, 8)}`,
    ts: nowIso(),
    units,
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

function status() {
  const budget = loadBudget(stateDir);
  console.log(
    jsonOutput({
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

if (command === 'lease') {
  lease();
} else if (command === 'status' || command === 'budget') {
  status();
} else if (command === 'snapshot') {
  snapshot();
} else if (command === 'rollback') {
  rollback();
} else {
  console.error('usage: kernel.mjs <lease|status|snapshot|rollback> [--state-dir <dir>]');
  process.exit(2);
}

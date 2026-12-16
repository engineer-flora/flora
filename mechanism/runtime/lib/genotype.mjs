import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { appendEvent, nowIso, readJson, writeJson } from './store.mjs';

function listFiles(root) {
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) files.push(full);
    }
  };
  walk(root);
  return files.sort((a, b) => a.localeCompare(b));
}

export function hashTree(dir) {
  const root = path.resolve(dir);
  if (!fs.existsSync(root)) {
    throw new Error(`cannot hash missing directory: ${dir}`);
  }
  const files = listFiles(root).map((file) => {
    const rel = path.relative(root, file).split(path.sep).join('/');
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    return { path: rel, sha256 };
  });
  const hash = crypto
    .createHash('sha256')
    .update(files.map((file) => `${file.path}:${file.sha256}`).join('\n'))
    .digest('hex');
  return { hash, files };
}

function lockPath(stateDir) {
  return path.join(path.resolve(stateDir), 'kernel', 'genotype-lock.json');
}

export function lockGenotype(stateDir, seedDir) {
  const snapshot = hashTree(seedDir);
  const lock = {
    version: 1,
    seedDir: path.relative(process.cwd(), path.resolve(seedDir)) || '.',
    hash: snapshot.hash,
    files: snapshot.files,
    lockedAt: nowIso(),
  };
  writeJson(lockPath(stateDir), lock);
  appendEvent(stateDir, 'genotype_locked', {
    seedDir: lock.seedDir,
    hash: lock.hash,
    files: lock.files.length,
  });
  return lock;
}

export function verifyGenotype(stateDir, seedDir) {
  const lock = readJson(lockPath(stateDir), null);
  if (!lock) {
    return { ok: true, created: true, lock: lockGenotype(stateDir, seedDir) };
  }
  const current = hashTree(seedDir);
  if (current.hash !== lock.hash) {
    const locked = new Map((lock.files || []).map((file) => [file.path, file.sha256]));
    const now = new Map(current.files.map((file) => [file.path, file.sha256]));
    const changed = [...new Set([...locked.keys(), ...now.keys()])]
      .filter((file) => locked.get(file) !== now.get(file))
      .sort();
    const error = new Error(
      `genotype changed since it was locked (${changed.join(', ') || 'hash mismatch'}); ` +
        'evaluator and seed are gardener-owned. Re-lock explicitly with kernel.mjs lock-genotype.',
    );
    error.code = 'GENOTYPE_CHANGED';
    error.changed = changed;
    throw error;
  }
  return { ok: true, created: false, lock };
}

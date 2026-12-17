import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function nowIso() {
  return new Date().toISOString();
}

export function parseArgs(argv = process.argv.slice(2)) {
  const args = {};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) {
      positional.push(token);
      continue;
    }
    const eq = token.indexOf('=');
    if (eq > -1) {
      args[token.slice(2, eq)] = token.slice(eq + 1);
      continue;
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      args[key] = next;
      i++;
    } else {
      args[key] = true;
    }
  }
  return { args, positional };
}

export function statePaths(stateDir) {
  const root = path.resolve(stateDir);
  const p = {
    root,
    events: path.join(root, 'events.jsonl'),
    facts: path.join(root, 'memory', 'facts.jsonl'),
    inferences: path.join(root, 'memory', 'inferences.jsonl'),
    lessons: path.join(root, 'memory', 'lessons.jsonl'),
    budget: path.join(root, 'kernel', 'budget.json'),
    leases: path.join(root, 'kernel', 'leases.jsonl'),
    shoots: path.join(root, 'shoots'),
    modules: path.join(root, 'modules'),
    decisions: path.join(root, 'decisions'),
    proposals: path.join(root, 'proposals'),
    candidates: path.join(root, 'candidates'),
    tasks: path.join(root, 'tasks'),
    eval: path.join(root, 'eval'),
    outputs: path.join(root, 'outputs'),
    public: path.join(root, 'public'),
    snapshots: path.join(root, 'snapshots'),
  };
  return p;
}

export function ensureState(stateDir) {
  const p = statePaths(stateDir);
  for (const dir of [
    p.root,
    path.dirname(p.facts),
    path.dirname(p.budget),
    p.shoots,
    p.modules,
    p.decisions,
    p.proposals,
    p.candidates,
    p.tasks,
    p.eval,
    p.outputs,
    p.public,
    p.snapshots,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return p;
}

export function readJson(file, fallback = null) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

export function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

export function appendJsonl(file, record) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(record) + '\n');
}

export function appendEvent(stateDir, type, data = {}) {
  const p = ensureState(stateDir);
  const event = {
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    ts: nowIso(),
    type,
    ...data,
  };
  appendJsonl(p.events, event);
  return event;
}

export function jsonOutput(data) {
  return JSON.stringify(data);
}

export function hashId(...parts) {
  return crypto.createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 16);
}

export function listShootFiles(stateDir) {
  const p = ensureState(stateDir);
  return fs
    .readdirSync(p.shoots)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => path.join(p.shoots, name));
}

export function latestShoot(stateDir, predicate = () => true) {
  const shoots = listShootFiles(stateDir)
    .map((file) => ({ file, shoot: readJson(file) }))
    .filter((item) => item.shoot && predicate(item.shoot));
  shoots.sort((a, b) => String(b.shoot.updatedAt || b.shoot.createdAt || '').localeCompare(String(a.shoot.updatedAt || a.shoot.createdAt || '')));
  return shoots[0] || null;
}

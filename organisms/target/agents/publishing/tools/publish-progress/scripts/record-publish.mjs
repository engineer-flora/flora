#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const args = parseArgs(process.argv.slice(2));
const stateDir = path.resolve(args['state-dir'] || 'organisms/target/state');
const siteDir = path.resolve(args['site-dir'] || 'organisms/target/agents/publishing/website');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const key = argv[i].slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      out[key] = next;
      i++;
    } else {
      out[key] = true;
    }
  }
  return out;
}

function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}
function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      out.push(JSON.parse(trimmed));
    } catch {}
  }
  return out;
}
function readDirJson(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.json')) continue;
    const value = readJson(path.join(dir, name), null);
    if (value) out.push({ file: name, ...value });
  }
  return out;
}

const progress = readJson(path.join(stateDir, 'public', 'progress.json'), {});
const context = readJson(path.join(stateDir, 'outputs', 'publish', 'context.json'), {});
const facts = readJsonl(path.join(stateDir, 'memory', 'facts.jsonl'));
const lessons = readJsonl(path.join(stateDir, 'memory', 'lessons.jsonl'));
const modules = readDirJson(path.join(stateDir, 'modules'));
const proposals = readDirJson(path.join(stateDir, 'proposals'));
const shootIds = fs.existsSync(path.join(stateDir, 'shoots'))
  ? fs
      .readdirSync(path.join(stateDir, 'shoots'))
      .filter((name) => name.endsWith('.json'))
      .map((name) => name.replace(/\.json$/, ''))
  : [];
const updates = readJson(path.join(siteDir, 'src', 'data', 'updates.json'), []);
const latestUpdate =
  (Array.isArray(updates) && updates.find((entry) => entry && entry.iso === context.iso)) ||
  (Array.isArray(updates) && updates[0]) ||
  null;

const proposalStatuses = {};
for (const proposal of proposals) {
  if (proposal.id) proposalStatuses[proposal.id] = proposal.status || 'unknown';
}

const ledger = {
  version: 1,
  recordedAt: new Date().toISOString(),
  iso: context.iso || null,
  date: context.date || null,
  progressGeneratedAt: progress.generatedAt || context.progressGeneratedAt || null,
  factIds: facts.map((fact) => fact.id).filter(Boolean),
  moduleIds: modules.map((mod) => mod.id).filter(Boolean),
  proposalStatuses,
  shootIds,
  lessonIds: lessons.map((lesson) => lesson.id).filter(Boolean),
  update: latestUpdate
    ? { iso: latestUpdate.iso || null, title: latestUpdate.title || null, summary: latestUpdate.summary || null }
    : null,
};
const file = path.join(stateDir, 'outputs', 'publish', 'publish-state.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, `${JSON.stringify(ledger, null, 2)}\n`);
console.log(
  JSON.stringify({
    ok: true,
    file,
    iso: ledger.iso,
    facts: ledger.factIds.length,
    updateTitle: ledger.update?.title || null,
  }),
);

#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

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

const args = parseArgs(process.argv.slice(2));
const outputFile = path.resolve(root, args.output || 'mjs-inventory.md');
const notesFile = path.join(root, 'scripts', 'mjs-inventory-notes.json');
let notes = {};
try {
  notes = JSON.parse(fs.readFileSync(notesFile, 'utf8'));
} catch (error) {
  console.error(`warning: could not read ${notesFile}: ${error.message}`);
}

const ignoredDirs = new Set([
  '.git',
  'node_modules',
  'dist',
  '.astro',
  '.wrangler',
  '.flora',
  '.gh-config',
  'tests',
  'test',
  '__tests__',
]);
const ignoredPrefixes = ['organisms/target/state/'];
const testFilePattern = /\.(?:test|spec)\.mjs$/;

function toRel(absPath) {
  return path.relative(root, absPath).split(path.sep).join('/');
}

function walk(dirAbs, out) {
  for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const abs = path.join(dirAbs, entry.name);
    const rel = toRel(abs);
    if (entry.isDirectory()) {
      if (ignoredDirs.has(entry.name)) continue;
      if (ignoredPrefixes.some((prefix) => `${rel}/`.startsWith(prefix))) continue;
      walk(abs, out);
      continue;
    }
    if (!entry.isFile() || !entry.name.endsWith('.mjs')) continue;
    if (testFilePattern.test(entry.name)) continue;
    if (ignoredPrefixes.some((prefix) => rel.startsWith(prefix))) continue;
    out.push(rel);
  }
}

function countLines(file) {
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  if (!text) return 0;
  return text.endsWith('\n') ? text.split('\n').length - 1 : text.split('\n').length;
}

const files = [];
walk(root, files);
files.sort((a, b) => a.localeCompare(b));

const verdictOrder = ['Keep', 'Partial', 'Replace', 'Remove', 'Unreviewed'];
const verdictLabels = {
  Keep: 'stay `.mjs` (computation/I/O/API/library/config); Ash orchestrates or loads it',
  Partial: 'core stays `.mjs`, but wrapper/glue could be simplified or split into Ash',
  Replace: 'thin orchestration that could become an Ash flow',
  Remove: 'obsolete or superseded',
  Unreviewed: 'no analysis note yet',
};
const kindOrder = ['leaf action', 'library', 'plugin', 'candidate script', 'config', 'CLI tool', 'Unknown'];
const kindLabels = {
  'leaf action': 'single-purpose operation invoked by an Ash flow/runner as a leaf node',
  library: 'shared module imported by other `.mjs` files',
  plugin: 'dynamically loaded connector, evaluator, or steering unit',
  'candidate script': 'organism candidate artifact executed by the mechanism runner',
  config: 'framework/build configuration file',
  'CLI tool': 'standalone or multi-command CLI not wired as an Ash leaf node',
  Unknown: 'no kind recorded',
};
const verdictCounts = new Map();
const kindCounts = new Map();
const areas = new Map();
let totalLines = 0;
let missingNotes = 0;
for (const file of files) {
  const area = file.split('/')[0] || '.';
  const lines = countLines(file);
  const bytes = fs.statSync(path.join(root, file)).size;
  totalLines += lines;
  const note = notes[file];
  if (!note) missingNotes++;
  const ash = note?.ash || 'Unreviewed';
  const kind = note?.kind || 'Unknown';
  verdictCounts.set(ash, (verdictCounts.get(ash) || 0) + 1);
  kindCounts.set(kind, (kindCounts.get(kind) || 0) + 1);
  if (!areas.has(area)) areas.set(area, []);
  areas.get(area).push({
    file,
    lines,
    bytes,
    kind,
    summary: note?.summary || '(no analysis note yet)',
    ash,
    rationale: note?.rationale || 'Add an entry to `scripts/mjs-inventory-notes.json`.',
  });
}

function cell(text) {
  return String(text || '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

const lines = [];
lines.push('# MJS Inventory');
lines.push('');
lines.push(`Generated: ${new Date().toISOString()}`);
lines.push('');
lines.push('Regenerate with: `node scripts/inventory-mjs.mjs` (analysis notes live in `scripts/mjs-inventory-notes.json`).');
lines.push('');
lines.push('Scope: project `.mjs` files excluding testing logic (`tests/`, `test/`, `__tests__/`, `*.test.mjs`, `*.spec.mjs`) and ignored/generated directories (`node_modules/`, `dist/`, `.astro/`, `.wrangler/`, `.flora/`, `.gh-config/`, `organisms/target/state/`, `.git/`).');
lines.push('');
lines.push(`Total files: ${files.length}`);
lines.push('');
lines.push(`Total lines: ${totalLines}`);
lines.push('');
lines.push('## Ash replacement summary');
lines.push('');
lines.push('Ash is the orchestration layer; `.mjs` remains the home for computation, parsing, filesystem/API I/O, CLI operations, configs, plugins, and shared libraries.');
lines.push('');
lines.push('| Verdict | Files | Meaning |');
lines.push('| --- | ---: | --- |');
for (const verdict of verdictOrder) {
  const count = verdictCounts.get(verdict) || 0;
  if (verdict === 'Unreviewed' && count === 0) continue;
  lines.push(`| ${verdict} | ${count} | ${verdictLabels[verdict]} |`);
}
lines.push('');
if (missingNotes) {
  lines.push(`> Note: ${missingNotes} file(s) have no analysis note yet.`);
  lines.push('');
}
const nonKeep = [...areas.values()].flat().filter((entry) => entry.ash !== 'Keep');
if ((verdictCounts.get('Replace') || 0) === 0) {
  lines.push('No file is a clean Replace candidate today: the orchestration is already in Ash, and the remaining leaf scripts still need `.mjs` for state/file/API work. The practical cleanup is consolidating the Partial wrappers and removing the obsolete script.');
  lines.push('');
}
lines.push('### File kinds');
lines.push('');
lines.push('| Kind | Files | Meaning |');
lines.push('| --- | ---: | --- |');
for (const kind of kindOrder) {
  const count = kindCounts.get(kind) || 0;
  if (kind === 'Unknown' && count === 0) continue;
  lines.push(`| ${kind} | ${count} | ${kindLabels[kind]} |`);
}
lines.push('');
if (nonKeep.length) {
  lines.push('### Non-Keep files');
  lines.push('');
  for (const entry of nonKeep.sort((a, b) => a.file.localeCompare(b.file))) {
    lines.push(`- \`${entry.file}\` — **${entry.ash}** — ${entry.rationale}`);
  }
  lines.push('');
}
lines.push('## Files by area');
lines.push('');
for (const [area, entries] of [...areas.entries()].sort(([a], [b]) => a.localeCompare(b))) {
  const areaCounts = verdictOrder
    .map((verdict) => [verdict, entries.filter((entry) => entry.ash === verdict).length])
    .filter(([, count]) => count > 0)
    .map(([verdict, count]) => `${verdict} ${count}`)
    .join(', ');
  lines.push(`### ${area}/ (${entries.length} — ${areaCounts})`);
  lines.push('');
  lines.push('| File | Kind | Lines | What it does | Ash replacement |');
  lines.push('| --- | --- | ---: | --- | --- |');
  for (const entry of entries) {
    lines.push(
      `| \`${entry.file}\` | ${entry.kind} | ${entry.lines} | ${cell(entry.summary)} | **${entry.ash}** — ${cell(entry.rationale)} |`,
    );
  }
  lines.push('');
}

fs.mkdirSync(path.dirname(outputFile), { recursive: true });
fs.writeFileSync(outputFile, lines.join('\n'));
console.log(
  JSON.stringify({
    ok: true,
    output: outputFile,
    files: files.length,
    lines: totalLines,
    missingNotes,
    verdicts: Object.fromEntries(verdictOrder.map((verdict) => [verdict, verdictCounts.get(verdict) || 0])),
    kinds: Object.fromEntries(kindOrder.map((kind) => [kind, kindCounts.get(kind) || 0])),
  }),
);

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

function fail(message) {
  console.error(message);
  process.exit(1);
}

function cleanText(value, field, maxLength) {
  if (typeof value !== 'string') fail(`update.${field} must be a string`);
  const trimmed = value.trim();
  if (!trimmed) fail(`update.${field} must not be empty`);
  if (trimmed.length > maxLength) fail(`update.${field} exceeds ${maxLength} characters`);
  return trimmed;
}

function cleanList(value, field, { min, max, maxItem }) {
  if (!Array.isArray(value)) fail(`update.${field} must be an array of strings`);
  const items = value.map((item, index) => cleanText(item, `${field}[${index}]`, maxItem));
  if (items.length < min) fail(`update.${field} needs at least ${min} item(s)`);
  return items.slice(0, max);
}

if (typeof args.update !== 'string') fail('--update JSON is required');
let draft;
try {
  draft = JSON.parse(args.update);
} catch (error) {
  fail(`--update is not valid JSON: ${error.message}`);
}
if (!draft || typeof draft !== 'object' || Array.isArray(draft)) fail('update draft must be a JSON object');

const title = cleanText(draft.title, 'title', 120);
const summary = cleanText(draft.summary, 'summary', 600);
const body = cleanList(draft.body, 'body', { min: 2, max: 5, maxItem: 1500 });
const facts = cleanList(draft.facts, 'facts', { min: 2, max: 6, maxItem: 120 });

const metaFile = path.join(stateDir, 'outputs', 'publish', 'context.json');
let meta = {};
try {
  meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
} catch {}
const now = new Date();
const iso = meta.iso || now.toISOString().slice(0, 10);
const date =
  meta.date ||
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(now);

const updatesFile = path.join(siteDir, 'src', 'data', 'updates.json');
let updates = [];
try {
  const parsed = JSON.parse(fs.readFileSync(updatesFile, 'utf8'));
  if (Array.isArray(parsed)) updates = parsed;
} catch {}
const prior = updates.find((entry) => entry && entry.iso === iso);
const entry = {
  date,
  iso,
  title,
  summary,
  body,
  facts,
  links: [
    { href: '/progress', label: 'Live progress' },
    { href: 'https://api.flora.sarl/api/progress', label: 'Raw progress JSON' },
    { href: 'https://api.flora.sarl/api/progress/digest', label: 'Public digest' },
  ],
};
const remaining = updates.filter((item) => item && item.iso !== iso);
const next = [entry, ...remaining].slice(0, 12);
fs.mkdirSync(path.dirname(updatesFile), { recursive: true });
fs.writeFileSync(updatesFile, `${JSON.stringify(next, null, 2)}\n`);

console.log(
  JSON.stringify({
    ok: true,
    file: updatesFile,
    iso,
    title,
    updatedExisting: Boolean(prior),
    total: next.length,
  }),
);

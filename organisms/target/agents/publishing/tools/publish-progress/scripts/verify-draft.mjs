#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const args = parseArgs(process.argv.slice(2));
const kind = args.kind;
const stateDir = path.resolve(args['state-dir'] || 'organisms/target/state');
const contextFile = path.join(stateDir, 'outputs', 'publish', 'context.json');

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

function emit(violations) {
  process.stdout.write(JSON.stringify({ ok: violations.length === 0, violations }));
  process.exit(0);
}

const violations = [];
if (kind !== 'update' && kind !== 'digest') {
  violations.push('verifier kind must be "update" or "digest"');
  emit(violations);
}
if (!fs.existsSync(contextFile)) {
  violations.push(`context file not found: ${contextFile}`);
  emit(violations);
}
let context;
try {
  context = JSON.parse(fs.readFileSync(contextFile, 'utf8'));
} catch (error) {
  violations.push(`context file is not valid JSON: ${error.message}`);
  emit(violations);
}
if (typeof args.draft !== 'string') {
  violations.push('--draft is required');
  emit(violations);
}

const corpus = [
  context.context?.update || '',
  context.context?.digest || '',
  JSON.stringify(context.metrics || {}),
  JSON.stringify(context.previousUpdate || {}),
  JSON.stringify(context.facts || {}),
].join('\n');

const bannedPatterns = [
  [/\bthrilled\b/i, 'avoid hype word "thrilled"'],
  [/\bexcited\b/i, 'avoid hype word "excited"'],
  [/\bgame[- ]changing\b/i, 'avoid hype phrase "game-changing"'],
  [/\brevolutionary\b/i, 'avoid hype word "revolutionary"'],
  [/\bworld[- ]class\b/i, 'avoid hype phrase "world-class"'],
  [/\bcutting[- ]edge\b/i, 'avoid hype phrase "cutting-edge"'],
  [/\bseamless(?:ly)?\b/i, 'avoid hype word "seamless"'],
  [/\bin today'?s\b/i, 'avoid "in today\'s" opener'],
  [/\bimagine a world\b/i, 'avoid "imagine a world" filler'],
  [/\bhave you ever wondered\b/i, 'avoid "have you ever wondered" filler'],
  [/\bthe future of\b/i, 'avoid "the future of" grand claim'],
  [/\bunlock the\b/i, 'avoid "unlock the" marketing phrasing'],
  [/\bin conclusion\b/i, 'avoid filler transition "in conclusion"'],
  [/\bfurthermore,/i, 'avoid filler transition "furthermore"'],
  [/\bmoreover,/i, 'avoid filler transition "moreover"'],
  [/\bdelving\b|\bdelves? into\b/i, 'avoid "delve" phrasing'],
];

function normalizeNumberToken(token) {
  return token.replace(/,/g, '');
}
function extractNumbers(text) {
  return [...String(text).matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((match) => normalizeNumberToken(match[0]));
}
function extractUrls(text) {
  return [...String(text).matchAll(/https?:\/\/[^\s)\]"'<>]+/g)].map((match) =>
    match[0].replace(/[.,;:]+$/, ''),
  );
}
function checkCommon(text) {
  for (const [pattern, message] of bannedPatterns) {
    if (pattern.test(text)) violations.push(`style: ${message}`);
  }
  const corpusNumbers = new Set(extractNumbers(corpus));
  const badNumbers = [...new Set(extractNumbers(text))].filter((token) => !corpusNumbers.has(token));
  if (badNumbers.length) {
    violations.push(`grounding: number(s) not found in context: ${badNumbers.join(', ')}`);
  }
  const contextUrls = new Set(extractUrls(corpus));
  const badUrls = [...new Set(extractUrls(text))].filter((url) => !contextUrls.has(url));
  if (badUrls.length) {
    violations.push(`grounding: URL(s) not found in context: ${badUrls.join(', ')}`);
  }
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

if (kind === 'update') {
  let draft;
  try {
    draft = JSON.parse(args.draft);
  } catch (error) {
    violations.push(`update: draft is not valid JSON: ${error.message}`);
    emit(violations);
  }
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) {
    violations.push('update: draft must be a JSON object');
    emit(violations);
  }
  const allowedIds = new Set(
    [...(context.facts?.canonical || []), ...(context.facts?.posts || [])].map((fact) => fact.id).filter(Boolean),
  );

  if (!isNonEmptyString(draft.title)) {
    violations.push('update.title must be a non-empty string');
  } else {
    if (draft.title.trim().length > 80) violations.push('update.title must be 80 characters or fewer');
    if (/[\r\n]/.test(draft.title)) violations.push('update.title must be a single line');
  }
  if (!isNonEmptyString(draft.summary)) {
    violations.push('update.summary must be a non-empty string');
  } else {
    if (draft.summary.trim().length > 500) violations.push('update.summary must be 500 characters or fewer');
  }
  if (!Array.isArray(draft.body) || draft.body.length < 2 || draft.body.length > 4) {
    violations.push('update.body must contain 2 to 4 paragraphs');
  } else {
    draft.body.forEach((paragraph, index) => {
      if (!isNonEmptyString(paragraph)) violations.push(`update.body[${index}] must be a non-empty string`);
      else if (paragraph.trim().length > 1200) violations.push(`update.body[${index}] must be 1200 characters or fewer`);
    });
  }
  if (!Array.isArray(draft.facts) || draft.facts.length < 3 || draft.facts.length > 5) {
    violations.push('update.facts must contain 3 to 5 metric strings');
  } else {
    draft.facts.forEach((fact, index) => {
      if (!isNonEmptyString(fact)) violations.push(`update.facts[${index}] must be a non-empty string`);
      else if (fact.trim().length > 120) violations.push(`update.facts[${index}] must be 120 characters or fewer`);
    });
  }
  if (!Array.isArray(draft.evidence) || draft.evidence.length < 1) {
    violations.push('update.evidence must contain at least one fact id from the context');
  } else {
    for (const id of draft.evidence) {
      if (typeof id !== 'string' || !allowedIds.has(id)) {
        violations.push(`update.evidence references unknown fact id: ${String(id)}`);
      }
    }
  }
  if (violations.length) emit(violations);

  const text = [
    draft.title,
    draft.summary,
    ...(draft.body || []),
    ...(draft.facts || []),
  ].join('\n');
  checkCommon(text);
  emit(violations);
}

if (kind === 'digest') {
  const text = args.draft.trim();
  if (text.length < 40) violations.push('digest: markdown is too short');
  if (text.length > 8000) violations.push('digest: markdown exceeds 8000 characters');
  if (!/^#\s+Digital Flora public digest\b/.test(text)) {
    violations.push('digest: must start with "# Digital Flora public digest"');
  }
  if (context.progressGeneratedAt && !text.includes(context.progressGeneratedAt)) {
    violations.push(`digest: must include the progress snapshot timestamp ${context.progressGeneratedAt}`);
  }
  if (text.includes('```')) violations.push('digest: must not contain code fences');
  const bullets = text.split(/\r?\n/).filter((line) => /^\s*[-*]\s+/.test(line)).length;
  if (bullets < 2 || bullets > 8) violations.push('digest: should have 2 to 8 bullet points');
  const citations = [...text.matchAll(/\(source:\s*[^)]+\)/g)].length;
  if (citations < 2) violations.push('digest: must cite provenance in (source: ...) for at least 2 bullets');
  if (violations.length) emit(violations);
  checkCommon(text);
  emit(violations);
}

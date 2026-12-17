#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const args = parseArgs(process.argv.slice(2));
const stateDir = path.resolve(args['state-dir'] || 'organisms/target/state');
const siteDir = path.resolve(args['site-dir'] || 'organisms/target/agents/publishing/website');
const now = args.now ? new Date(String(args.now)) : new Date();
if (Number.isNaN(now.getTime())) {
  console.error(`invalid --now value: ${args.now}`);
  process.exit(2);
}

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

const progressFile = path.join(stateDir, 'public', 'progress.json');
if (!fs.existsSync(progressFile)) {
  console.error(`progress file not found: ${progressFile}`);
  process.exit(2);
}
const progress = readJson(progressFile);
if (!progress) {
  console.error(`progress file is not valid JSON: ${progressFile}`);
  process.exit(2);
}

const facts = readJsonl(path.join(stateDir, 'memory', 'facts.jsonl'))
  .filter(Boolean)
  .sort((a, b) => String(a.ts || '').localeCompare(String(b.ts || '')));
const lessons = readJsonl(path.join(stateDir, 'memory', 'lessons.jsonl'))
  .filter(Boolean)
  .sort((a, b) => String(a.ts || '').localeCompare(String(b.ts || '')));
const modules = readDirJson(path.join(stateDir, 'modules')).sort((a, b) =>
  String(a.id || '').localeCompare(String(b.id || '')),
);
const shootFiles = fs.existsSync(path.join(stateDir, 'shoots'))
  ? fs
      .readdirSync(path.join(stateDir, 'shoots'))
      .filter((name) => name.endsWith('.json'))
      .map((name) => readJson(path.join(stateDir, 'shoots', name), null))
      .filter(Boolean)
  : [];
const proposals = readDirJson(path.join(stateDir, 'proposals')).sort((a, b) =>
  String(b.updatedAt || b.ts || '').localeCompare(String(a.updatedAt || a.ts || '')),
);
const updates = readJson(path.join(siteDir, 'src', 'data', 'updates.json'), []);
const previousUpdate = Array.isArray(updates) && updates.length ? updates[0] : null;
const ledgerFile = path.join(stateDir, 'outputs', 'publish', 'publish-state.json');
const ledger = readJson(ledgerFile, null);
const outputDir = path.join(stateDir, 'outputs', 'publish');
fs.mkdirSync(outputDir, { recursive: true });

const iso = now.toISOString().slice(0, 10);
const dateLabel = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
}).format(now);

function factKey(fact) {
  const tags = new Set(fact.tags || []);
  const postTag = [...tags].find((tag) => tag.startsWith('post:'));
  if (postTag) return `${fact.source || 'unknown'}|${postTag}`;
  if (tags.has('profile-metrics')) return `${fact.source || 'unknown'}|profile`;
  if (tags.has('engagement') && tags.has('summary')) return `${fact.source || 'unknown'}|engagement-summary`;
  if (tags.has('balance')) return `${fact.source || 'unknown'}|balance`;
  if (tags.has('charges')) return `${fact.source || 'unknown'}|charges`;
  if (tags.has('account-status')) return `${fact.source || 'unknown'}|account-status`;
  if (tags.has('public-feed') && tags.has('totals')) return `${fact.source || 'unknown'}|feed-totals`;
  if (tags.has('public-feed') && tags.has('recent')) return `${fact.source || 'unknown'}|feed-latest`;
  if (tags.has('rss-count')) return `${fact.source || 'unknown'}|rss-count`;
  if (tags.has('latest-story')) return `${fact.source || 'unknown'}|latest-story`;
  return `static|${fact.text || ''}`;
}

const latestByKey = new Map();
for (const fact of facts) {
  latestByKey.set(factKey(fact), fact);
}
const normalized = [...latestByKey.values()];
const postFacts = normalized.filter((fact) => (fact.tags || []).some((tag) => tag.startsWith('post:')));
const canonicalFacts = normalized
  .filter((fact) => !(fact.tags || []).some((tag) => tag.startsWith('post:')))
  .sort((a, b) => String(a.ts || '').localeCompare(String(b.ts || '')));

function parsePostFact(fact) {
  const text = String(fact.text || '');
  const header = text.match(/^Bluesky post (\S+) \(([^)]+)\)/);
  const url = (text.match(/https?:\/\/\S+/) || [null])[0];
  const metrics = {};
  for (const key of ['likes', 'reposts', 'replies', 'quotes']) {
    const match = text.match(new RegExp(`${key}=(\\d+)`));
    if (match) metrics[key] = Number(match[1]);
  }
  return {
    id: fact.id,
    ts: fact.ts || null,
    postId: header ? header[1] : null,
    postedAt: header ? header[2] : null,
    url,
    metrics,
    source: fact.source || null,
  };
}
const posts = postFacts
  .map(parsePostFact)
  .sort((a, b) => String(b.postedAt || b.ts || '').localeCompare(String(a.postedAt || a.ts || '')));

function categoryOf(fact) {
  const tags = new Set(fact.tags || []);
  const source = String(fact.source || '');
  if (tags.has('finance')) return 'Finance and donations';
  if (tags.has('social') || tags.has('bluesky') || source.startsWith('bluesky')) return 'Social (Bluesky)';
  if (tags.has('publishing') || tags.has('medium') || tags.has('youtube')) return 'Publishing (Medium, YouTube)';
  if (source.startsWith('host:')) return 'Host guidance';
  if (source === 'docs/concept.md' || tags.has('protocol')) return 'Protocol and concept';
  return 'Other';
}
const categoryOrder = [
  'Finance and donations',
  'Social (Bluesky)',
  'Publishing (Medium, YouTube)',
  'Protocol and concept',
  'Host guidance',
  'Other',
];

function renderNormalizedFacts(list) {
  const groups = new Map();
  for (const fact of list) {
    const category = categoryOf(fact);
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(fact);
  }
  const lines = [];
  for (const category of categoryOrder) {
    const items = groups.get(category);
    if (!items || !items.length) continue;
    lines.push(`### ${category}`);
    for (const fact of items) {
      lines.push(
        `- ${fact.text} (id: ${fact.id}; source: ${fact.source || 'unknown'}; observed: ${fact.ts || 'unknown'})`,
      );
    }
  }
  return lines;
}

function renderPosts(list) {
  if (!list.length) return ['- none'];
  return list.map((post) => {
    const m = post.metrics || {};
    return `- ${post.postedAt || 'unknown time'} ${post.url || post.postId || 'unknown post'} — likes=${m.likes ?? 0}, reposts=${m.reposts ?? 0}, replies=${m.replies ?? 0}, quotes=${m.quotes ?? 0} (id: ${post.id})`;
  });
}

function extractGaps() {
  const file = path.join(stateDir, 'outputs', 'nutrient-provenance-audit.md');
  if (!fs.existsSync(file)) return null;
  const raw = fs.readFileSync(file, 'utf8');
  const generatedAt = (raw.match(/^Generated:\s*(.+)$/m) || [])[1]?.trim() || null;
  const gaps = [];
  const gapSection = (raw.split(/^## Provenance gaps.*$/m)[1] || '').split(/^## /m)[0] || '';
  for (const line of gapSection.split(/\r?\n/)) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (cells.length < 4 || !/^G\d+$/.test(cells[0])) continue;
    if (/^none\b/i.test(cells[1])) continue;
    gaps.push({ id: cells[0], gap: cells[1], severity: cells[2], confidence: cells[3] });
  }
  const questions = [];
  const questionSection = (raw.split(/^## Unresolved questions.*$/m)[1] || '').split(/^## /m)[0] || '';
  for (const line of questionSection.split(/\r?\n/)) {
    const match = line.match(/^\s*\d+\.\s+(.*)$/);
    if (match) questions.push(match[1].trim());
  }
  return { file: path.relative(stateDir, file), generatedAt, gaps, questions };
}
const gaps = extractGaps();

const ledgerFactIds = new Set(ledger?.factIds || []);
const ledgerModuleIds = new Set(ledger?.moduleIds || []);
const ledgerProposalStatuses = ledger?.proposalStatuses || {};
const ledgerShootIds = new Set(ledger?.shootIds || []);
const ledgerLessonIds = new Set(ledger?.lessonIds || []);

const newCanonicalFacts = ledger ? canonicalFacts.filter((fact) => !ledgerFactIds.has(fact.id)) : [];
const newPosts = ledger ? posts.filter((post) => !ledgerFactIds.has(post.id)) : [];
const newModules = ledger ? modules.filter((mod) => !ledgerModuleIds.has(mod.id)) : [];
const changedProposals = ledger
  ? proposals.filter((proposal) => ledgerProposalStatuses[proposal.id] !== (proposal.status || 'unknown'))
  : [];
const newLessons = ledger ? lessons.filter((lesson) => !ledgerLessonIds.has(lesson.id)) : [];
const newShoots = ledger
  ? shootFiles.filter((shoot) => !ledgerShootIds.has(shoot.id || shoot.file?.replace(/\.json$/, '')))
  : [];

const metrics = {
  generatedAt: progress.generatedAt || null,
  cycles: progress.cycles ?? null,
  memory: {
    facts: progress.memory?.facts ?? facts.length,
    inferences: progress.memory?.inferences ?? null,
    lessons: progress.memory?.lessons ?? lessons.length,
  },
  shoots: {
    total: progress.shoots?.total ?? shootFiles.length,
    lignified: progress.shoots?.lignified ?? null,
    failed: progress.shoots?.failed ?? null,
    abscised: progress.shoots?.abscised ?? null,
  },
  modules: {
    active: progress.modules?.active ?? modules.length,
    ids: progress.modules?.ids || modules.map((mod) => mod.id),
  },
  proposals: progress.proposals?.total ?? proposals.length,
  budget: {
    used: progress.budget?.used ?? null,
    limit: progress.budget?.limit ?? null,
    remaining: progress.budget?.remaining ?? null,
  },
  decision: progress.latestDecision
    ? { action: progress.latestDecision.action || null, reason: progress.latestDecision.reason || null }
    : null,
};

function renderMetrics() {
  const lines = [];
  lines.push(`- Progress snapshot generated at: ${metrics.generatedAt || 'unknown'}`);
  lines.push(`- Growth cycles completed: ${metrics.cycles ?? 'unknown'}`);
  lines.push(
    `- Memory: ${metrics.memory.facts ?? 'unknown'} accepted facts, ${metrics.memory.inferences ?? 'unknown'} quarantined inferences, ${metrics.memory.lessons ?? 'unknown'} lessons`,
  );
  lines.push(
    `- Shoots: ${metrics.shoots.total ?? 0} total, ${metrics.shoots.lignified ?? 0} lignified, ${metrics.shoots.failed ?? 0} failed, ${metrics.shoots.abscised ?? 0} abscised`,
  );
  lines.push(`- Active modules (${metrics.modules.active ?? 0}): ${(metrics.modules.ids || []).join(', ') || 'none'}`);
  lines.push(`- Proposals recorded: ${metrics.proposals ?? 0}`);
  lines.push(
    `- Budget: ${metrics.budget.used ?? 0} of ${metrics.budget.limit ?? 0} AI credits used (${metrics.budget.remaining ?? 0} remaining)`,
  );
  return lines;
}

function renderGaps() {
  if (!gaps) return ['- No provenance audit output found.'];
  const lines = [];
  lines.push(
    `Source: ${gaps.file}${gaps.generatedAt ? ` (generated ${gaps.generatedAt})` : ''}`,
  );
  if (gaps.gaps.length) {
    lines.push('Provenance gaps:');
    for (const gap of gaps.gaps) {
      lines.push(`- ${gap.id} (${gap.severity}, confidence ${gap.confidence}): ${gap.gap}`);
    }
  } else {
    lines.push('Provenance gaps: none listed.');
  }
  if (gaps.questions.length) {
    lines.push('Unresolved questions:');
    for (const question of gaps.questions) lines.push(`- ${question}`);
  }
  return lines;
}

function renderDelta() {
  const lines = [];
  if (!ledger) {
    lines.push(
      '- No publication ledger yet. This is the first recorded publish: do not claim measured deltas against earlier cycles. Use the current snapshot and the previous website update for continuity.',
    );
    return lines;
  }
  lines.push(
    `- Last recorded publish: ${ledger.iso || 'unknown date'}${ledger.recordedAt ? ` at ${ledger.recordedAt}` : ''}`,
  );
  if (newCanonicalFacts.length) {
    lines.push('- New or updated canonical facts:');
    for (const fact of newCanonicalFacts) {
      lines.push(`  - ${fact.text} (id: ${fact.id}; source: ${fact.source || 'unknown'}; observed: ${fact.ts || 'unknown'})`);
    }
  } else {
    lines.push('- New or updated canonical facts: none recorded.');
  }
  if (newPosts.length) {
    lines.push(`- New or updated per-post metrics: ${newPosts.length} post(s) updated.`);
  }
  if (newModules.length) {
    lines.push(`- New modules: ${newModules.map((mod) => `${mod.id} (${mod.status || 'unknown'})`).join(', ')}`);
  } else {
    lines.push('- New modules: none.');
  }
  if (changedProposals.length) {
    lines.push('- Proposal changes:');
    for (const proposal of changedProposals.slice(0, 8)) {
      lines.push(`  - ${proposal.id}: ${proposal.status || 'unknown'}${proposal.error ? ` — ${String(proposal.error).slice(0, 200)}` : ''}`);
    }
  } else {
    lines.push('- Proposal changes: none.');
  }
  if (newLessons.length) {
    lines.push('- New lessons:');
    for (const lesson of newLessons.slice(-4)) {
      lines.push(`  - ${lesson.proposalId || 'unknown proposal'}: ${String(lesson.reason || '').slice(0, 500)}`);
    }
  } else {
    lines.push('- New lessons: none.');
  }
  lines.push(`- New shoots: ${newShoots.length ? newShoots.map((shoot) => shoot.id || shoot.file).join(', ') : 'none'}.`);
  return lines;
}

function renderPreviousUpdate(update) {
  if (!update) return ['- No previous website update found.'];
  const lines = [];
  lines.push(`Date: ${update.date || update.iso || 'unknown'} (${update.iso || 'unknown'})`);
  lines.push(`Title: ${update.title || ''}`);
  lines.push(`Summary: ${update.summary || ''}`);
  if (Array.isArray(update.body)) {
    lines.push('Paragraphs:');
    for (const paragraph of update.body) lines.push(`- ${paragraph}`);
  }
  if (Array.isArray(update.facts) && update.facts.length) {
    lines.push(`Fact chips: ${update.facts.join(' • ')}`);
  }
  return lines;
}

const openProposals = proposals
  .filter((proposal) => proposal.status !== 'implemented')
  .slice(0, 6);
const recentLessons = lessons.slice(-3);
const decision = progress.latestDecision || null;

const commonPublicFacts = renderNormalizedFacts(canonicalFacts);
const digestCanonicalFacts = canonicalFacts.filter((fact) => !String(fact.source || '').startsWith('host:'));

const updateLines = [];
updateLines.push('# Publication context: dated update');
updateLines.push('');
updateLines.push('## Publication');
updateLines.push(`- Publish date (UTC): ${dateLabel} (${iso})`);
updateLines.push(`- Progress snapshot generated: ${metrics.generatedAt || 'unknown'}`);
updateLines.push(
  `- Previous published update: ${previousUpdate ? `${previousUpdate.iso || 'unknown'} — ${previousUpdate.title || 'untitled'}` : 'none found'}`,
);
updateLines.push('');
updateLines.push('## What changed since the last publication');
updateLines.push(...renderDelta());
updateLines.push('');
updateLines.push('## Current snapshot (canonical numbers)');
updateLines.push(...renderMetrics());
updateLines.push('');
updateLines.push('## Current facts (normalized: latest value per entity, with ids and provenance)');
updateLines.push(...commonPublicFacts);
if (posts.length) {
  updateLines.push('');
  updateLines.push('## Bluesky post metrics (latest per post; stored snippets are truncated, do not quote them)');
  updateLines.push(...renderPosts(posts));
}
updateLines.push('');
updateLines.push('## Provenance gaps and unresolved questions');
updateLines.push(...renderGaps());
updateLines.push('');
updateLines.push('## Modules (current)');
if (modules.length) {
  for (const mod of modules) {
    const findings = (mod.evaluation?.findings || []).slice(0, 2).join('; ');
    updateLines.push(`- ${mod.id} (${mod.status || 'unknown'})${findings ? `: ${findings}` : ''}`);
  }
} else {
  updateLines.push('- none');
}
updateLines.push('');
updateLines.push('## Open or blocked proposals');
if (openProposals.length) {
  for (const proposal of openProposals) {
    updateLines.push(
      `- ${proposal.id}: ${proposal.status || 'unknown'}${proposal.title ? ` — ${proposal.title}` : ''}${proposal.error ? ` (${String(proposal.error).slice(0, 220)})` : ''}`,
    );
  }
} else {
  updateLines.push('- none');
}
if (recentLessons.length) {
  updateLines.push('');
  updateLines.push('## Recent lessons');
  for (const lesson of recentLessons) {
    updateLines.push(`- ${lesson.proposalId || 'unknown proposal'}: ${String(lesson.reason || '').slice(0, 900)}`);
  }
}
if (decision) {
  updateLines.push('');
  updateLines.push('## Latest decision');
  updateLines.push(`- ${decision.action || 'unknown'}: ${String(decision.reason || 'no reason recorded').slice(0, 900)}`);
}
updateLines.push('');
updateLines.push('## Previous website update (voice and continuity reference; do not repeat its wording)');
updateLines.push(...renderPreviousUpdate(previousUpdate));

const digestLines = [];
digestLines.push('# Publication context: public digest');
digestLines.push('');
digestLines.push('## Publication');
digestLines.push(`- Publish date (UTC): ${dateLabel} (${iso})`);
digestLines.push(`- Progress snapshot generated: ${metrics.generatedAt || 'unknown'}`);
digestLines.push('');
digestLines.push('## Current snapshot (canonical numbers)');
digestLines.push(...renderMetrics());
digestLines.push('');
digestLines.push('## Current facts (normalized: latest value per entity, with ids and provenance)');
digestLines.push(...renderNormalizedFacts(digestCanonicalFacts));
const notablePosts = posts.filter((post) => {
  const m = post.metrics || {};
  return (m.likes || 0) + (m.reposts || 0) + (m.replies || 0) + (m.quotes || 0) > 0;
});
if (notablePosts.length) {
  digestLines.push('');
  digestLines.push('## Notable Bluesky post metrics (stored snippets are truncated, do not quote them)');
  digestLines.push(...renderPosts(notablePosts.slice(0, 8)));
}
digestLines.push('');
digestLines.push('## Provenance gaps and unresolved questions');
digestLines.push(...renderGaps());

const updateContext = `${updateLines.join('\n')}\n`;
const digestContext = `${digestLines.join('\n')}\n`;

const contextRecord = {
  ok: true,
  generatedAt: now.toISOString(),
  iso,
  date: dateLabel,
  stateDir,
  siteDir,
  progressGeneratedAt: metrics.generatedAt,
  ledger: ledger
    ? {
        iso: ledger.iso || null,
        recordedAt: ledger.recordedAt || null,
        progressGeneratedAt: ledger.progressGeneratedAt || null,
      }
    : null,
  metrics,
  facts: {
    canonical: canonicalFacts.map((fact) => ({
      id: fact.id,
      text: fact.text,
      source: fact.source || null,
      ts: fact.ts || null,
      tags: fact.tags || [],
    })),
    posts,
  },
  gaps,
  modules: modules.map((mod) => ({
    id: mod.id,
    status: mod.status || null,
    findings: mod.evaluation?.findings || [],
  })),
  proposals: proposals.map((proposal) => ({
    id: proposal.id,
    status: proposal.status || null,
    error: proposal.error || null,
    updatedAt: proposal.updatedAt || proposal.ts || null,
  })),
  lessons: recentLessons.map((lesson) => ({
    id: lesson.id || null,
    proposalId: lesson.proposalId || null,
    ts: lesson.ts || null,
  })),
  previousUpdate: previousUpdate
    ? {
        iso: previousUpdate.iso || null,
        date: previousUpdate.date || null,
        title: previousUpdate.title || null,
        summary: previousUpdate.summary || null,
      }
    : null,
  context: {
    update: updateContext,
    digest: digestContext,
  },
};
const contextFile = path.join(outputDir, 'context.json');
fs.writeFileSync(contextFile, `${JSON.stringify(contextRecord, null, 2)}\n`);
process.stdout.write(JSON.stringify({ update: updateContext, digest: digestContext }));

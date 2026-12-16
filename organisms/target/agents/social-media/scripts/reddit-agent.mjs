#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { jsonOut, loadEnv, parseArgs, repoRoot } from './lib.mjs';
import { completeJson, loadLlmEnv, resolveLlmConfig } from './llm.mjs';

const socialRoot = path.join(repoRoot, 'organisms/target/agents/social-media');
const defaultStateFile = path.join(socialRoot, 'reddit', '.agent-state.json');
const defaultDraftsDir = path.join(socialRoot, 'reddit', 'comment-drafts');

function showHelp() {
  console.log(`Usage:
  node scripts/reddit-agent.mjs [--dry-run]
  node scripts/reddit-agent.mjs run [--config reddit/agent.config.json] [--subreddit AI_Agents]
      [--scan 8] [--drafts 1] [--post | --no-post] [--max-posts 1]
      [--daily-cap 3] [--min-delay-ms 2700000]

With no args, loads reddit/agent.config.json and runs one cycle.
Config sets subreddit, scan, drafts, post, maxPostsPerRun, dailyCap, minDelayMinutes,
and excludePatterns. CLI flags override config.

LLM providers come from repo .env (COMMENT_LLM=deepseek); /opt/apps/bamboo/.env is
an optional fallback.`);
}

function loadJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function saveJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

async function scanSubreddit(page, subreddit, limit, skipUrls, excludePatterns = []) {
  await page.goto(`https://www.reddit.com/r/${subreddit}/new/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4000);
  const links = await page.evaluate((sub) => {
    const out = [];
    for (const a of document.querySelectorAll(`a[href*="/r/${sub}/comments/"]`)) {
      const text = (a.innerText || '').trim().replace(/\s+/g, ' ');
      const href = a.href;
      if (text.length > 10 && !out.some((x) => x.href === href)) {
        out.push({ text: text.slice(0, 180), href });
      }
    }
    return out;
  }, subreddit);
  const excludes = excludePatterns.map((p) => String(p).toLowerCase());
  return links
    .filter((link) => !excludes.some((pattern) => pattern && link.text.toLowerCase().includes(pattern)))
    .filter((link) => !skipUrls.has(link.href))
    .slice(0, limit);
}

async function readPost(page, link) {
  await page.goto(link.href, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(2500);
  let text = '';
  const post = page.locator('shreddit-post').first();
  if (await post.count()) {
    text = await post.innerText();
  } else {
    text = await page.locator('body').innerText();
  }
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const title = link.text;
  const authorIdx = lines.findIndex((l) => l.startsWith('u/'));
  const author = authorIdx >= 0 ? lines[authorIdx] : '';
  const body = lines
    .filter((l) => !['Repost', 'Share', 'Upvote', 'Downvote', 'Promote Post', 'Skip to main content'].includes(l))
    .join('\n')
    .slice(0, 2200);
  return { url: link.href, title, author, body };
}

function buildPrompt(subreddit, candidates, count) {
  const system = `You comment on Reddit as u/flora_sarl, a thoughtful builder working on bounded, developmental AI software.
Write like a real practitioner in a thread, not like a content marketer.
Rules:
- Pick only threads where you can add a specific, useful perspective. Fewer is better; zero is fine.
- Do not include links, URLs, or promotion. Do not mention your project name unless the thread directly asks about it; even then, no link.
- 2-5 sentences or two short paragraphs. No bullet lists, no headers, no emojis, no hashtags.
- Add one concrete mechanism, example, tradeoff, or question. It is fine to disagree politely.
- Do not invent results, benchmarks, customers, or credentials. Say "I've been thinking about..." or "one thing that helps..." when uncertain.
- Avoid AI clichés ("delve", "landscape", "it's not X, it's Y", "in today's world") and rhetorical question stacks.
Return JSON only:
{"comments":[{"url":"exact url from candidate","comment":"text","why":"one sentence on what it adds"}]}`;
  const user = `Subreddit: r/${subreddit}
Draft at most ${count} comment(s). Candidate threads:
${JSON.stringify(candidates.map((c) => ({ url: c.url, title: c.title, author: c.author, body: c.body })), null, 2)}`;
  return { system, user };
}

function splitParagraphs(text) {
  return text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

async function postComment(page, url, comment) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3500);
  const bodyText = await page.locator('body').innerText();
  if (bodyText.includes('removed by Reddit') || bodyText.includes("Sorry, this post was removed")) {
    return { ok: false, reason: 'post removed' };
  }
  const box = page.locator('textarea[placeholder="Join the conversation"]:visible').first();
  if (!(await box.count())) return { ok: false, reason: 'comment box not found' };
  await box.click();
  await page.waitForTimeout(700);
  const editor = page.locator('[contenteditable="true"][role="textbox"]:visible').last();
  await editor.click();
  await page.keyboard.press('Control+A');
  const paragraphs = splitParagraphs(comment);
  for (let i = 0; i < paragraphs.length; i++) {
    await page.keyboard.insertText(paragraphs[i]);
    if (i < paragraphs.length - 1) {
      await page.keyboard.press('Enter');
      await page.keyboard.press('Enter');
    }
  }
  await page.waitForTimeout(700);
  await page.locator('#comment-composer-submit-button').click();
  await page.waitForTimeout(4000);
  const after = await page.locator('body').innerText();
  const snippet = paragraphs[0].slice(0, 35);
  return { ok: after.includes(snippet) && !after.includes('removed by Reddit'), reason: 'submitted' };
}

async function main() {
  const { positional, flags } = parseArgs();
  const command = positional[0] || 'run';
  if (command === 'help' || flags.help) {
    showHelp();
    return;
  }
  if (command !== 'run') throw new Error(`Unknown command: ${command}`);

  const configFile = path.resolve(flags.config || path.join(socialRoot, 'reddit', 'agent.config.json'));
  const config = loadJson(configFile, {});
  const subreddit = flags.subreddit || config.subreddit || 'AI_Agents';
  const scanLimit = Number(flags.scan ?? config.scan ?? 8);
  const draftCount = Number(flags.drafts ?? config.drafts ?? 1);
  const maxPosts = Number(flags['max-posts'] ?? config.maxPostsPerRun ?? 1);
  const dailyCap = Number(flags['daily-cap'] ?? config.dailyCap ?? 3);
  const minDelayMs = Number(
    flags['min-delay-ms'] ?? Number(config.minDelayMinutes ?? 45) * 60 * 1000,
  );
  const postEnabled = flags['no-post'] ? false : flags.post ? true : Boolean(config.post);
  const excludePatterns = Array.isArray(config.excludePatterns)
    ? config.excludePatterns
    : ['weekly thread', 'project display'];
  const stateFile = path.resolve(flags.state || defaultStateFile);
  const draftsDir = path.resolve(flags['drafts-dir'] || defaultDraftsDir);
  const state = loadJson(stateFile, { seen: {}, posted: [] });
  const skipUrls = new Set(Object.keys(state.seen || {}));
  const env = loadEnv(flags['env-file']);
  const llmEnv = loadLlmEnv({ envFile: flags['env-file'], llmEnvFile: flags['llm-env'] });

  const cdpUrl = flags.cdp || env.CDP_URL || 'http://127.0.0.1:9222';
  const browser = await chromium.connectOverCDP(cdpUrl);
  const page = await browser.contexts()[0].newPage();
  page.setDefaultTimeout(15000);

  try {
    const links = await scanSubreddit(page, subreddit, scanLimit, skipUrls, excludePatterns);
    console.log(`scanned ${links.length} new candidate post(s) in r/${subreddit}`);
    if (!links.length) {
      jsonOut({ ok: true, scanned: 0, drafts: 0, posted: 0 });
      return;
    }
    if (flags['dry-run']) {
      jsonOut({ dryRun: true, candidates: links });
      return;
    }

    const candidates = [];
    for (const link of links) {
      const post = await readPost(page, link);
      if (/u\/flora_sarl/.test(post.author)) continue;
      candidates.push(post);
      state.seen[link.href] = new Date().toISOString();
    }
    saveJson(stateFile, state);

    const config = resolveLlmConfig(llmEnv, 'COMMENT');
    const prompt = buildPrompt(subreddit, candidates, draftCount);
    const { json, usage, model } = await completeJson(config, prompt.system, prompt.user, 1400);
    const drafts = Array.isArray(json.comments) ? json.comments : [];
    const validUrls = new Set(candidates.map((c) => c.url));
    const cleanedDrafts = drafts
      .filter((d) => d && validUrls.has(d.url) && typeof d.comment === 'string' && d.comment.trim())
      .slice(0, draftCount)
      .map((d) => ({
        url: d.url,
        title: candidates.find((c) => c.url === d.url)?.title || '',
        comment: d.comment.trim(),
        why: String(d.why || '').slice(0, 240),
      }));
    const runAt = new Date().toISOString();
    const runFile = path.join(draftsDir, `${runAt.replace(/[:.]/g, '-')}.json`);
    saveJson(runFile, {
      runAt,
      subreddit,
      model,
      usage,
      drafts: cleanedDrafts,
    });

    const posted = [];
    if (postEnabled) {
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      const recent = (state.posted || []).filter((p) => new Date(p.ts).getTime() > cutoff);
      const lastTs = recent.length ? Math.max(...recent.map((p) => new Date(p.ts).getTime())) : 0;
      if (recent.length >= dailyCap) {
        console.log(`daily post cap reached (${recent.length}/${dailyCap}); leaving drafts unpublished`);
      } else {
        for (const draft of cleanedDrafts.slice(0, maxPosts)) {
          if (Date.now() - lastTs < minDelayMs) {
            console.log('min delay not elapsed; skipping auto-post');
            break;
          }
          const result = await postComment(page, draft.url, draft.comment);
          posted.push({ ...draft, ...result, ts: new Date().toISOString() });
          if (result.ok) {
            state.posted = [...(state.posted || []), { url: draft.url, ts: new Date().toISOString() }];
            saveJson(stateFile, state);
            break;
          }
          saveJson(stateFile, state);
          break;
        }
      }
    }

    state.lastRunAt = new Date().toISOString();
    saveJson(stateFile, state);
    jsonOut({
      ok: true,
      draftsFile: runFile,
      drafts: cleanedDrafts.length,
      posted: posted.length,
      postEnabled,
      preview: cleanedDrafts.map((d) => ({ url: d.url, title: d.title, why: d.why, comment: d.comment.slice(0, 160) })),
    });
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
});

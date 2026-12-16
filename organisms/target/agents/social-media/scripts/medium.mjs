#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { jsonOut, loadEnv, parseArgs, parseFrontmatter } from './lib.mjs';

function showHelp() {
  console.log(`Usage:
  node scripts/medium.mjs publish --file ../medium/drafts/02-five-conditions.md [--tags a,b] [--dry-run]

Requires Chrome running with CDP on CDP_URL (default http://127.0.0.1:9222) and a logged-in Medium session.`);
}

function plain(s) {
  return s
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$2')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1');
}

function buildPlan(file, flags) {
  const raw = fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');
  const { meta, body } = parseFrontmatter(raw);
  if (!meta.title) throw new Error('draft frontmatter needs title');
  const cleaned = body.replace(/^# .*\n+/, '');
  const blocks = cleaned
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => ({
      type: block.startsWith('## ') ? 'heading' : block.startsWith('> ') ? 'quote' : 'paragraph',
      text: plain(block.replace(/^##\s+/, '').replace(/^>\s+/, '')),
    }));
  const tags = flags.tags
    ? String(flags.tags).split(',').map((t) => t.trim()).filter(Boolean)
    : Array.isArray(meta.tags)
      ? meta.tags
      : [];
  return { title: meta.title, subtitle: meta.subtitle || '', blocks, tags };
}

async function publish(file, plan, flags, env) {
  const cdpUrl = flags.cdp || env.CDP_URL || 'http://127.0.0.1:9222';
  const browser = await chromium.connectOverCDP(cdpUrl);
  const context = browser.contexts()[0];
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto('https://medium.com/new-story', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4000);

  await page.locator('h3[data-testid="editorTitleParagraph"]').click();
  await page.keyboard.type(plan.title, { delay: 5 });
  await page.keyboard.press('Enter');
  await page.keyboard.type(plan.subtitle, { delay: 2 });
  await page.keyboard.press('Enter');

  for (const block of plan.blocks) {
    await page.keyboard.type(block.text, { delay: 1 });
    if (block.type === 'heading' || block.type === 'quote') {
      await page.keyboard.press('Home');
      await page.keyboard.press('Shift+End');
      await page.waitForTimeout(150);
      await page.locator(block.type === 'heading' ? '[data-action="h4"]' : '[data-action="cycle-quote"]').click();
      await page.waitForTimeout(150);
      await page.keyboard.press('End');
    }
    await page.keyboard.press('Enter');
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(1500);

  await page.getByRole('button', { name: 'Publish', exact: true }).first().click();
  await page.waitForTimeout(1500);
  for (const topic of plan.tags.slice(0, 5)) {
    const input = page.locator('input[placeholder^="Add "]');
    if (!(await input.count())) break;
    await input.click();
    await input.fill('');
    await input.type(topic, { delay: 15 });
    await page.waitForTimeout(700);
    const options = page.getByRole('option');
    if (!(await options.count())) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(300);
      continue;
    }
    const first = options.first();
    await first.click();
    await page.waitForTimeout(400);
  }
  await page.getByRole('button', { name: 'Publish', exact: true }).last().click();
  await page.waitForTimeout(5000);
  const url = page.url().split('?')[0];
  jsonOut({ ok: url.includes('medium.com/'), url, title: plan.title, tags: plan.tags });
  await browser.close();
}

async function main() {
  const { positional, flags } = parseArgs();
  const command = positional[0] || 'help';
  if (command === 'help' || flags.help) {
    showHelp();
    return;
  }
  if (command !== 'publish') throw new Error(`Unknown command: ${command}`);
  if (!flags.file) throw new Error('publish requires --file <draft.md>');
  const plan = buildPlan(flags.file, flags);
  if (flags['dry-run']) {
    jsonOut({ dryRun: true, ...plan });
    return;
  }
  const env = loadEnv(flags['env-file']);
  await publish(flags.file, plan, flags, env);
}

main().catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
});

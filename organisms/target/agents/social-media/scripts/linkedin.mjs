#!/usr/bin/env node
import { chromium } from 'playwright-core';
import { jsonOut, loadEnv, parseArgs, readTextInput } from './lib.mjs';

function showHelp() {
  console.log(`Usage:
  node scripts/linkedin.mjs post [--text "..."] [--text-file file] [--dry-run]

Requires Chrome running with CDP on CDP_URL (default http://127.0.0.1:9222) and a logged-in LinkedIn session.`);
}

async function main() {
  const { positional, flags } = parseArgs();
  const command = positional[0] || 'help';
  if (command === 'help' || flags.help) {
    showHelp();
    return;
  }
  if (command !== 'post') throw new Error(`Unknown command: ${command}`);
  const env = loadEnv(flags['env-file']);
  const text = readTextInput(flags);
  if (flags['dry-run']) {
    jsonOut({ dryRun: true, text });
    return;
  }
  const cdpUrl = flags.cdp || env.CDP_URL || 'http://127.0.0.1:9222';
  const browser = await chromium.connectOverCDP(cdpUrl);
  const context = browser.contexts()[0];
  const page = context.pages().find((p) => p.url().includes('linkedin.com')) || (await context.newPage());
  page.setDefaultTimeout(15000);
  await page.goto('https://www.linkedin.com/feed/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3000);

  const start = page.getByRole('button', { name: 'Start a post' });
  if (!(await start.count())) throw new Error('LinkedIn Start a post button not found (are you logged in?)');
  await start.first().click();
  await page.waitForTimeout(1200);
  const editor = page
    .locator('[role="dialog"] [role="textbox"][contenteditable="true"], .ProseMirror[contenteditable="true"]')
    .first();
  await editor.click();
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  for (let i = 0; i < paragraphs.length; i++) {
    await page.keyboard.insertText(paragraphs[i]);
    if (i < paragraphs.length - 1) {
      await page.keyboard.press('Enter');
      await page.keyboard.press('Enter');
    }
  }
  await page.waitForTimeout(1500);
  const post = page.getByRole('button', { name: 'Post', exact: true });
  if (!(await post.count())) throw new Error('LinkedIn Post button not found');
  await post.first().click();
  await page.waitForTimeout(4000);
  const body = await page.locator('body').innerText();
  jsonOut({ ok: body.includes('Post successful'), successText: body.includes('Post successful') });
  await browser.close();
}

main().catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
});

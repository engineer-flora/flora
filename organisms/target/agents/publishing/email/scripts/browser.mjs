#!/usr/bin/env node
import { chromium } from 'playwright-core';

const CDP_URL = process.env.CDP_URL || 'http://127.0.0.1:9222';
const [command, ...args] = process.argv.slice(2);

async function main() {
  const browser = await chromium.connectOverCDP(CDP_URL);
  const contexts = browser.contexts();
  const context = contexts[0] || (await browser.newContext());
  const pages = context.pages();
  const page = pages.find((p) => !p.url().startsWith('devtools://')) || pages[0] || (await context.newPage());

  if (command === 'goto') {
    await page.goto(args[0], { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(1500);
  } else if (command === 'state') {
    // read-only inspection below
  } else if (command === 'fill') {
    await page.locator(args[0]).first().fill(args.slice(1).join(' '));
  } else if (command === 'type') {
    await page.locator(args[0]).first().click();
    await page.keyboard.type(args.slice(1).join(' '), { delay: 80 });
    await page.waitForTimeout(800);
  } else if (command === 'click') {
    await page.locator(args[0]).first().click();
    await page.waitForTimeout(1500);
  } else if (command === 'eval') {
    const result = await page.evaluate(args.join(' '));
    console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
    await browser.close();
    return;
  } else if (command === 'screenshot') {
    await page.screenshot({ path: args[0] || '/tmp/flora-browser.png', fullPage: false });
    console.log('Saved screenshot');
    await browser.close();
    return;
  }

  console.log(`URL: ${page.url()}`);
  console.log(`Title: ${await page.title()}`);
  const elements = await page.evaluate(() => {
    const visible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
    };
    return [...document.querySelectorAll('input,button,select,textarea,a[href]')]
      .filter(visible)
      .slice(0, 120)
      .map((el, i) => ({
        i,
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute('type') || '',
        name: el.getAttribute('name') || '',
        id: el.id || '',
        placeholder: el.getAttribute('placeholder') || '',
        aria: el.getAttribute('aria-label') || '',
        text: (el.innerText || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 100),
        href: el.getAttribute('href') || '',
      }));
  });
  for (const el of elements) {
    console.log(
      `[${el.i}] <${el.tag}> type=${el.type} id=${el.id} name=${el.name} placeholder=${JSON.stringify(el.placeholder)} aria=${JSON.stringify(el.aria)} text=${JSON.stringify(el.text)}${el.href ? ` href=${el.href}` : ''}`,
    );
  }
  const bodyText = (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim();
  console.log(`\nBODY: ${bodyText.slice(0, 2500)}`);

  await browser.close();
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});

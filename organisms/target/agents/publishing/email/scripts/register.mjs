#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const here = dirname(fileURLToPath(import.meta.url));
const emailDir = resolve(here, '..');
const repoRoot = resolve(emailDir, '../../../../..');
const statePath = resolve(emailDir, '.registration-state.json');
const SIGNUP_EMAIL = 'social@flora.sarl';
const POLL_MS = 3000;
const POLL_TIMEOUT_MS = 5 * 60 * 1000;

const PLATFORMS = [
  {
    key: 'github',
    name: 'GitHub',
    url: 'https://github.com/signup',
    handles: ['digital-flora', 'digitalflora', 'flora-sarl'],
    notes: 'Use social@flora.sarl. Username suggestion: digitalflora. Verify the email link.',
  },
  {
    key: 'reddit',
    name: 'Reddit',
    url: 'https://www.reddit.com/register/',
    handles: ['u/DigitalFlora', 'u/flora_sarl'],
    notes: 'Use social@flora.sarl. Reddit may ask for a CAPTCHA and sometimes email verification.',
  },
  {
    key: 'medium',
    name: 'Medium',
    url: 'https://medium.com/m/signin?operation=register&redirect=https%3A%2F%2Fmedium.com%2Fnew-story',
    handles: ['@digitalflora', '@flora-sarl'],
    notes: 'Use social@flora.sarl. Choose the email signup flow, not Google.',
  },
  {
    key: 'discord',
    name: 'Discord',
    url: 'https://discord.com/register',
    handles: ['digitalflora', 'flora_sarl'],
    notes: 'Use social@flora.sarl. Discord may require email verification and possibly phone verification.',
  },
];

function loadEnvFile(path) {
  if (!existsSync(path)) return {};
  const env = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

function getToken() {
  if (process.env.CLOUDFLARE_API_TOKEN) return process.env.CLOUDFLARE_API_TOKEN;
  if (process.env.cloudflare_token) return process.env.cloudflare_token;
  const env = loadEnvFile(resolve(repoRoot, '.env'));
  const token = env.cloudflare_token || env.CLOUDFLARE_API_TOKEN;
  if (!token) {
    throw new Error(`No Cloudflare token found in environment or ${resolve(repoRoot, '.env')}`);
  }
  return token;
}

function getAccountId() {
  if (process.env.CLOUDFLARE_ACCOUNT_ID) return process.env.CLOUDFLARE_ACCOUNT_ID;
  const cacheFile = resolve(repoRoot, '.wrangler/cache/pages.json');
  if (existsSync(cacheFile)) {
    try {
      const data = JSON.parse(readFileSync(cacheFile, 'utf8'));
      if (data.account_id) return data.account_id;
    } catch {}
  }
  throw new Error('CLOUDFLARE_ACCOUNT_ID is required (or run wrangler once to populate .wrangler/cache)');
}

function getKvNamespaceId() {
  if (process.env.FLORA_EMAIL_KV_NAMESPACE) return process.env.FLORA_EMAIL_KV_NAMESPACE;
  const wranglerFile = resolve(emailDir, 'wrangler.jsonc');
  try {
    const config = JSON.parse(readFileSync(wranglerFile, 'utf8'));
    const binding = (config.kv_namespaces || []).find((item) => item.binding === 'EMAIL_STORE' || item.id);
    if (binding?.id) return binding.id;
  } catch {}
  throw new Error('Email KV namespace ID not found in wrangler.jsonc or FLORA_EMAIL_KV_NAMESPACE');
}

function loadState() {
  if (!existsSync(statePath)) {
    return { lastKey: null, platforms: {} };
  }
  try {
    return JSON.parse(readFileSync(statePath, 'utf8'));
  } catch {
    return { lastKey: null, platforms: {} };
  }
}

function saveState(state) {
  writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n');
}

function openUrl(url) {
  try {
    if (process.platform === 'darwin') {
      execFileSync('open', [url], { stdio: 'ignore' });
    } else if (process.platform === 'win32') {
      execFileSync('cmd', ['/c', 'start', '', url], { stdio: 'ignore' });
    } else {
      execFileSync('xdg-open', [url], { stdio: 'ignore' });
    }
    return true;
  } catch {
    return false;
  }
}

async function cfRequest(path, token) {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!data.success) {
    const message = data.errors?.map((e) => e.message).join('; ') || `HTTP ${res.status}`;
    throw new Error(`Cloudflare API error: ${message}`);
  }
  return data.result;
}

async function listEmailKeys(token) {
  const keys = [];
  let cursor = '';
  do {
    const query = new URLSearchParams({ prefix: 'emails/', limit: '1000' });
    if (cursor) query.set('cursor', cursor);
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${getAccountId()}/storage/kv/namespaces/${getKvNamespaceId()}/keys?${query}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const data = await res.json();
    if (!data.success) {
      const message = data.errors?.map((e) => e.message).join('; ') || `HTTP ${res.status}`;
      throw new Error(`Cloudflare API error: ${message}`);
    }
    for (const item of data.result) keys.push(item.name);
    cursor = data.result_info?.cursor || '';
    if (!data.result_info?.cursor || data.result.length < 1000) break;
  } while (cursor);
  return keys.sort();
}

async function getEmail(token, key) {
  const encoded = key.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${getAccountId()}/storage/kv/namespaces/${getKvNamespaceId()}/values/${encoded}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!res.ok) {
    throw new Error(`Cloudflare KV get error: HTTP ${res.status}`);
  }
  return res.text();
}

function extractLinks(email) {
  const text = `${email.text || ''}\n${email.html || ''}`;
  const raw = text.match(/https?:\/\/[^\s"'<>)\]]+/g) || [];
  const cleaned = raw.map((url) => url.replace(/&amp;/g, '&').replace(/[.,;:]+$/, ''));
  const unique = [...new Set(cleaned)];
  const priority = unique.filter((url) =>
    /(verify|confirm|activate|validation|token|code|auth|signin|login|magic)/i.test(url),
  );
  return [...priority, ...unique.filter((url) => !priority.includes(url))];
}

function extractCodes(email) {
  const text = `${email.subject || ''}\n${email.text || ''}\n${email.html || ''}`;
  const codes = text.match(/\b\d{4,8}\b/g) || [];
  return [...new Set(codes)].slice(0, 8);
}

async function waitForEmail(rl, token, state, platform) {
  const start = Date.now();
  let lastShown = state.lastKey;
  console.log(`\nWaiting for new mail to ${SIGNUP_EMAIL}... (Ctrl+C to stop)`);
  while (Date.now() - start < POLL_TIMEOUT_MS) {
    const keys = await listEmailKeys(token);
    const fresh = keys.filter((key) => key > lastShown);
    for (const key of fresh) {
      const raw = await getEmail(token, key);
      const email = JSON.parse(raw);
      if (email.to?.toLowerCase() !== SIGNUP_EMAIL) {
        lastShown = key;
        continue;
      }
      console.log('\n────────────────────────────────────────');
      console.log(`New email from: ${email.from}`);
      console.log(`To: ${email.to}`);
      console.log(`Subject: ${email.subject}`);
      console.log(`Received: ${email.receivedAt}`);
      const excerpt = (email.text || '').trim().slice(0, 1400);
      if (excerpt) {
        console.log(`\n${excerpt}`);
      }
      const codes = extractCodes(email);
      if (codes.length) {
        console.log(`\nPossible codes: ${codes.join(', ')}`);
      }
      const links = extractLinks(email);
      if (links.length) {
        console.log('\nLinks found:');
        links.slice(0, 12).forEach((link, i) => console.log(`  ${i + 1}. ${link}`));
        const answer = await rl.question(
          '\nOpen a link in browser? Enter number, Enter to skip, or q to finish: ',
        );
        const trimmed = answer.trim().toLowerCase();
        if (trimmed && trimmed !== 'q') {
          const index = Number.parseInt(trimmed, 10) - 1;
          if (Number.isInteger(index) && links[index]) {
            if (openUrl(links[index])) {
              console.log(`Opened: ${links[index]}`);
            } else {
              console.log(`Could not open browser automatically. Open manually: ${links[index]}`);
            }
          }
        }
      } else {
        console.log('\nNo link found in this message.');
      }
      lastShown = key;
      state.lastKey = key;
      saveState(state);
    }
    const done = await rl.question('\nPress Enter to keep waiting, or type "done" to finish: ');
    if (done.trim().toLowerCase() === 'done') break;
  }
  if (Date.now() - start >= POLL_TIMEOUT_MS) {
    console.log('\nTimed out waiting for new email. You can run the script again to keep polling.');
  }
  return lastShown;
}

async function runPlatform(rl, token, state, platform) {
  const status = state.platforms[platform.key]?.status || 'pending';
  console.log(`\n========================================`);
  console.log(`${platform.name}  [${status}]`);
  console.log(`========================================`);
  console.log(`Email: ${SIGNUP_EMAIL}`);
  console.log(`Suggested handles: ${platform.handles.join(', ')}`);
  console.log(`Notes: ${platform.notes}`);
  console.log(`URL: ${platform.url}`);
  const open = openUrl(platform.url);
  if (!open) {
    console.log('Could not open browser automatically. Open the URL above manually.');
  }

  const step = await rl.question(
    '\nComplete the signup in your browser. Press Enter when the verification email has been sent, or type "skip": ',
  );
  if (step.trim().toLowerCase() === 'skip') return;

  await waitForEmail(rl, token, state, platform);

  const handle = await rl.question(
    '\nEnter the created username/handle (or press Enter to leave blank): ',
  );
  const note = await rl.question('Optional note (password manager label, phone used, etc.): ');
  state.platforms[platform.key] = {
    status: 'done',
    handle: handle.trim(),
    note: note.trim(),
    completedAt: new Date().toISOString(),
  };
  saveState(state);
  console.log(`${platform.name} marked done.`);
}

async function printStatus(token, state) {
  console.log('Registration status:\n');
  for (const platform of PLATFORMS) {
    const info = state.platforms[platform.key];
    console.log(
      `  ${platform.name.padEnd(8)} ${(info?.status || 'pending').padEnd(8)} ${info?.handle || ''} ${info?.note || ''}`,
    );
  }
  try {
    const keys = await listEmailKeys(token);
    console.log(`\nStored emails in KV: ${keys.length}`);
    for (const key of keys.slice(-5)) {
      const email = JSON.parse(await getEmail(token, key));
      console.log(`  ${email.receivedAt} | ${email.to} | ${email.from} | ${email.subject}`);
    }
  } catch (error) {
    console.log(`\nCould not list KV inbox: ${error.message}`);
  }
}

async function main() {
  const token = getToken();
  const state = loadState();
  const rl = createInterface({ input, output });

  try {
    if (process.argv.includes('--status')) {
      await printStatus(token, state);
      return;
    }

    if (state.lastKey === null) {
      const keys = await listEmailKeys(token);
      state.lastKey = keys.at(-1) || '';
      saveState(state);
    }

    console.log('Digital Flora account registration assistant');
    console.log(`Signup email: ${SIGNUP_EMAIL}`);
    console.log('You handle browser/CAPTCHA/password/ToS steps; this script handles email verification and progress.\n');

    if (!process.argv.includes('--all')) {
      while (true) {
        console.log('\nChoose a platform:');
        PLATFORMS.forEach((p, i) => {
          const status = state.platforms[p.key]?.status || 'pending';
          console.log(`  ${i + 1}. ${p.name} (${status})`);
        });
        console.log('  a. Run all pending');
        console.log('  s. Show status');
        console.log('  q. Quit');
        const choice = (await rl.question('\n> ')).trim().toLowerCase();
        if (choice === 'q') break;
        if (choice === 's') {
          await printStatus(token, state);
          continue;
        }
        if (choice === 'a') {
          for (const platform of PLATFORMS) {
            if (state.platforms[platform.key]?.status === 'done') continue;
            await runPlatform(rl, token, state, platform);
          }
          continue;
        }
        const index = Number.parseInt(choice, 10) - 1;
        if (Number.isInteger(index) && PLATFORMS[index]) {
          await runPlatform(rl, token, state, PLATFORMS[index]);
        } else {
          console.log('Invalid choice.');
        }
      }
    } else {
      for (const platform of PLATFORMS) {
        if (state.platforms[platform.key]?.status === 'done') continue;
        await runPlatform(rl, token, state, platform);
      }
    }
  } finally {
    rl.close();
  }
}

main().catch((error) => {
  console.error(`\nError: ${error.message}`);
  process.exitCode = 1;
});

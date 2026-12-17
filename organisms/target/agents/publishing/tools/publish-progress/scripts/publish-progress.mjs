#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../../../..');
const { args } = parseArgs(process.argv.slice(2));
const stateDir = path.resolve(args['state-dir'] || 'organisms/target/state');
const progressFile = path.join(stateDir, 'public', 'progress.json');
const digestFile = path.join(stateDir, 'public', 'digest.md');
const eventsFile = path.join(stateDir, 'public', 'events.json');

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const key = argv[i].slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      args[key] = next;
      i++;
    } else {
      args[key] = true;
    }
  }
  return { args };
}

function loadEnv() {
  const env = {};
  const file = path.resolve(root, '.env');
  if (!fs.existsSync(file)) return env;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[trimmed.slice(0, eq).trim()] = value;
  }
  return env;
}

function getAccountId(env) {
  if (args['account-id']) return String(args['account-id']);
  if (env.CLOUDFLARE_ACCOUNT_ID) return env.CLOUDFLARE_ACCOUNT_ID;
  if (process.env.CLOUDFLARE_ACCOUNT_ID) return process.env.CLOUDFLARE_ACCOUNT_ID;
  const cacheFile = path.join(root, '.wrangler', 'cache', 'pages.json');
  if (fs.existsSync(cacheFile)) {
    try {
      const data = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (data.account_id) return data.account_id;
    } catch {}
  }
  throw new Error('Cloudflare account ID not found (set CLOUDFLARE_ACCOUNT_ID or run wrangler once)');
}

function getNamespaceId(env) {
  if (args['namespace-id']) return String(args['namespace-id']);
  if (env.FLORA_PROGRESS_KV_NAMESPACE) return env.FLORA_PROGRESS_KV_NAMESPACE;
  if (process.env.FLORA_PROGRESS_KV_NAMESPACE) return process.env.FLORA_PROGRESS_KV_NAMESPACE;
  const wranglerFile = path.join(root, 'organisms/target/agents/finance/donations/wrangler.jsonc');
  try {
    const config = JSON.parse(fs.readFileSync(wranglerFile, 'utf8'));
    const binding = (config.kv_namespaces || []).find((item) => item.binding === 'DONATIONS');
    if (binding?.id) return binding.id;
  } catch {}
  throw new Error('DONATIONS KV namespace ID not found in wrangler.jsonc or FLORA_PROGRESS_KV_NAMESPACE');
}

async function putValue({ env, accountId, namespaceId, key, value, contentType }) {
  const token = env.cloudflare_token || env.CLOUDFLARE_API_TOKEN || process.env.CLOUDFLARE_API_TOKEN;
  if (!token) throw new Error('cloudflare_token or CLOUDFLARE_API_TOKEN is required');
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/storage/kv/namespaces/${namespaceId}/values/${encodeURIComponent(key)}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': contentType,
    },
    body: value,
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Cloudflare KV PUT ${key} failed: HTTP ${res.status} ${text.slice(0, 300)}`);
  return true;
}

const env = loadEnv();
if (!fs.existsSync(progressFile)) {
  console.error(`progress file not found: ${progressFile}`);
  process.exit(2);
}
try {
  const accountId = String(getAccountId(env));
  const namespaceId = String(getNamespaceId(env));
  const progress = JSON.parse(fs.readFileSync(progressFile, 'utf8'));
  await putValue({
    env,
    accountId,
    namespaceId,
    key: 'progress/latest',
    value: JSON.stringify(progress, null, 2),
    contentType: 'application/json; charset=utf-8',
  });
  const published = ['progress/latest'];
  if (fs.existsSync(eventsFile)) {
    await putValue({
      env,
      accountId,
      namespaceId,
      key: 'progress/events',
      value: fs.readFileSync(eventsFile, 'utf8'),
      contentType: 'application/json; charset=utf-8',
    });
    published.push('progress/events');
  }
  if (fs.existsSync(digestFile)) {
    await putValue({
      env,
      accountId,
      namespaceId,
      key: 'progress/digest',
      value: fs.readFileSync(digestFile, 'utf8'),
      contentType: 'text/markdown; charset=utf-8',
    });
    published.push('progress/digest');
  }
  console.log(
    JSON.stringify({
      ok: true,
      accountId,
      namespaceId,
      published,
      generatedAt: progress.generatedAt || null,
      cycles: progress.cycles ?? null,
    }),
  );
} catch (error) {
  console.error(String(error?.message || error));
  process.exit(1);
}

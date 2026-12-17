#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const siteDir = path.resolve(here, '../../../website');
const root = path.resolve(here, '../../../../../../..');
const callerCwd = process.cwd();

function loadEnv() {
  const env = {};
  const file = path.join(root, '.env');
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

function accountIdFromCache() {
  try {
    const cacheFile = path.join(root, '.wrangler', 'cache', 'pages.json');
    const data = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    return data.account_id || null;
  } catch {
    return null;
  }
}

const dotenv = loadEnv();
const env = { ...process.env, WRANGLER_HIDE_BANNER: 'true' };
if (!env.CLOUDFLARE_API_TOKEN) {
  const token = dotenv.cloudflare_token || dotenv.CLOUDFLARE_API_TOKEN;
  if (token) env.CLOUDFLARE_API_TOKEN = token;
}
if (!env.CLOUDFLARE_ACCOUNT_ID) {
  const accountId = dotenv.CLOUDFLARE_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID || accountIdFromCache();
  if (accountId) env.CLOUDFLARE_ACCOUNT_ID = accountId;
}

const rawArgs = process.argv.slice(2);
const args = [];
for (let i = 0; i < rawArgs.length; i++) {
  const arg = rawArgs[i];
  if (arg === '--path' && rawArgs[i + 1] !== undefined) {
    args.push(arg, path.resolve(callerCwd, rawArgs[i + 1]));
    i++;
  } else if (arg.startsWith('--path=')) {
    args.push(`--path=${path.resolve(callerCwd, arg.slice('--path='.length))}`);
  } else {
    args.push(arg);
  }
}

const bin = path.join(siteDir, 'node_modules', '.bin', 'wrangler');
const result = spawnSync(bin, args, { cwd: siteDir, env, stdio: 'inherit' });
if (result.error) {
  console.error(String(result.error.message || result.error));
  process.exit(1);
}
if (result.signal) {
  console.error(`wrangler terminated by signal ${result.signal}`);
  process.exit(1);
}
process.exit(result.status ?? 1);

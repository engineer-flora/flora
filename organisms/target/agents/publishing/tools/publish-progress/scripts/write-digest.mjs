#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const args = parseArgs(process.argv.slice(2));
const stateDir = path.resolve(args['state-dir'] || 'organisms/target/state');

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

if (typeof args.digest !== 'string') {
  console.error('--digest markdown is required');
  process.exit(1);
}
const digest = args.digest.trim();
if (digest.length < 40) {
  console.error('digest is too short to publish');
  process.exit(1);
}
const file = path.join(stateDir, 'public', 'digest.md');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, `${digest}\n`);
console.log(JSON.stringify({ ok: true, file, bytes: Buffer.byteLength(`${digest}\n`) }));

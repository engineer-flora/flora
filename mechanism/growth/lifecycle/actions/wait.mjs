#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendEvent, jsonOutput, parseArgs } from '../../../runtime/lib/store.mjs';
import { result, setup } from './_lib.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const { args } = parseArgs();
const { p } = setup(args, repoRoot);
const reason = String(args.reason || 'wait requested');
appendEvent(p.root, 'dormant', { reason });
console.log(jsonOutput(result('wait', true, { status: 'dormant', reason })));

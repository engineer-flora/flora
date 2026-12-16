import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../..');
const flow = 'mechanism/growth/runners/ash/01-growth-cycle.ash';

function tempState() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flora-mech-'));
  return dir;
}

function runAsh(stateDir, inputFile) {
  const input = JSON.stringify({ state_dir: stateDir, input_file: inputFile });
  return spawnSync('ash', ['run', flow, '--input', input], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

test('ash flow validates syntax', () => {
  for (const file of [flow, 'mechanism/growth/runners/ash/02-observed-growth-cycle.ash']) {
    const result = spawnSync('ash', ['check', file], { cwd: repoRoot, encoding: 'utf8' });
    assert.equal(result.status, 0, `${file}: ${result.stderr}`);
    assert.match(result.stdout, /ok/);
  }
});

test('collector abstraction loads target connectors and feeds perception', () => {
  const dir = tempState();
  const stateDir = path.join(dir, 'state');
  const organismDir = path.join(dir, 'organism');
  fs.mkdirSync(organismDir, { recursive: true });
  fs.writeFileSync(
    path.join(organismDir, 'mock-connector.mjs'),
    `export default {
      async collect() {
        return [
          { kind: 'fact', source: 'mock:api', text: 'Mock account has 7 units.', confidence: 1, tags: ['mock'] },
          { kind: 'inference', source: 'model:guess', text: 'Mock account will grow.', confidence: 0.4, tags: ['guess'] }
        ];
      }
    };\n`,
  );
  fs.writeFileSync(
    path.join(organismDir, 'manifest.json'),
    JSON.stringify({
      version: 1,
      connectors: [
        { id: 'mock', source: 'mock:api', module: 'mock-connector.mjs', enabled: true, tags: ['target'] },
      ],
    }),
  );
  try {
    const collect = spawnSync(
      'node',
      [
        'mechanism/growth/perception/collect.mjs',
        '--state-dir',
        stateDir,
        '--manifest',
        path.join(organismDir, 'manifest.json'),
      ],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    assert.equal(collect.status, 0, collect.stderr);
    const summary = JSON.parse(collect.stdout);
    assert.equal(summary.signals, 2);
    const inbox = readJson(path.join(stateDir, 'inbox/latest.json'));
    assert.equal(inbox.signals.length, 2);
    assert.equal(inbox.signals[0].connector, 'mock');
    const perceive = spawnSync(
      'node',
      [
        'mechanism/growth/perception/perceive.mjs',
        '--state-dir',
        stateDir,
        '--input',
        path.join(stateDir, 'inbox/latest.json'),
      ],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    assert.equal(perceive.status, 0, perceive.stderr);
    const facts = fs.readFileSync(path.join(stateDir, 'memory/facts.jsonl'), 'utf8');
    const inferences = fs.readFileSync(path.join(stateDir, 'memory/inferences.jsonl'), 'utf8');
    assert.match(facts, /Mock account has 7 units/);
    assert.match(inferences, /Mock account will grow/);
    const events = fs.readFileSync(path.join(stateDir, 'events.jsonl'), 'utf8');
    assert.match(events, /connector_collection/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cycle 1 perceives, filters, probes, leases, snapshots and publishes progress', () => {
  const stateDir = tempState();
  try {
    const result = runAsh(stateDir, 'organisms/target/inputs/cycle-001.json');
    assert.equal(result.status, 0, result.stderr);
    const progress = readJson(path.join(stateDir, 'public/progress.json'));
    assert.equal(progress.cycles, 1);
    assert.equal(progress.memory.facts, 2);
    assert.equal(progress.memory.inferences, 1);
    assert.equal(progress.shoots.tender, 1);
    assert.equal(progress.budget.used, 40);
    assert.ok(fs.existsSync(path.join(stateDir, 'outputs/fact-digest.md')));
    assert.ok(fs.existsSync(path.join(stateDir, 'snapshots')));
    const facts = fs.readFileSync(path.join(stateDir, 'memory/facts.jsonl'), 'utf8');
    const inferences = fs.readFileSync(path.join(stateDir, 'memory/inferences.jsonl'), 'utf8');
    assert.match(facts, /host:kenny/);
    assert.match(inferences, /declared_inference/);
    assert.doesNotMatch(facts, /A fact-digest module will probably/);
  } finally {
    fs.rmSync(stateDir, { recursive: true, force: true });
  }
});

test('cycle 2 evaluates a tender shoot and lignifies it into a module', () => {
  const stateDir = tempState();
  try {
    const first = runAsh(stateDir, 'organisms/target/inputs/cycle-001.json');
    assert.equal(first.status, 0, first.stderr);
    const second = runAsh(stateDir, 'organisms/target/inputs/cycle-002.json');
    assert.equal(second.status, 0, second.stderr);
    const progress = readJson(path.join(stateDir, 'public/progress.json'));
    assert.equal(progress.cycles, 2);
    assert.equal(progress.shoots.lignified, 1);
    assert.equal(progress.modules.active, 1);
    assert.deepEqual(progress.modules.ids, ['fact-digest']);
    assert.ok(fs.existsSync(path.join(stateDir, 'modules/fact-digest.json')));
    assert.ok(fs.existsSync(path.join(stateDir, 'modules/fact-digest/entry.mjs')));
    assert.equal(progress.budget.used, 80);
  } finally {
    fs.rmSync(stateDir, { recursive: true, force: true });
  }
});

test('budget denial enters dormancy via Ash fallback', () => {
  const stateDir = tempState();
  try {
    fs.mkdirSync(path.join(stateDir, 'kernel'), { recursive: true });
    fs.writeFileSync(
      path.join(stateDir, 'kernel/budget.json'),
      JSON.stringify({ limit: 20, used: 0 }),
    );
    const result = runAsh(stateDir, 'organisms/target/inputs/cycle-001.json');
    assert.equal(result.status, 0, result.stderr);
    const progress = readJson(path.join(stateDir, 'public/progress.json'));
    assert.equal(progress.budget.used, 0);
    const events = fs.readFileSync(path.join(stateDir, 'events.jsonl'), 'utf8');
    assert.match(events, /budget_denied/);
    assert.match(events, /dormant/);
    assert.equal(progress.shoots.total, 0);
  } finally {
    fs.rmSync(stateDir, { recursive: true, force: true });
  }
});

test('failed shoot with no facts is abscised and lessons are recycled', () => {
  const stateDir = tempState();
  try {
    fs.mkdirSync(path.join(stateDir, 'shoots'), { recursive: true });
    fs.writeFileSync(
      path.join(stateDir, 'shoots/shoot-low.json'),
      JSON.stringify({
        id: 'shoot-low',
        status: 'tender_shoot',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        candidate: { id: 'fact-digest', title: 'Low yield', entrypoint: 'does/not/exist.mjs' },
        runs: [{ ts: '2026-01-01T00:00:00.000Z', ok: false, exitCode: 1 }],
        evaluation: { score: 0.2, findings: ['failed validation'] },
      }),
    );
    const result = spawnSync(
      'node',
      ['mechanism/growth/steering/steer.mjs', '--state-dir', stateDir, '--seed-dir', 'seeds/flora'],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    assert.equal(result.status, 0, result.stderr);
    const decision = JSON.parse(result.stdout);
    assert.equal(decision.action, 'abscise');
    const apply = spawnSync(
      'node',
      ['mechanism/growth/lifecycle/lifecycle.mjs', '--state-dir', stateDir, '--seed-dir', 'seeds/flora'],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    assert.equal(apply.status, 0, apply.stderr);
    const lesson = JSON.parse(fs.readFileSync(path.join(stateDir, 'memory/lessons.jsonl'), 'utf8').trim());
    assert.equal(lesson.candidateId, 'fact-digest');
    assert.match(lesson.reason, /abscise threshold/);
    const shoot = readJson(path.join(stateDir, 'shoots/shoot-low.json'));
    assert.equal(shoot.status, 'abscised');
  } finally {
    fs.rmSync(stateDir, { recursive: true, force: true });
  }
});

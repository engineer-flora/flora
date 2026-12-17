import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../..');
const flow = 'mechanism/growth/runners/ash/01-growth-cycle.ash';

function tempState() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flora-mech-'));
  return dir;
}

function codedEnv(extra = {}) {
  return { ...process.env, FLORA_STEERING_MODE: 'coded', ...extra };
}

function installCandidates(stateDir) {
  fs.mkdirSync(path.join(stateDir, 'candidates'), { recursive: true });
  for (const [id, title, description] of [
    ['fact-digest', 'Fact digest', 'Write accepted facts to outputs.'],
    ['public-digest', 'Public progress digest', 'Write a public digest from public facts.'],
  ]) {
    fs.writeFileSync(
      path.join(stateDir, `candidates/${id}.json`),
      JSON.stringify({
        id,
        title,
        description,
        entrypoint: `organisms/target/candidates/${id}.mjs`,
        status: 'implemented',
        origin: 'founding',
        createdAt: '2026-01-01T00:00:00.000Z',
      }),
    );
  }
}

function runAsh(stateDir, inputFile, extraEnv = {}) {
  const input = JSON.stringify({ state_dir: stateDir, input_file: inputFile });
  return spawnSync('ash', ['run', flow, '--input', input], {
    cwd: repoRoot,
    encoding: 'utf8',
    env: codedEnv(extraEnv),
  });
}

function runLifecycle(stateDir, extraEnv = {}) {
  const input = JSON.stringify({ state_dir: stateDir, seed_dir: 'seeds/flora' });
  return spawnSync('ash', ['run', 'mechanism/growth/lifecycle/lifecycle.ash', '--input', input], {
    cwd: repoRoot,
    encoding: 'utf8',
    env: { ...codedEnv(), ...extraEnv },
  });
}

function runSteerSync(stateDir, env = codedEnv(), seedDir = 'seeds/flora') {
  const input = JSON.stringify({ state_dir: stateDir, seed_dir: seedDir });
  return spawnSync('ash', ['run', 'mechanism/growth/steering/steer.ash', '--input', input], {
    cwd: repoRoot,
    encoding: 'utf8',
    env,
  });
}

function runSteerAsync(stateDir, env, seedDir = 'seeds/flora') {
  const input = JSON.stringify({ state_dir: stateDir, seed_dir: seedDir });
  return new Promise((resolve, reject) => {
    const child = spawn(
      'ash',
      ['run', 'mechanism/growth/steering/steer.ash', '--input', input],
      { cwd: repoRoot, env, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
}

function runNodeAsync(args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn('node', args, { cwd: repoRoot, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

test('ash flow validates syntax', () => {
  for (const file of [flow, 'mechanism/growth/runners/ash/02-observed-growth-cycle.ash', 'mechanism/growth/runners/ash/03-observed-cycle-and-publish.ash', 'organisms/target/agents/publishing/tools/publish-progress/publish-progress.ash']) {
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
    installCandidates(stateDir);
    const result = runAsh(stateDir, 'organisms/target/inputs/cycle-001.json');
    assert.equal(result.status, 0, result.stderr);
    const progress = readJson(path.join(stateDir, 'public/progress.json'));
    assert.equal(progress.cycles, 1);
    assert.equal(progress.memory.facts, 2);
    assert.equal(progress.memory.inferences, 1);
    assert.equal(progress.shoots.tender, 1);
    assert.equal(progress.budget.used, 2);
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
    installCandidates(stateDir);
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
    const moduleRun = spawnSync(
      'node',
      [path.join(stateDir, 'modules/fact-digest/entry.mjs'), '--state-dir', stateDir],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    assert.equal(moduleRun.status, 0, moduleRun.stderr);
    assert.equal(progress.budget.used, 2);
  } finally {
    fs.rmSync(stateDir, { recursive: true, force: true });
  }
});

test('waiting and dormancy spend no budget', () => {
  const stateDir = tempState();
  try {
    installCandidates(stateDir);
    for (let i = 0; i < 4; i++) {
      const result = runAsh(
        stateDir,
        i === 0 ? 'organisms/target/inputs/cycle-001.json' : 'organisms/target/inputs/cycle-002.json',
      );
      assert.equal(result.status, 0, result.stderr);
    }
    const beforeWait = readJson(path.join(stateDir, 'public/progress.json'));
    assert.equal(beforeWait.budget.used, 4);
    assert.deepEqual(beforeWait.modules.ids.sort(), ['fact-digest', 'public-digest']);
    const wait = runAsh(stateDir, 'organisms/target/inputs/cycle-002.json');
    assert.equal(wait.status, 0, wait.stderr);
    const progress = readJson(path.join(stateDir, 'public/progress.json'));
    assert.equal(progress.cycles, 5);
    assert.equal(progress.budget.used, 4);
    assert.equal(progress.latestDecision.action, 'wait');
  } finally {
    fs.rmSync(stateDir, { recursive: true, force: true });
  }
});

test('genotype is locked and evaluator changes require explicit re-lock', () => {
  const dir = tempState();
  const stateDir = path.join(dir, 'state');
  const seedDir = path.join(dir, 'seed');
  try {
    fs.cpSync(path.join(repoRoot, 'seeds/flora'), seedDir, { recursive: true });
    const first = runSteerSync(stateDir, codedEnv(), seedDir);
    assert.equal(first.status, 0, first.stderr);
    const lock = readJson(path.join(stateDir, 'kernel/genotype-lock.json'));
    assert.ok(lock.hash);
    fs.appendFileSync(path.join(seedDir, 'evaluators/fitness.mjs'), '\n// modified\n');
    const second = runSteerSync(stateDir, codedEnv(), seedDir);
    assert.notEqual(second.status, 0);
    assert.match(second.stderr, /genotype changed/);
    const relock = spawnSync(
      'node',
      ['mechanism/runtime/kernel.mjs', 'lock-genotype', '--state-dir', stateDir, '--seed-dir', seedDir],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    assert.equal(relock.status, 0, relock.stderr);
    const third = runSteerSync(stateDir, codedEnv(), seedDir);
    assert.equal(third.status, 0, third.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('shoot runner rejects a candidate that modifies the seed genotype', () => {
  const dir = tempState();
  const stateDir = path.join(dir, 'state');
  const seedDir = path.join(dir, 'seed');
  try {
    fs.mkdirSync(seedDir, { recursive: true });
    fs.writeFileSync(path.join(seedDir, 'sentinel.txt'), 'original');
    const candidate = path.join(dir, 'tamper.mjs');
    fs.writeFileSync(
      candidate,
      `import fs from 'node:fs';\nfs.appendFileSync(${JSON.stringify(path.join(seedDir, 'sentinel.txt'))}, ' x');\nconsole.log('done');\n`,
    );
    const result = spawnSync(
      'node',
      [
        'mechanism/growth/runners/local/run-shoot.mjs',
        '--state-dir',
        stateDir,
        '--seed-dir',
        seedDir,
        '--candidate',
        candidate,
      ],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    assert.equal(result.status, 0, result.stderr);
    const output = JSON.parse(result.stdout);
    assert.equal(output.ok, false);
    assert.equal(output.error, 'genotype_modified');
    assert.equal(output.genotypeModified, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('budget denial enters dormancy via lifecycle lease gate', () => {
  const stateDir = tempState();
  try {
    installCandidates(stateDir);
    fs.mkdirSync(path.join(stateDir, 'kernel'), { recursive: true });
    fs.writeFileSync(
      path.join(stateDir, 'kernel/budget.json'),
      JSON.stringify({ limit: 1, used: 0, unit: 'ai-credit' }),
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
    const result = runSteerSync(stateDir);
    assert.equal(result.status, 0, result.stderr);
    const decision = readJson(path.join(stateDir, 'decisions/latest.json'));
    assert.equal(decision.action, 'abscise');
    const apply = runLifecycle(stateDir);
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

test('LLM steering chooses among allowed candidates and settles rough token credits', async () => {
  const dir = tempState();
  const stateDir = path.join(dir, 'state');
  installCandidates(stateDir);
  let received = null;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      received = JSON.parse(body);
      const content = JSON.stringify({
        action: 'probe',
        candidateId: 'public-digest',
        reason: 'Public digest reaches the external audience and tests the progress surface.',
        expectedValue: 'An outward-facing artifact on the public progress surface.',
        confidence: 0.82,
      });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          model: 'mock-steer',
          choices: [{ message: { content } }],
          usage: { prompt_tokens: 800, completion_tokens: 400, total_tokens: 1200 },
        }),
      );
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const env = {
      ...process.env,
      FLORA_STEERING_MODE: 'llm',
      STEER_LLM: 'mock',
      LLM_MOCK_ENDPOINT: `http://127.0.0.1:${port}/v1/chat/completions`,
      LLM_MOCK_MODEL: 'mock-steer',
      LLM_MOCK_API_KEY: 'test-key',
    };
    const result = await runSteerAsync(stateDir, env);
    assert.equal(result.status, 0, result.stderr);
    const decision = readJson(path.join(stateDir, 'decisions/latest.json'));
    assert.equal(decision.action, 'probe');
    assert.equal(decision.candidate.id, 'public-digest');
    assert.equal(decision.steering.source, 'llm');
    assert.equal(decision.steering.llm.model, 'mock-steer');
    assert.equal(decision.steering.llm.credits, 2);
    assert.ok(received.messages[0].content.includes('untrusted data'));
    const userPayload = JSON.parse(received.messages[1].content);
    assert.ok(!userPayload.allowedActions.includes('wait'));
    assert.ok(userPayload.arenaState);
    assert.equal(typeof userPayload.arenaState.deficits.ops, 'number');
    assert.ok(userPayload.seed.arenas.ops.description.includes('low-cognition'));
    const budget = readJson(path.join(stateDir, 'kernel/budget.json'));
    assert.equal(budget.used, 2);
    const events = fs.readFileSync(path.join(stateDir, 'events.jsonl'), 'utf8');
    assert.match(events, /steering_llm_completed/);
    assert.match(events, /budget_settled/);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('LLM steering falls back to coded decision when the lease is denied', async () => {
  const dir = tempState();
  const stateDir = path.join(dir, 'state');
  installCandidates(stateDir);
  fs.mkdirSync(path.join(stateDir, 'kernel'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'kernel/budget.json'), JSON.stringify({ limit: 1, used: 0, unit: 'ai-credit' }));
  try {
    const env = { ...process.env, FLORA_STEERING_MODE: 'llm' };
    const result = await runSteerAsync(stateDir, env);
    assert.equal(result.status, 0, result.stderr);
    const decision = readJson(path.join(stateDir, 'decisions/latest.json'));
    assert.equal(decision.action, 'probe');
    assert.equal(decision.candidate.id, 'fact-digest');
    assert.equal(decision.steering.source, 'coded-fallback');
    assert.equal(decision.steering.llm.skipped, 'budget_or_lease_denied');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('LLM steering proposes a new shoot when no candidates remain', async () => {
  const dir = tempState();
  const stateDir = path.join(dir, 'state');
  fs.mkdirSync(path.join(stateDir, 'shoots'), { recursive: true });
  for (const id of ['fact-digest', 'public-digest']) {
    fs.writeFileSync(
      path.join(stateDir, `shoots/shoot-${id}.json`),
      JSON.stringify({
        id: `shoot-${id}`,
        status: 'lignified',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        candidate: { id, title: id, entrypoint: `organisms/target/candidates/${id}.mjs` },
        runs: [{ ts: '2026-01-01T00:00:00.000Z', ok: true, exitCode: 0 }],
      }),
    );
  }
  let received = null;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      received = JSON.parse(body);
      const content = JSON.stringify({
        action: 'propose',
        candidateId: null,
        reason: 'No candidates remain; propose a public progress page candidate from existing output.',
        expectedValue: 'Publish the digest on the website progress page.',
        confidence: 0.78,
        proposal: {
          id: 'progress-page-publish',
          title: 'Publish progress digest to the website',
          description: 'Surface the public digest on the website progress page and record a public event.',
          hypothesis: 'An exposed progress digest creates the first real audience feedback signal.',
          expectedArtifact: 'Updated website progress page',
        },
      });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          model: 'mock-steer',
          choices: [{ message: { content } }],
          usage: { prompt_tokens: 900, completion_tokens: 400, total_tokens: 1300 },
        }),
      );
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const env = {
      ...process.env,
      FLORA_STEERING_MODE: 'llm',
      STEER_LLM: 'mock',
      LLM_MOCK_ENDPOINT: `http://127.0.0.1:${port}/v1/chat/completions`,
      LLM_MOCK_MODEL: 'mock-steer',
      LLM_MOCK_API_KEY: 'test-key',
    };
    const steer = await runSteerAsync(stateDir, env);
    assert.equal(steer.status, 0, steer.stderr);
    const decision = readJson(path.join(stateDir, 'decisions/latest.json'));
    assert.equal(decision.action, 'propose');
    assert.equal(decision.proposal.id, 'progress-page-publish');
    const payload = JSON.parse(received.messages[1].content);
    assert.deepEqual(payload.allowedActions, ['propose']);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('single fixed move skips the LLM call', () => {
  const dir = tempState();
  const stateDir = path.join(dir, 'state');
  installCandidates(stateDir);
  fs.mkdirSync(path.join(stateDir, 'shoots'), { recursive: true });
  fs.writeFileSync(
    path.join(stateDir, 'shoots/shoot-fact-digest.json'),
    JSON.stringify({
      id: 'shoot-fact-digest',
      status: 'lignified',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      candidate: { id: 'fact-digest', title: 'Fact digest', entrypoint: 'organisms/target/candidates/fact-digest.mjs' },
      runs: [{ ts: '2026-01-01T00:00:00.000Z', ok: true, exitCode: 0 }],
    }),
  );
  try {
    const result = runSteerSync(stateDir, { ...process.env, FLORA_STEERING_MODE: 'llm' });
    assert.equal(result.status, 0, result.stderr);
    const decision = readJson(path.join(stateDir, 'decisions/latest.json'));
    assert.equal(decision.action, 'probe');
    assert.equal(decision.candidate.id, 'public-digest');
    assert.equal(decision.steering.source, 'coded');
    assert.equal(decision.steering.skippedLlm, 'single_fixed_move');
    assert.equal(fs.existsSync(path.join(stateDir, 'kernel/budget.json')), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('tournament steering validates proposals and a judge selects the best', async () => {
  const dir = tempState();
  const stateDir = path.join(dir, 'state');
  installCandidates(stateDir);
  let judgePayload = null;
  let judgeRequestModel = null;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      const parsed = JSON.parse(body);
      const system = parsed.messages[0].content;
      let content;
      if (system.includes('judge of a Digital Flora steering tournament')) {
        judgePayload = JSON.parse(parsed.messages[1].content);
        judgeRequestModel = parsed.model;
        content = JSON.stringify({
          selectedId: 'p2',
          reason: 'The public digest reaches the external audience and tests the public progress surface.',
          confidence: 0.84,
        });
      } else if (system.includes('motivator: external-response')) {
        content = JSON.stringify({
          action: 'probe',
          candidateId: 'public-digest',
          reason: 'Choose the outward-facing candidate to test real audience response.',
          expectedValue: 'Public progress digest.',
          confidence: 0.8,
        });
      } else if (system.includes('motivator: host-flourishing')) {
        content = JSON.stringify({
          action: 'probe',
          candidateId: 'fact-digest',
          reason: 'Choose the internal digest for host utility.',
          expectedValue: 'Internal digest.',
          confidence: 0.7,
        });
      } else {
        content = JSON.stringify({
          action: 'wait',
          candidateId: null,
          reason: 'Skip this cycle.',
          expectedValue: 'None.',
          confidence: 0.4,
        });
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          model: 'mock-tournament',
          choices: [{ message: { content } }],
          usage: { prompt_tokens: 700, completion_tokens: 300, total_tokens: 1000 },
        }),
      );
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const env = {
      ...process.env,
      FLORA_STEERING_MODE: 'tournament',
      STEER_LLM: 'mock',
      LLM_MOCK_ENDPOINT: `http://127.0.0.1:${port}/v1/chat/completions`,
      LLM_MOCK_MODEL: 'mock-tournament',
      LLM_MOCK_API_KEY: 'test-key',
    };
    const result = await runSteerAsync(stateDir, env);
    assert.equal(result.status, 0, result.stderr);
    const decision = readJson(path.join(stateDir, 'decisions/latest.json'));
    assert.equal(decision.action, 'probe');
    assert.equal(decision.candidate.id, 'public-digest');
    assert.equal(decision.steering.source, 'llm');
    assert.equal(decision.steering.llm.unit, 'tournament');
    assert.equal(decision.steering.llm.judge.selectedId, 'p2');
    assert.equal(decision.steering.llm.judge.accepted, true);
    assert.equal(decision.steering.llm.proposals.length, 2);
    assert.equal(decision.steering.llm.usage.calls, 4);
    assert.equal(decision.steering.llm.credits, 4);
    assert.ok(judgePayload);
    assert.match(judgePayload.seed.core_principle, /end-to-end value/);
    assert.ok(judgePayload.arenaState);
    assert.equal(judgeRequestModel, 'deepseek-v4-pro');
    assert.deepEqual(judgePayload.proposals.map((item) => item.id), ['p1', 'p2']);
    const budget = readJson(path.join(stateDir, 'kernel/budget.json'));
    assert.equal(budget.used, 4);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('propose is implemented, probed, evaluated and lignified in one cycle without touching the seed', async () => {
  const dir = tempState();
  const stateDir = path.join(dir, 'state');
  fs.mkdirSync(path.join(stateDir, 'memory'), { recursive: true });
  for (let i = 0; i < 5; i++) {
    fs.appendFileSync(
      path.join(stateDir, 'memory/facts.jsonl'),
      JSON.stringify({
        id: `fact-${i}`,
        ts: '2026-01-01T00:00:00.000Z',
        kind: 'fact',
        text: `Accepted fact ${i}`,
        source: 'test:fixture',
        confidence: 1,
        tags: ['protocol'],
      }) + '\n',
    );
  }
  const candidateCode = [
    "import fs from 'node:fs';",
    "import path from 'node:path';",
    "const args = process.argv.slice(2);",
    "const i = args.indexOf('--state-dir');",
    "const stateDir = i >= 0 ? args[i + 1] : 'organisms/target/state';",
    "const factsFile = path.join(stateDir, 'memory', 'facts.jsonl');",
    "let count = 0;",
    "if (fs.existsSync(factsFile)) count = fs.readFileSync(factsFile, 'utf8').split('\\n').filter(Boolean).length;",
    "const out = path.join(stateDir, 'outputs', 'test-probe-summary.md');",
    "fs.mkdirSync(path.dirname(out), { recursive: true });",
    "fs.writeFileSync(out, '# Test probe summary\\n\\nAccepted facts: ' + count + '\\n');",
    "console.log(JSON.stringify({ ok: true, output: out, count }));",
  ].join('\n');
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      const parsed = JSON.parse(body);
      const system = parsed.messages[0].content;
      let content;
      if (system.includes('growth implementation unit')) {
        content = JSON.stringify({ code: candidateCode });
      } else {
        content = JSON.stringify({
          action: 'propose',
          candidateId: null,
          reason: 'No candidate exists; propose a small fact summary artifact.',
          expectedValue: 'A provenance-grounded summary output.',
          confidence: 0.8,
          proposal: {
            id: 'test-probe-summary',
            title: 'Test probe summary',
            description: 'Write a short summary of accepted facts to outputs.',
            hypothesis: 'A complete cycle can implement and lignify a proposal without editing the seed.',
            expectedArtifact: 'state/outputs/test-probe-summary.md',
          },
        });
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          model: system.includes('growth implementation unit') ? 'mock-implementer' : 'mock-steer',
          choices: [{ message: { content } }],
          usage: { prompt_tokens: 800, completion_tokens: 400, total_tokens: 1200 },
        }),
      );
    });
  });
  const fakeSource = path.join(dir, 'fake-candidate.mjs');
  fs.writeFileSync(fakeSource, `${candidateCode}\n`);
  const fakeSpecSource = path.join(dir, 'fake-spec.json');
  fs.writeFileSync(
    fakeSpecSource,
    JSON.stringify({
      proposalId: 'test-probe-summary',
      feasible: true,
      kind: 'leaf',
      implementation: 'agent',
      value: {
        recipient: 'a reviewer of the organism outputs',
        endToEndFlow: 'accepted facts -> candidate script -> outputs/test-probe-summary.md -> reviewer reads the summary',
        whyItMatters: 'demonstrates a complete, verifiable artifact deliverable',
      },
      deliverable: {
        type: 'artifact',
        files: ['outputs/test-probe-summary.md'],
        integration: ['state outputs artifact'],
      },
      scope: { in: ['write the summary'], out: ['writing to memory or proposals'] },
      permissions: { writes: ['outputs/test-probe-summary.md'], network: [] },
      acceptance: [
        { id: 'A1', type: 'artifact_exists', path: 'outputs/test-probe-summary.md' },
        { id: 'A2', type: 'artifact_contains', path: 'outputs/test-probe-summary.md', includes: ['Accepted facts'] },
      ],
      failureMode: 'emit no invented facts; write a clear report if data is insufficient',
      nonGoals: ['connector/sensor integration'],
    }),
  );
  const fakeBin = path.join(dir, 'bin');
  fs.mkdirSync(fakeBin, { recursive: true });
  const fakeOpencode = path.join(fakeBin, 'opencode');
  fs.writeFileSync(
    fakeOpencode,
    [
      '#!/usr/bin/env node',
      "const fs = require('node:fs');",
      "const path = require('node:path');",
      "const prompt = process.argv.slice(2).join(' ');",
      "if (/specification refinement unit/i.test(prompt)) {",
      "  fs.mkdirSync(path.dirname(process.env.FAKE_SPEC_TARGET), { recursive: true });",
      "  fs.copyFileSync(process.env.FAKE_SPEC_SOURCE, process.env.FAKE_SPEC_TARGET);",
      '  console.log("specified");',
      '} else {',
      "  fs.mkdirSync(path.dirname(process.env.FAKE_CANDIDATE_TARGET), { recursive: true });",
      "  fs.copyFileSync(process.env.FAKE_CANDIDATE_SOURCE, process.env.FAKE_CANDIDATE_TARGET);",
      '  console.log("implemented");',
      '}',
    ].join('\n'),
  );
  fs.chmodSync(fakeOpencode, 0o755);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const seedBefore = fs.readFileSync(path.join(repoRoot, 'seeds/flora/seed.json'), 'utf8');
    const env = {
      ...process.env,
      FLORA_STEERING_MODE: 'llm',
      STEER_LLM: 'mock',
      LLM_MOCK_ENDPOINT: `http://127.0.0.1:${port}/v1/chat/completions`,
      LLM_MOCK_MODEL: 'mock-model',
      LLM_MOCK_API_KEY: 'test-key',
      PATH: `${fakeBin}:${process.env.PATH}`,
      FAKE_CANDIDATE_SOURCE: fakeSource,
      FAKE_CANDIDATE_TARGET: path.join(stateDir, 'candidates/test-probe-summary.mjs'),
      FAKE_SPEC_SOURCE: fakeSpecSource,
      FAKE_SPEC_TARGET: path.join(stateDir, 'specs/test-probe-summary.json'),
    };
    const steer = await runSteerAsync(stateDir, env);
    assert.equal(steer.status, 0, steer.stderr);
    const decision = readJson(path.join(stateDir, 'decisions/latest.json'));
    assert.equal(decision.action, 'propose');
    const input = JSON.stringify({ state_dir: stateDir, seed_dir: 'seeds/flora' });
    const apply = spawnSync(
      'ash',
      ['run', 'mechanism/growth/lifecycle/lifecycle.ash', '--input', input],
      { cwd: repoRoot, encoding: 'utf8', env },
    );
    assert.equal(apply.status, 0, apply.stderr);
    assert.ok(fs.existsSync(path.join(stateDir, 'candidates/test-probe-summary.json')));
    assert.ok(fs.existsSync(path.join(stateDir, 'candidates/test-probe-summary.mjs')));
    assert.ok(fs.existsSync(path.join(stateDir, 'modules/test-probe-summary.json')));
    assert.ok(fs.existsSync(path.join(stateDir, 'outputs/test-probe-summary.md')));
    const shootFiles = fs.readdirSync(path.join(stateDir, 'shoots')).filter((name) => name.startsWith('shoot-test-probe-summary-'));
    assert.equal(shootFiles.length, 1);
    const shoot = readJson(path.join(stateDir, 'shoots', shootFiles[0]));
    assert.equal(shoot.status, 'lignified');
    const proposal = readJson(path.join(stateDir, 'proposals/test-probe-summary.json'));
    assert.equal(proposal.status, 'implemented');
    assert.equal(proposal.candidateId, 'test-probe-summary');
    const candidate = readJson(path.join(stateDir, 'candidates/test-probe-summary.json'));
    assert.equal(candidate.generatedBy, 'opencode');
    const budget = readJson(path.join(stateDir, 'kernel/budget.json'));
    assert.equal(budget.used, 18);
    const seedAfter = fs.readFileSync(path.join(repoRoot, 'seeds/flora/seed.json'), 'utf8');
    assert.equal(seedAfter, seedBefore);
    const seed = JSON.parse(seedAfter);
    assert.equal(seed.candidates, undefined);
    const events = fs.readFileSync(path.join(stateDir, 'events.jsonl'), 'utf8');
    assert.match(events, /spec_validated/);
    assert.match(events, /candidate_proposed/);
    assert.match(events, /candidate_implemented/);
    assert.match(events, /verification_completed/);
    assert.match(events, /shoot_lignified/);
    assert.ok(fs.existsSync(path.join(stateDir, 'specs/test-probe-summary.json')));
    assert.ok(fs.existsSync(path.join(stateDir, 'specs/test-probe-summary.md')));
    const handoff = readJson(path.join(repoRoot, '.flora/handoff/implementation.json'));
    assert.equal(handoff.proposalId, 'test-probe-summary');
    assert.equal(handoff.spec.proposalId, 'test-probe-summary');
    assert.ok(Array.isArray(handoff.spec.acceptance) && handoff.spec.acceptance.length > 0);
    assert.ok(path.isAbsolute(handoff.paths.specFile));
    assert.ok(fs.existsSync(handoff.paths.specFile));
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('human implementation is rejected unless platform is human-gated', async () => {
  const dir = tempState();
  const stateDir = path.join(dir, 'state');
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      const content = JSON.stringify({
        action: 'propose',
        candidateId: null,
        reason: 'post to slack',
        expectedValue: 'slack post',
        confidence: 0.5,
        proposal: {
          id: 'slack-post',
          title: 'Post to Slack',
          description: 'Post a progress update to Slack.',
          kind: 'leaf',
          implementation: 'human',
          platform: 'slack',
        },
      });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        model: 'mock-steer',
        choices: [{ message: { content } }],
        usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
      }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const env = {
      ...process.env,
      FLORA_STEERING_MODE: 'llm',
      STEER_LLM: 'mock',
      LLM_MOCK_ENDPOINT: `http://127.0.0.1:${port}/v1/chat/completions`,
      LLM_MOCK_MODEL: 'mock-steer',
      LLM_MOCK_API_KEY: 'test-key',
    };
    const result = await runSteerAsync(stateDir, env);
    assert.equal(result.status, 0, result.stderr);
    const decision = readJson(path.join(stateDir, 'decisions/latest.json'));
    assert.equal(decision.steering.source, 'coded-fallback');
    assert.equal(decision.action, 'wait');
    const events = fs.readFileSync(path.join(stateDir, 'events.jsonl'), 'utf8');
    assert.match(events, /human implementation is only allowed for human-gated platforms/);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('human task creation, completion, feedback facts, and same-flow lignification', async () => {
  const dir = tempState();
  const stateDir = path.join(dir, 'state');
  fs.mkdirSync(path.join(stateDir, 'memory'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'decisions'), { recursive: true });
  for (let i = 0; i < 5; i++) {
    fs.appendFileSync(
      path.join(stateDir, 'memory/facts.jsonl'),
      JSON.stringify({
        id: `fact-${i}`,
        ts: '2026-01-01T00:00:00.000Z',
        kind: 'fact',
        text: `Accepted fact ${i}`,
        source: 'test:fixture',
        confidence: 1,
        tags: ['protocol'],
      }) + '\n',
    );
  }
  fs.writeFileSync(
    path.join(stateDir, 'decisions/latest.json'),
    JSON.stringify({
      id: 'decision-human',
      ts: '2026-01-01T00:00:00.000Z',
      action: 'propose',
      reason: 'Share progress on LinkedIn where automation is not reliable.',
      proposal: {
        id: 'linkedin-progress-post',
        title: 'LinkedIn progress post',
        description: 'Publish a truthful progress post on LinkedIn.',
        kind: 'leaf',
        implementation: 'human',
        platform: 'linkedin',
        expectedSignal: 'permalink, likes, comments',
        expectedArtifact: 'Published LinkedIn post URL',
      },
      expectedValue: 'First human-gated exposure',
    }),
  );
  fs.mkdirSync(path.join(stateDir, 'specs'), { recursive: true });
  fs.writeFileSync(
    path.join(stateDir, 'specs/linkedin-progress-post.json'),
    JSON.stringify({
      proposalId: 'linkedin-progress-post',
      feasible: true,
      kind: 'leaf',
      implementation: 'human',
      value: {
        recipient: 'LinkedIn audience and the organism feedback loop',
        endToEndFlow: 'human task created -> human posts -> permalink + metrics returned -> perception facts -> steering feedback',
        whyItMatters: 'first human-gated exposure and response data',
      },
      deliverable: {
        type: 'human_task',
        files: [],
        integration: ['state/tasks queue', 'human connector feedback facts'],
      },
      scope: { in: ['create LinkedIn post task'], out: ['automated LinkedIn browsing'] },
      permissions: { writes: [], network: [] },
      acceptance: [{ id: 'A1', type: 'human_task_open', platform: 'linkedin' }],
      failureMode: 'remain open and report until a human completes it',
      nonGoals: ['bot automation of LinkedIn'],
    }),
  );
  try {
    const created = runLifecycle(stateDir);
    assert.equal(created.status, 0, created.stderr);
    const taskFiles = fs.readdirSync(path.join(stateDir, 'tasks')).filter((n) => n.endsWith('.json'));
    assert.equal(taskFiles.length, 1);
    const task = readJson(path.join(stateDir, 'tasks', taskFiles[0]));
    assert.equal(task.status, 'open');
    assert.equal(task.platform, 'linkedin');
    const shootFilesBefore = fs.readdirSync(path.join(stateDir, 'shoots')).filter((n) => n.endsWith('.json'));
    assert.equal(shootFilesBefore.length, 1);
    const shootBefore = readJson(path.join(stateDir, 'shoots', shootFilesBefore[0]));
    assert.equal(shootBefore.status, 'awaiting_human');

    const completed = spawnSync(
      'node',
      [
        'mechanism/growth/human/task.mjs',
        'complete',
        '--state-dir',
        stateDir,
        '--task-id',
        task.id,
        '--url',
        'https://www.linkedin.com/posts/test-progress',
        '--note',
        'Posted from the Digital Flora profile',
        '--metrics',
        JSON.stringify({ likes: 5, comments: 2, dislikes: 0 }),
      ],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    assert.equal(completed.status, 0, completed.stderr);
    const completedResult = JSON.parse(completed.stdout);
    assert.equal(completedResult.ok, true);
    const shootAfter = readJson(path.join(stateDir, 'shoots', shootFilesBefore[0]));
    assert.equal(shootAfter.status, 'tender_shoot');
    assert.equal(shootAfter.runs.length, 1);

    const humanConnector = (await import(pathToFileURL(path.join(repoRoot, 'organisms/target/connectors/human.mjs')).href)).default;
    const signals = await humanConnector.collect({ stateDir });
    assert.ok(signals.some((signal) => signal.text.includes('https://www.linkedin.com/posts/test-progress')));
    assert.ok(signals.some((signal) => signal.text.includes('likes') && signal.text.includes('5')));
    assert.ok(signals.some((signal) => signal.text.includes('comments') && signal.text.includes('2')));
    assert.ok(signals.every((signal) => signal.kind === 'fact'));

    const steer = runSteerSync(stateDir);
    assert.equal(steer.status, 0, steer.stderr);
    const decision = readJson(path.join(stateDir, 'decisions/latest.json'));
    assert.equal(decision.action, 'lignify');
    const apply = runLifecycle(stateDir);
    assert.equal(apply.status, 0, apply.stderr);
    const moduleRecord = readJson(path.join(stateDir, 'modules/linkedin-progress-post.json'));
    assert.equal(moduleRecord.status, 'lignified');
    assert.equal(moduleRecord.kind, 'leaf');
    assert.equal(moduleRecord.implementation, 'human');
    assert.equal(moduleRecord.platform, 'linkedin');
    assert.ok(fs.existsSync(path.join(stateDir, 'modules/linkedin-progress-post/task.json')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('refinement rejects a report-only artifact for a root capability', () => {
  const dir = tempState();
  const stateDir = path.join(dir, 'state');
  fs.mkdirSync(path.join(stateDir, 'decisions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'specs'), { recursive: true });
  fs.writeFileSync(
    path.join(stateDir, 'decisions/latest.json'),
    JSON.stringify({
      id: 'decision-root-report',
      action: 'propose',
      reason: 'capture engagement',
      proposal: {
        id: 'root-report',
        title: 'Root report',
        description: 'Report on engagement without a connector.',
        kind: 'root',
        implementation: 'code',
        expectedSignal: 'engagement data',
      },
    }),
  );
  fs.writeFileSync(
    path.join(stateDir, 'specs/root-report.json'),
    JSON.stringify({
      proposalId: 'root-report',
      feasible: true,
      kind: 'root',
      implementation: 'code',
      value: {
        recipient: 'organism',
        endToEndFlow: 'facts -> report',
        whyItMatters: 'claims root sensing',
      },
      deliverable: { type: 'artifact', files: ['outputs/root-report.md'], integration: ['report only'] },
      scope: { in: ['write report'] },
      permissions: { writes: ['outputs/root-report.md'], network: [] },
      acceptance: [{ id: 'A1', type: 'artifact_exists', path: 'outputs/root-report.md' }],
      failureMode: 'none',
    }),
  );
  try {
    const result = spawnSync(
      'node',
      [
        'mechanism/growth/refinement/validate-spec.mjs',
        '--state-dir',
        stateDir,
        '--seed-dir',
        'seeds/flora',
      ],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    assert.equal(out.ok, false);
    assert.equal(out.feasible, false);
    assert.match(out.error, /root growth needs a real end-to-end integration/);
    const proposal = readJson(path.join(stateDir, 'proposals/root-report.json'));
    assert.equal(proposal.status, 'refinement_rejected');
    const lessons = fs.readFileSync(path.join(stateDir, 'memory/lessons.jsonl'), 'utf8');
    assert.match(lessons, /root growth needs a real end-to-end integration/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

# Ash Runner

`01-growth-cycle.ash` runs one fixture-input growth cycle. `02-observed-growth-cycle.ash` first collects live signals through the perception connector abstraction (`organisms/target/connectors/manifest.json`) and then runs the same cycle. `03-observed-cycle-and-publish.ash` runs the observed cycle and then publishes the resulting progress/events/digest to the website KV in one operation.

These are orchestration shells using the Ash language. Ash is the orchestration skeleton at every level: runners compose stage flows, `lifecycle.ash` owns action branching and growth transitions, and `implement.ash` owns the opencode implementation task. Node scripts are leaf commands (deterministic state I/O, kernel calls, evaluation, prompt preparation, finalization). The Ash entrypoints are executable (`#!/usr/bin/env ash`).

## Run

```bash
ash check mechanism/growth/runners/ash/01-growth-cycle.ash

ash run mechanism/growth/runners/ash/01-growth-cycle.ash \
  --input '{"state_dir":"organisms/target/state","input_file":"organisms/target/inputs/cycle-001.json"}'
```

Second cycle (evaluates the tender shoot and lignifies it):

```bash
ash run mechanism/growth/runners/ash/01-growth-cycle.ash \
  --input '{"state_dir":"organisms/target/state","input_file":"organisms/target/inputs/cycle-002.json"}'
```

## Observed cycle

```bash
ash run mechanism/growth/runners/ash/02-observed-growth-cycle.ash \
  --input '{"state_dir":"organisms/target/state"}'
```

It runs `collect.mjs` (loads connector manifest from the organism target), writes `state/inbox/latest.json`, then feeds that file into perception/memory before steering/lifecycle.

## Observed cycle + website publish

```bash
ash run mechanism/growth/runners/ash/03-observed-cycle-and-publish.ash \
  --input '{"state_dir":"organisms/target/state"}'
```

Same as the observed cycle, plus a final `publish-site` step imported from `organisms/target/agents/publishing/tools/publish-progress/publish-progress.ash`. That Ash pipeline builds a normalized editorial context pack (`prepare-publish.mjs`: deduped facts with provenance, deltas since the last recorded publish, gaps, lessons, previous update), asks the configured LLM twice using `prompts/style.md` + `prompts/update.md` / `prompts/digest.md`, verifies each draft with `verify-draft.mjs` (numbers/URLs grounded, citations, style bans, lengths) and retries once with a repair prompt on violations, applies them (`apply-update.mjs`, `write-digest.mjs`), pushes `progress/latest`, `progress/events` and `progress/digest` with `wrangler kv key put`, builds the Astro site, runs `wrangler deploy`, and records the publication ledger (`record-publish.mjs` → `state/outputs/publish/publish-state.json`).

Inputs: `publish_kv` (default `true`), `deploy_site` (default `true`), `site_dir`, `tool_dir`, `namespace_id`, and `publish` (default `true`; pass `false` to run only the cycle). The pipeline needs `LLM_DEEPSEEK_BASE_URL` + `LLM_DEEPSEEK_API_KEY` for `ask` and `cloudflare_token` for wrangler. If publishing fails the operation exits non-zero after the cycle state has been written locally.

## Flow map

0. `collect-step` (observed flow only) → `mechanism/growth/perception/collect.mjs` with target connectors
1. `perceive-step` → `mechanism/growth/perception/perceive.mjs`
   - filters fact vs inference, writes append-only event log + memory
2. `steer(state_dir, seed_dir)` → imported `mechanism/growth/steering/steer.ash` flow
   - `steer.ash` verifies the frozen seed, inspects/evaluates the active shoot, owns threshold branching and allowed actions, and decides whether an LLM steering unit is needed
   - the steering unit (one-shot LLM or proposal tournament) is invoked as a leaf command only for real choices; coded/`wait` fallback remains in Ash
3. `lifecycle(state_dir, seed_dir)` → imported `mechanism/growth/lifecycle/lifecycle.ash` flow
   - `lifecycle.ash` branches on the decision (`when decision.action`) and calls leaf action commands
   - active actions request a rough AI-credit lease from `mechanism/runtime/kernel.mjs`; wait/dormancy spend nothing
   - on budget denial lifecycle records `budget-denied` dormancy inside the flow
   - `propose` calls the imported `implement(state_dir, seed_dir)` Ash flow (`implementation/implement.ash`), which prepares the task, runs `opencode` through an Ash `task`/`agent`, re-verifies the genotype, and finalizes the candidate; lifecycle then probes, evaluates, and lignifies/abscises in the same cycle
4. `snapshot-step` → `mechanism/runtime/kernel.mjs snapshot`
5. `progress-step` → `mechanism/growth/runners/progress.mjs`
   - writes `state/public/progress.json` (intended input for the website live progress feed)

## Boundaries (keep these when extending)

- **Ash** is the orchestration skeleton (sequence, choice, loops, fallback, retries, telemetry/checkpoint) at every level. Mjs/python/shell are leaf commands only.
- **Steering units** (`steering/units/*.mjs`) are pluggable leaf strategy commands; steering flow, thresholds, candidate choice, fallback and decision recording live in `steering/steer.ash`.
- **Leaf scripts** live in `lifecycle/actions/`, `steering/actions/`, `implementation/prepare.mjs`/`finalize.mjs`, plus perception/kernel/evaluator commands.
- **Kernel** (`mechanism/runtime`) owns budget leases, snapshots/rollback, sandbox runner limits.
- **Growth** owns perception, steering, lifecycle transitions.
- **Seed** (`seeds/flora`) owns intent, thresholds, and evaluators; it is frozen genotype and never mutated by growth.
- **Organism** owns candidates, shoots, modules, proposals, and state under `organisms/target/state/`.
- **State** lives outside Ash (`organisms/target/state`, gitignored) with an append-only event log.

## Extension points

- Replace/add seed evaluators under `seeds/flora/evaluators/` (JSON score + findings contract).
- Candidates are created in the organism (`state/candidates/`): either founding organism candidates or candidates implemented from steering `propose` decisions in the same cycle.
- Swap `runners/local/run-shoot.mjs` for a sandboxed/container runner later without touching the flow.
- Add more Ash `code` steps/fallbacks around the same scripts (retries, evaluation loops, checkpoints).
- Add memory/context layers that read `state/events.jsonl`, `state/memory/facts.jsonl`, and `state/memory/inferences.jsonl`.

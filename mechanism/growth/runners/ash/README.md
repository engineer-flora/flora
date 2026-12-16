# Ash Runner

`01-growth-cycle.ash` runs one fixture-input growth cycle. `02-observed-growth-cycle.ash` first collects live signals through the perception connector abstraction (`organisms/target/connectors/manifest.json`) and then runs the same cycle.

These are orchestration shells using the Ash language. They call the mechanism primitives; they do not own sandboxing, memory, or facts.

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

## Flow map

0. `collect-step` (observed flow only) → `mechanism/growth/perception/collect.mjs` with target connectors
1. `perceive-step` → `mechanism/growth/perception/perceive.mjs`
   - filters fact vs inference, writes append-only event log + memory
2. `steer-step` → `mechanism/growth/steering/steer.mjs`
   - runs seed evaluator, derives allowed actions, asks LLM steering (reserving/settling AI credits) with coded fallback, chooses `probe | run | lignify | abscise | wait`
3. `cycle-step` → `mechanism/growth/lifecycle/lifecycle.mjs`
   - active actions request a rough AI-credit lease from `mechanism/runtime/kernel.mjs` when action estimates are non-zero; wait/dormancy spend nothing
   - on budget denial lifecycle records `budget-denied` dormancy; Ash falls back to `dormant-step` only on step failure/timeout
   - lifecycle applies probe/run/lignify/abscise/wait
4. `snapshot-step` → `mechanism/runtime/kernel.mjs snapshot`
5. `progress-step` → `mechanism/growth/runners/progress.mjs`
   - writes `state/public/progress.json` (intended input for the website live progress feed)

## Boundaries (keep these when extending)

- **Ash** stays flow orchestration (order, fallback, retries, telemetry/checkpoint).
- **Kernel** (`mechanism/runtime`) owns budget leases, snapshots/rollback, sandbox runner limits.
- **Growth** owns perception, steering, lifecycle transitions.
- **Seed** (`seeds/flora`) owns intent, thresholds, evaluators, and candidate assets.
- **State** lives outside Ash (`organisms/target/state`, gitignored) with an append-only event log.

## Extension points

- Replace/add seed evaluators under `seeds/flora/evaluators/` (JSON score + findings contract).
- Add candidates in `seeds/flora/seed.json` + `seeds/flora/assets/candidates/`.
- Swap `runners/local/run-shoot.mjs` for a sandboxed/container runner later without touching the flow.
- Add more Ash `code` steps/fallbacks around the same scripts (retries, evaluation loops, checkpoints).
- Add memory/context layers that read `state/events.jsonl`, `state/memory/facts.jsonl`, and `state/memory/inferences.jsonl`.

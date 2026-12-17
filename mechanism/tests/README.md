# Mechanism Tests

Tests for the reusable growing mechanism, independent of a specific seed or organism.

Run:

```bash
node --test mechanism/tests/mechanism.test.mjs
```

Coverage:
- Ash flow syntax (`ash check`) across runners, lifecycle, implementation
- Lifecycle orchestration in `lifecycle.ash`; steering orchestration in `steer.ash`; implementation through Ash `task`/`agent opencode` with leaf prompt/finalize commands
- Cycle 1: perception fact/inference filtering, budget lease, shoot probe, snapshot, progress summary
- Cycle 2: evaluator scoring, lignification, module release
- Token/AI-credit accounting: LLM steering leases and settles to actual token usage; wait is free
- Waiting/dormancy spends no budget; active actions lease through the kernel gate
- Budget denial: lifecycle lease gate enters dormancy; LLM steering falls back to coded policy
- Steering units: one-shot LLM and proposal tournament (validation, judge selection, usage settlement), propose when no candidates remain, skip single fixed moves, reject untrusted instructions
- Genotype lock: evaluator/seed changes require explicit gardener re-lock
- Shoot runner rejects candidates that modify seed or mechanism files
- Abscission: failed tender shoot recycled into lessons
- Growth arenas: root/leaf/ops deficits passed to steering; ops definition and human policy in seed
- Human tasks: gated-platform enforcement, task completion, feedback facts, and human-shoot lignification
- Refinement/spec gate: structured end-to-end spec required; report-only root/ops capabilities rejected before implementation
- Acceptance verification gate: artifact/human-task checks run before evaluation

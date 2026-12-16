# Mechanism Tests

Tests for the reusable growing mechanism, independent of a specific seed or organism.

Run:

```bash
node --test mechanism/tests/mechanism.test.mjs
```

Coverage:
- Ash flow syntax (`ash check`)
- Cycle 1: perception fact/inference filtering, budget lease, shoot probe, snapshot, progress summary
- Cycle 2: evaluator scoring, lignification, module release
- Token/AI-credit accounting: LLM steering leases and settles to actual token usage; wait is free
- Waiting/dormancy spends no budget; active actions lease through the kernel gate
- Budget denial: lifecycle lease gate enters dormancy; LLM steering falls back to coded policy
- LLM steering: mock provider chooses among allowed candidates, validates schema, rejects untrusted instructions
- Genotype lock: evaluator/seed changes require explicit gardener re-lock
- Shoot runner rejects candidates that modify seed or mechanism files
- Abscission: failed tender shoot recycled into lessons

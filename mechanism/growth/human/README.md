# Human Interface

Human tasks are a first-class, honest actuator for platforms and actions that are not automation-friendly (for example LinkedIn, Reddit, YouTube).

- Proposals may use `implementation: "human"` **only** when `platform` is in `seed.human_policy.human_gated_platforms`.
- `create.mjs` creates an open task in `state/tasks/` and an `awaiting_human` shoot/candidate (no opencode implementation charge).
- `task.mjs list` shows open tasks. Complete one with:

```bash
node mechanism/growth/human/task.mjs complete \
  --state-dir organisms/target/state \
  --task-id <task-id> \
  --url <permalink> \
  --metrics '{"likes": 5, "comments": 2, "views": 120}'
```

- Completing a task moves its shoot to `tender_shoot` with a recorded human run, so the next steering cycle evaluates and lignifies/prunes it.
- `organisms/target/connectors/human.mjs` reads completed tasks and emits provenance-tagged `human-task` / `external-response` facts (URL, note, metrics). These feed perception and become new world-sensing data.

---
name: ash-flows
description: Compose and run Digital Flora Ash orchestration flows (`*.ash`, `ash run`, `ash check`, `ash graph`, `use`, `code`, `flow`, `run`). Use when writing or editing `.ash` scripts, adding runners, or running growth-cycle/steering/lifecycle/publish commands in this repo — before re-reading the Ash README or guessing syntax.
license: MIT
---

# Ash flows (Digital Flora)

Ash is the orchestration skeleton for growth cycles. `.ash` files sequence leaf
commands (Node `.mjs` scripts); they hold orchestration logic only. Entrypoints
start with `#!/usr/bin/env ash` and are chmod +x.

> **Source of truth:** the upstream `ash-next` project lives at
> `/opt/apps/agents/ash/ash-next` (Rust implementation: `src/`, `tests/`,
> `Cargo.toml`; a copy is at `/opt/apps/agents/ash-next`). Build with
> `cargo build --release` from `/opt/apps/agents/ash` and install
> `target/release/ash` to `~/.npm-global/bin/ash` for `llm`/`ask` support. If syntax or
> semantics are unclear, read that project's source/tests — the repo READMEs
> only summarize it.

## CLI

```bash
ash check <file.ash>                       # syntax/type check; prints "ok"
ash run   <file.ash> --input '{"k":"v"}'   # run; --input JSON overrides declared inputs
ash graph <file.ash>                       # JSON step/call graph
ash parse <file.ash>
```

`run` is the default command (`ash <file>`). `--input` keys match declared
`input` names. If a leaf command exits non-zero, the flow aborts with exit 1
and prints `command exited non-zero` (steps after it do not run).

## File shape

```ash
#!/usr/bin/env ash
input state_dir: text = "organisms/target/state"
input publish: bool = true

use "../../lifecycle/lifecycle.ash"   # path relative to THIS .ash file

type Action = "propose" | "wait"

interface DecisionView {
  action: Action
  reason: text
}

code read-decision(state_dir: text) -> DecisionView {
  run "node mechanism/growth/lifecycle/actions/read-decision.mjs --state-dir {state_dir}"
}

flow main() -> text {
  d = read-decision(state_dir)
  if d.action is "wait" {
    print "waiting={d.reason}"
    return "wait"
  } else {
    return "go"
  }
}
```

- `input name: text = "default"` / `input name: bool = true` — CLI overrides by key.
- `use "file.ash"` (relative to the current file) exposes the imported file's
  `flow main()` as `<basename>(...)` (dashes OK: `foo-bar(x)`), **and** its named
  flows directly (`add(a, b)`). Shared libs should expose named flows to avoid
  ambiguity.
- `code name(args) -> Type { run "shell ..." }`: runs a leaf command and treats
  stdout as the return value. With an `interface` return type the JSON stdout is
  parsed into it; `-> text` returns raw stdout.
- `flow name(args) -> Type { ... }`: `print "label={var}"` writes stdout;
  `return expr` ends it.
- `run "..."` strings interpolate `{var}` from args/locals with spaces. Literal
  `{`/`}` in shell (e.g. `node -e 'console.log({a:1})'`) causes a parse error
  (`unexpected token in interpolation`) — put logic in a script instead.
- `@file` prompts (`instruct @...`, `do @...`, `ask @...`) now interpolate
  `{expr}` with flow scope too (including field access like `{context.update}`).
  Escape literal braces in prompt files as `{{` / `}}` (e.g. JSON examples).
- Control flow: `if cond { } else { }`, `when value { "lit": ... }`, operators
  `is`, `is not`, `not`, `and`, `or`, `>=`, `<=`.
- Paths in `run "node mechanism/..."` are relative to the **repo root** (cwd),
  not the `.ash` file.

## Repo layout and commands

- Runners: `mechanism/growth/runners/ash/`
  - `01-growth-cycle.ash` — fixture-input cycle (offline, for tests)
  - `02-observed-growth-cycle.ash` — collect live connectors → perceive → steer → lifecycle → snapshot → progress
  - `03-observed-cycle-and-publish.ash` — same as 02, then runs the imported publish pipeline (LLM-written update + digest, KV puts, site deploy)
- Imported flows for runners:
  - `use "../../steering/steer.ash"` → `steer(state_dir, seed_dir)`
  - `use "../../lifecycle/lifecycle.ash"` → `lifecycle(state_dir, seed_dir)`
- Run from repo root, e.g.:

```bash
ash run mechanism/growth/runners/ash/03-observed-cycle-and-publish.ash \
  --input '{"state_dir":"organisms/target/state"}'
```

- `03` inputs: `state_dir`, `seed_dir`, `manifest`, `site_dir`,
  `tool_dir`, `namespace_id`, `publish_kv` (default `true`), `deploy_site` (default `true`),
  `publish` bool (set `false` to skip publishing).
- Publish pipeline: `ash run organisms/target/agents/publishing/tools/publish-progress/publish-progress.ash`
  → `prepare-publish.mjs` builds an editorial context pack (normalized facts with
  ids/provenance, delta vs ledger, gaps, lessons, previous update; writes
  `state/outputs/publish/context.json`) → two Ash `ask` calls using
  `prompts/style.md` + `update.md`/`digest.md` → `verify-draft.mjs` checks
  grounding/style and one repair prompt runs on violations →
  `apply-update.mjs` writes `src/data/updates.json`, `write-digest.mjs` writes
  `public/digest.md` → `scripts/wrangler.mjs` puts KV keys and deploys site →
  `record-publish.mjs` updates `state/outputs/publish/publish-state.json` when
  not a dry run. Needs `LLM_DEEPSEEK_BASE_URL` + `LLM_DEEPSEEK_API_KEY` and
  `cloudflare_token` in `.env`. Cycle state is local in `organisms/target/state/`
  (gitignored).

## Operational notes

- **Test:** `node --test mechanism/tests/mechanism.test.mjs`. When adding a runner,
  add its path to the `ash flow validates syntax` array in the test.
- **Do not run observed cycles against live state during tests/dev**; use a temp
  `--state-dir` (e.g. `/tmp/...`) to avoid live connector calls, LLM credits and
  production publish.
- **Seed is frozen genotype.** Never edit `seeds/flora/` during candidate
  implementation. After an intentional change, re-lock:
  `node mechanism/runtime/kernel.mjs lock-genotype --state-dir organisms/target/state --seed-dir seeds/flora`
  (verify with `... verify-genotype ...`).
- **Steering LLM config** comes from `.env` (`LLM_<PROFILE>_ENDPOINT/MODEL/API_KEY`,
  `COMMENT_LLM`), and tuning caps from `seeds/flora/seed.json` `steering.*`.
  Symptom `steering_llm_rejected: no valid proposals from tournament` with
  `Unterminated string in JSON` = model output truncated by
  `tournament.proposer_max_tokens`; raise it (e.g. 2000) and re-lock the seed.
- **Ash has no `use` cycle protection**; keep imports one-directional.

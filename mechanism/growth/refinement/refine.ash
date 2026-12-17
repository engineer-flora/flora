#!/usr/bin/env ash
input state_dir: text = "organisms/target/state"
input seed_dir: text = "seeds/flora"

interface RefinementResult {
  ok: bool
  feasible: bool
  specFile: text
  error: text
}

agent opencode-refiner {
  cli "opencode"
  args ["run", "--model", "deepseek/deepseek-v4-pro"]
}

code prepare-refinement(state_dir: text, seed_dir: text) -> text {
  run "node mechanism/growth/refinement/prepare.mjs --state-dir {state_dir} --seed-dir {seed_dir}"
}

code validate-spec(state_dir: text, seed_dir: text) -> RefinementResult {
  run "node mechanism/growth/refinement/validate-spec.mjs --state-dir {state_dir} --seed-dir {seed_dir}"
}

task refine-proposal() -> text {
  purpose "refine the approved proposal as a product owner into a precise end-to-end value spec with verifiable acceptance criteria and explicit integration/feedback (no toy pieces)"
  with opencode-refiner
  instruct @prompts/refine.md
}

flow main() -> RefinementResult {
  prepared = prepare-refinement(state_dir, seed_dir)
  if prepared is not empty {
    summary = refine-proposal()
  }
  return validate-spec(state_dir, seed_dir)
} on failure f {
  return { ok: false, feasible: false, specFile: "", error: f.reason }
}

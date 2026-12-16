#!/usr/bin/env ash
input state_dir: text = "organisms/target/state"
input seed_dir: text = "seeds/flora"

interface ImplementationResult {
  ok: bool
  candidateId: text
  error: text
}

agent opencode-implementer {
  cli "opencode"
  args ["run", "--model", "deepseek/deepseek-v4-pro"]
}

code verify-genotype(state_dir: text, seed_dir: text) -> text {
  run "node mechanism/runtime/kernel.mjs verify-genotype --state-dir {state_dir} --seed-dir {seed_dir}"
}

code prepare-implementation(state_dir: text, seed_dir: text) -> text {
  run "node mechanism/growth/implementation/prepare.mjs --state-dir {state_dir} --seed-dir {seed_dir}"
}

code finalize-implementation(state_dir: text, seed_dir: text) -> ImplementationResult {
  run "node mechanism/growth/implementation/finalize.mjs --state-dir {state_dir} --seed-dir {seed_dir}"
}

task implement-candidate(prompt: text) -> text {
  purpose "implement the approved proposal as an organism candidate using opencode"
  with opencode-implementer
  instruct "{prompt}"
}

flow main() -> ImplementationResult {
  verify-genotype(state_dir, seed_dir)
  prompt = prepare-implementation(state_dir, seed_dir)
  summary = implement-candidate(prompt)
  verify-genotype(state_dir, seed_dir)
  return finalize-implementation(state_dir, seed_dir)
} on failure f {
  return { ok: false, candidateId: "", error: f.reason }
}

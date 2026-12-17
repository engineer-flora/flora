#!/usr/bin/env ash
input state_dir: text = "organisms/target/state"
input seed_dir: text = "seeds/flora"
input spec_file: text = ""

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

code prepare-implementation(state_dir: text, seed_dir: text, spec_file: text) -> text {
  run "node mechanism/growth/implementation/prepare.mjs --state-dir {state_dir} --seed-dir {seed_dir} --spec-file {spec_file}"
}

code finalize-implementation(state_dir: text, seed_dir: text) -> ImplementationResult {
  run "node mechanism/growth/implementation/finalize.mjs --state-dir {state_dir} --seed-dir {seed_dir}"
}

task implement-candidate() -> text {
  purpose "implement the approved and specified candidate using opencode to satisfy acceptance criteria"
  with opencode-implementer
  instruct @prompts/implement.md
}

flow main() -> ImplementationResult {
  verify-genotype(state_dir, seed_dir)
  prepared = prepare-implementation(state_dir, seed_dir, spec_file)
  summary = implement-candidate()
  verify-genotype(state_dir, seed_dir)
  return finalize-implementation(state_dir, seed_dir)
} on failure f {
  return { ok: false, candidateId: "", error: f.reason }
}

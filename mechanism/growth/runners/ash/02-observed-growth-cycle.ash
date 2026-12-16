input state_dir: text = "organisms/target/state"
input seed_dir: text = "seeds/flora"
input manifest: text = "organisms/target/connectors/manifest.json"

code collect-step(state_dir: text, manifest: text) -> text {
  run "node mechanism/growth/perception/collect.mjs --state-dir {state_dir} --manifest {manifest}"
  within 30s
}

code perceive-latest-step(state_dir: text) -> text {
  run "node mechanism/growth/perception/perceive.mjs --state-dir {state_dir} --input {state_dir}/inbox/latest.json"
  within 15s
}

code steer-step(state_dir: text, seed_dir: text) -> text {
  run "node mechanism/growth/steering/steer.mjs --state-dir {state_dir} --seed-dir {seed_dir}"
  within 15s
}

code cycle-step(state_dir: text, seed_dir: text) -> text {
  run "node mechanism/runtime/kernel.mjs lease --state-dir {state_dir} --units 40 --reason growth-cycle >/dev/null && node mechanism/growth/lifecycle/lifecycle.mjs --state-dir {state_dir} --seed-dir {seed_dir}"
  within 40s
  fallback dormant-step
}

code dormant-step(state_dir: text, seed_dir: text) -> text {
  run "node mechanism/growth/lifecycle/lifecycle.mjs --action wait --state-dir {state_dir} --seed-dir {seed_dir} --reason budget-denied"
  within 15s
}

code snapshot-step(state_dir: text) -> text {
  run "node mechanism/runtime/kernel.mjs snapshot --state-dir {state_dir} --label growth-cycle"
  within 15s
}

code progress-step(state_dir: text) -> text {
  run "node mechanism/growth/runners/progress.mjs --state-dir {state_dir}"
  within 15s
}

flow main() -> text {
  collected = collect-step(state_dir, manifest)
  print "collected={collected}"

  perceived = perceive-latest-step(state_dir)
  print "perceived={perceived}"

  decision = steer-step(state_dir, seed_dir)
  print "decision={decision}"

  applied = cycle-step(state_dir, seed_dir)
  print "lifecycle={applied}"

  snap = snapshot-step(state_dir)
  print "snapshot={snap}"

  progress = progress-step(state_dir)
  print "progress={progress}"
  return applied
}

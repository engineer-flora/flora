#!/usr/bin/env ash
input state_dir: text = "organisms/target/state"
input seed_dir: text = "seeds/flora"
input input_file: text = "organisms/target/inputs/cycle-001.json"

use "../../lifecycle/lifecycle.ash"
use "../../steering/steer.ash"

code perceive-step(state_dir: text, input_file: text) -> text {
  run "node mechanism/growth/perception/perceive.mjs --state-dir {state_dir} --input {input_file}"
}


code snapshot-step(state_dir: text) -> text {
  run "node mechanism/runtime/kernel.mjs snapshot --state-dir {state_dir} --label growth-cycle"
}

code progress-step(state_dir: text) -> text {
  run "node mechanism/growth/runners/progress.mjs --state-dir {state_dir}"
}

flow main() {
  perceived = perceive-step(state_dir, input_file)
  print "perceived={perceived}"

  decision = steer(state_dir, seed_dir)
  print "decision={decision}"

  applied = lifecycle(state_dir, seed_dir)
  print "lifecycle={applied}"

  snap = snapshot-step(state_dir)
  print "snapshot={snap}"

  progress = progress-step(state_dir)
  print "progress={progress}"
}

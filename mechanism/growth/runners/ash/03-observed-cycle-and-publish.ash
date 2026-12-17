#!/usr/bin/env ash
input state_dir: text = "organisms/target/state"
input seed_dir: text = "seeds/flora"
input manifest: text = "organisms/target/connectors/manifest.json"
input site_dir: text = "organisms/target/agents/publishing/website"
input tool_dir: text = "organisms/target/agents/publishing/tools/publish-progress"
input namespace_id: text = "f8afabb99fcd41efbfa54e86d82bf7b9"
input publish_kv: bool = true
input deploy_site: bool = true
input publish: bool = true

use "../../lifecycle/lifecycle.ash"
use "../../steering/steer.ash"
use "../../../../organisms/target/agents/publishing/tools/publish-progress/publish-progress.ash"

code collect-step(state_dir: text, manifest: text) -> text {
  run "node mechanism/growth/perception/collect.mjs --state-dir {state_dir} --manifest {manifest}"
}

code perceive-latest-step(state_dir: text) -> text {
  run "node mechanism/growth/perception/perceive.mjs --state-dir {state_dir} --input {state_dir}/inbox/latest.json"
}

code snapshot-step(state_dir: text) -> text {
  run "node mechanism/runtime/kernel.mjs snapshot --state-dir {state_dir} --label growth-cycle"
}

code progress-step(state_dir: text) -> text {
  run "node mechanism/growth/runners/progress.mjs --state-dir {state_dir}"
}

flow main() {
  collected = collect-step(state_dir, manifest)
  print "collected={collected}"

  perceived = perceive-latest-step(state_dir)
  print "perceived={perceived}"

  decision = steer(state_dir, seed_dir)
  print "decision={decision}"

  applied = lifecycle(state_dir, seed_dir)
  print "lifecycle={applied}"

  snap = snapshot-step(state_dir)
  print "snapshot={snap}"

  progress = progress-step(state_dir)
  print "progress={progress}"

  if publish {
    publish-site(state_dir, site_dir, tool_dir, namespace_id, publish_kv, deploy_site)
  } else {
    print "published=skipped"
  }
}

#!/usr/bin/env ash
input state_dir: text = "organisms/target/state"

code publish-progress(state_dir: text) -> text {
  run "node organisms/target/agents/publishing/website/scripts/publish-progress.mjs --state-dir {state_dir}"
}

flow main() {
  published = publish-progress(state_dir)
  print "published={published}"
}

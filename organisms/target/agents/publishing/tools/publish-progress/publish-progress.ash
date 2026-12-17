#!/usr/bin/env ash
input state_dir: text = "organisms/target/state"
input site_dir: text = "organisms/target/agents/publishing/website"
input tool_dir: text = "organisms/target/agents/publishing/tools/publish-progress"
input namespace_id: text = "f8afabb99fcd41efbfa54e86d82bf7b9"
input publish_kv: bool = true
input deploy_site: bool = true

interface ContextPack {
  update: text
  digest: text
}

interface UpdateDraft {
  title: text
  summary: text
  body: text[]
  facts: text[]
  evidence: text[]
}

interface Verdict {
  ok: bool
  violations: text[]
}

llm writer {
  provider "llm_deepseek"
  model "deepseek-chat"
  think "low"
}

code prepare-context(state_dir: text, site_dir: text, tool_dir: text) -> ContextPack {
  run "node {tool_dir}/scripts/prepare-publish.mjs --state-dir {state_dir} --site-dir {site_dir}"
}

code read-prompt(tool_dir: text, name: text) -> text {
  run "cat {tool_dir}/prompts/{name}"
}

code check-update(state_dir: text, tool_dir: text, draft: UpdateDraft) -> Verdict {
  run "node {tool_dir}/scripts/verify-draft.mjs --kind update --state-dir {state_dir} --draft {draft}"
}

code check-digest(state_dir: text, tool_dir: text, digest: text) -> Verdict {
  run "node {tool_dir}/scripts/verify-draft.mjs --kind digest --state-dir {state_dir} --draft {digest}"
}

code apply-update(state_dir: text, site_dir: text, tool_dir: text, update: UpdateDraft) -> text {
  run "node {tool_dir}/scripts/apply-update.mjs --state-dir {state_dir} --site-dir {site_dir} --update {update}"
}

code write-digest(state_dir: text, tool_dir: text, digest: text) -> text {
  run "node {tool_dir}/scripts/write-digest.mjs --state-dir {state_dir} --digest {digest}"
}

code record-publish(state_dir: text, site_dir: text, tool_dir: text) -> text {
  run "node {tool_dir}/scripts/record-publish.mjs --state-dir {state_dir} --site-dir {site_dir}"
}

flow finalize-update(state_dir: text, tool_dir: text, context: ContextPack, style: text, draft: UpdateDraft) -> UpdateDraft {
  verdict = check-update(state_dir, tool_dir, draft)
  if verdict.ok {
    return draft
  }
  print "update_violations={verdict.violations}"
  repaired = ask @prompts/update-repair.md with writer -> UpdateDraft
  recheck = check-update(state_dir, tool_dir, repaired)
  if not recheck.ok {
    print "update_violations_after_repair={recheck.violations}"
    fail "update failed verification after repair"
  }
  return repaired
}

flow finalize-digest(state_dir: text, tool_dir: text, context: ContextPack, style: text, update: UpdateDraft, digest: text) -> text {
  verdict = check-digest(state_dir, tool_dir, digest)
  if verdict.ok {
    return digest
  }
  print "digest_violations={verdict.violations}"
  repaired = ask @prompts/digest-repair.md with writer -> text
  recheck = check-digest(state_dir, tool_dir, repaired)
  if not recheck.ok {
    print "digest_violations_after_repair={recheck.violations}"
    fail "digest failed verification after repair"
  }
  return repaired
}

flow publish-site(state_dir: text, site_dir: text, tool_dir: text, namespace_id: text, publish_kv: bool, deploy_site: bool) {
  context = prepare-context(state_dir, site_dir, tool_dir)
  style = read-prompt(tool_dir, "style.md")
  print "context=prepared"

  draft = ask @prompts/update.md with writer -> UpdateDraft
  update = finalize-update(state_dir, tool_dir, context, style, draft)
  print "update={update.title}"

  applied = apply-update(state_dir, site_dir, tool_dir, update)
  print "update_applied={applied}"

  raw_digest = ask @prompts/digest.md with writer -> text
  digest = finalize-digest(state_dir, tool_dir, context, style, update, raw_digest)
  written = write-digest(state_dir, tool_dir, digest)
  print "digest_written={written}"

  if publish_kv {
    latest = run "node {tool_dir}/scripts/wrangler.mjs kv key put progress/latest --namespace-id {namespace_id} --path {state_dir}/public/progress.json --remote" -> text
    print "kv_latest={latest}"
    events = run "node {tool_dir}/scripts/wrangler.mjs kv key put progress/events --namespace-id {namespace_id} --path {state_dir}/public/events.json --remote" -> text
    print "kv_events={events}"
    digest_published = run "node {tool_dir}/scripts/wrangler.mjs kv key put progress/digest --namespace-id {namespace_id} --path {state_dir}/public/digest.md --remote" -> text
    print "kv_digest={digest_published}"
  } else {
    print "kv_publish=skipped"
  }

  if deploy_site {
    built = run "npm --prefix {site_dir} run build" -> text
    print "site_build={built}"
    deployed = run "node {tool_dir}/scripts/wrangler.mjs deploy" -> text
    print "site_deployed={deployed}"
  } else {
    print "site_deploy=skipped"
  }

  if publish_kv or deploy_site {
    recorded = record-publish(state_dir, site_dir, tool_dir)
    print "ledger_recorded={recorded}"
  } else {
    print "ledger=skipped"
  }
}

flow main() {
  publish-site(state_dir, site_dir, tool_dir, namespace_id, publish_kv, deploy_site)
}

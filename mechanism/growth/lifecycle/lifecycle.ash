#!/usr/bin/env ash
input state_dir: text = "organisms/target/state"
input seed_dir: text = "seeds/flora"

use "../implementation/implement.ash"
use "../refinement/refine.ash"

type GrowthAction = "probe" | "run" | "lignify" | "abscise" | "propose" | "wait"

interface DecisionView {
  action: GrowthAction
  reason: text
  shootId: text
  candidateId: text
  proposalId: text
  proposalKind: text
  proposalImplementation: text
  proposalPlatform: text
}

interface ActionResult {
  action: GrowthAction
  ok: bool
  status: text
  shootId: text
  candidateId: text
  moduleId: text
  reason: text
}

interface LeaseView {
  ok: bool
  leaseId: text
  detail: text
}

interface EvaluationView {
  shootId: text
  score: number
  runs: number
  findings: text[]
}

interface Thresholds {
  lignify: number
  abscise: number
  minRuns: number
}

interface VerificationResult {
  ok: bool
  passed: bool
  error: text
}

code read-decision(state_dir: text) -> DecisionView {
  run "node mechanism/growth/lifecycle/actions/read-decision.mjs --state-dir {state_dir}"
}

code lease-action(state_dir: text, seed_dir: text, action: text) -> LeaseView {
  run "node mechanism/growth/lifecycle/actions/lease.mjs --state-dir {state_dir} --seed-dir {seed_dir} --action {action}"
}

code create-human-task(state_dir: text, seed_dir: text) -> ActionResult {
  run "node mechanism/growth/human/create.mjs --state-dir {state_dir} --seed-dir {seed_dir}"
}

code verify-capability(state_dir: text, seed_dir: text, shoot_id: text) -> VerificationResult {
  run "node mechanism/growth/refinement/verify.mjs --state-dir {state_dir} --seed-dir {seed_dir} --shoot-id {shoot_id}"
}

code wait-action(state_dir: text, seed_dir: text, reason: text) -> ActionResult {
  run "node mechanism/growth/lifecycle/actions/wait.mjs --state-dir {state_dir} --seed-dir {seed_dir} --reason {reason}"
}

code probe-candidate(state_dir: text, seed_dir: text, candidate_id: text) -> ActionResult {
  run "node mechanism/growth/lifecycle/actions/probe-candidate.mjs --state-dir {state_dir} --seed-dir {seed_dir} --candidate-id {candidate_id}"
}

code run-candidate(state_dir: text, seed_dir: text, shoot_id: text) -> ActionResult {
  run "node mechanism/growth/lifecycle/actions/run-candidate.mjs --state-dir {state_dir} --seed-dir {seed_dir} --shoot-id {shoot_id}"
}

code evaluate-shoot(state_dir: text, seed_dir: text, shoot_id: text) -> EvaluationView {
  run "node mechanism/growth/lifecycle/actions/evaluate-shoot.mjs --state-dir {state_dir} --seed-dir {seed_dir} --shoot-id {shoot_id}"
}

code read-thresholds(seed_dir: text) -> Thresholds {
  run "node mechanism/growth/lifecycle/actions/read-thresholds.mjs --seed-dir {seed_dir}"
}

code lignify-action(state_dir: text, seed_dir: text, shoot_id: text) -> ActionResult {
  run "node mechanism/growth/lifecycle/actions/lignify.mjs --state-dir {state_dir} --seed-dir {seed_dir} --shoot-id {shoot_id}"
}

code abscise-action(state_dir: text, seed_dir: text, shoot_id: text, reason: text) -> ActionResult {
  run "node mechanism/growth/lifecycle/actions/abscise.mjs --state-dir {state_dir} --seed-dir {seed_dir} --shoot-id {shoot_id} --reason {reason}"
}

flow run-probe(state_dir: text, seed_dir: text, decision: DecisionView) -> ActionResult {
  lease = lease-action(state_dir, seed_dir, "probe")
  if not lease.ok: return wait-action(state_dir, seed_dir, "budget-denied")
  return probe-candidate(state_dir, seed_dir, decision.candidateId)
}

flow run-existing(state_dir: text, seed_dir: text, decision: DecisionView) -> ActionResult {
  lease = lease-action(state_dir, seed_dir, "run")
  if not lease.ok: return wait-action(state_dir, seed_dir, "budget-denied")
  return run-candidate(state_dir, seed_dir, decision.shootId)
}

flow run-lignify(state_dir: text, seed_dir: text, decision: DecisionView) -> ActionResult {
  lease = lease-action(state_dir, seed_dir, "lignify")
  if not lease.ok: return wait-action(state_dir, seed_dir, "budget-denied")
  return lignify-action(state_dir, seed_dir, decision.shootId)
}

flow run-abscise(state_dir: text, seed_dir: text, decision: DecisionView) -> ActionResult {
  lease = lease-action(state_dir, seed_dir, "abscise")
  if not lease.ok: return wait-action(state_dir, seed_dir, "budget-denied")
  return abscise-action(state_dir, seed_dir, decision.shootId, decision.reason)
}

flow run-proposal(state_dir: text, seed_dir: text) -> ActionResult {
  lease = lease-action(state_dir, seed_dir, "propose")
  if not lease.ok: return wait-action(state_dir, seed_dir, "budget-denied")
  decision = read-decision(state_dir)
  refined = refine(state_dir, seed_dir)
  if not refined.ok {
    return { action: "propose", ok: false, status: "refinement_failed", shootId: "", candidateId: "", moduleId: "", reason: refined.error }
  }
  if not refined.feasible {
    return { action: "propose", ok: false, status: "refinement_rejected", shootId: "", candidateId: "", moduleId: "", reason: refined.error }
  }
  if decision.proposalImplementation is "human" {
    created = create-human-task(state_dir, seed_dir)
    if not created.ok { return created }
    verified-human = verify-capability(state_dir, seed_dir, created.shootId)
    if not verified-human.ok {
      pruned-human = abscise-action(state_dir, seed_dir, created.shootId, verified-human.error)
      return { action: "propose", ok: false, status: pruned-human.status, shootId: pruned-human.shootId, candidateId: pruned-human.candidateId, moduleId: "", reason: pruned-human.reason }
    }
    return created
  } else {
    impl = implement(state_dir, seed_dir, refined.specFile)
    if not impl.ok:
      return { action: "propose", ok: false, status: "implementation_failed", shootId: "", candidateId: "", moduleId: "", reason: impl.error }
    shoot = probe-candidate(state_dir, seed_dir, impl.candidateId)
    if not shoot.ok {
      pruned-failed = abscise-action(state_dir, seed_dir, shoot.shootId, "implemented candidate run failed")
      return { action: "propose", ok: false, status: pruned-failed.status, shootId: pruned-failed.shootId, candidateId: pruned-failed.candidateId, moduleId: "", reason: pruned-failed.reason }
    }
    verified = verify-capability(state_dir, seed_dir, shoot.shootId)
    if not verified.ok {
      pruned-verify = abscise-action(state_dir, seed_dir, shoot.shootId, verified.error)
      return { action: "propose", ok: false, status: pruned-verify.status, shootId: pruned-verify.shootId, candidateId: pruned-verify.candidateId, moduleId: "", reason: pruned-verify.reason }
    }
    evaluation = evaluate-shoot(state_dir, seed_dir, shoot.shootId)
    thresholds = read-thresholds(seed_dir)
    if evaluation.score >= thresholds.lignify and evaluation.runs >= thresholds.minRuns {
      grown = lignify-action(state_dir, seed_dir, shoot.shootId)
      return { action: "propose", ok: true, status: grown.status, shootId: grown.shootId, candidateId: grown.candidateId, moduleId: grown.moduleId, reason: "" }
    } else if evaluation.score <= thresholds.abscise {
      pruned = abscise-action(state_dir, seed_dir, shoot.shootId, "score <= abscise threshold")
      return { action: "propose", ok: true, status: pruned.status, shootId: pruned.shootId, candidateId: pruned.candidateId, moduleId: "", reason: pruned.reason }
    } else {
      return { action: "propose", ok: true, status: "tender_shoot", shootId: shoot.shootId, candidateId: shoot.candidateId, moduleId: "", reason: "" }
    }
  }
}

flow main() -> ActionResult {
  decision = read-decision(state_dir)
  when decision.action {
    "probe": return run-probe(state_dir, seed_dir, decision)
    "run": return run-existing(state_dir, seed_dir, decision)
    "lignify": return run-lignify(state_dir, seed_dir, decision)
    "abscise": return run-abscise(state_dir, seed_dir, decision)
    "propose": return run-proposal(state_dir, seed_dir)
    "wait": return wait-action(state_dir, seed_dir, decision.reason)
  }
}

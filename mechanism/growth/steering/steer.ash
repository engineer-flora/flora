#!/usr/bin/env ash
input state_dir: text = "organisms/target/state"
input seed_dir: text = "seeds/flora"

interface InspectView {
  active: bool
  shootId: text
  score: number
  runs: number
  candidateCount: number
  firstCandidateId: text
  mode: text
  lignify: number
  abscise: number
  minRuns: number
}

interface UnitChoice {
  accepted: bool
  source: text
  action: text
  candidateId: text
  proposalId: text
  reason: text
  expectedValue: text
  confidence: number
  metaFile: text
}

code verify-steering-genotype(state_dir: text, seed_dir: text) -> text {
  run "node mechanism/runtime/kernel.mjs verify-genotype --state-dir {state_dir} --seed-dir {seed_dir}"
}

code inspect-state(state_dir: text, seed_dir: text) -> InspectView {
  run "node mechanism/growth/steering/actions/inspect.mjs --state-dir {state_dir} --seed-dir {seed_dir}"
}

code run-steering-unit(state_dir: text, seed_dir: text, coded_action: text, coded_candidate_id: text, coded_reason: text, allowed_actions: text) -> UnitChoice {
  run "node mechanism/growth/steering/actions/unit-run.mjs --state-dir {state_dir} --seed-dir {seed_dir} --coded-action {coded_action} --coded-candidate-id {coded_candidate_id} --coded-reason {coded_reason} --allowed-actions {allowed_actions}"
}

code write-decision(state_dir: text, seed_dir: text, action: text, reason: text, shoot_id: text, candidate_id: text, expected_value: text, confidence: number, mode: text, source: text, meta_file: text, skipped_llm: text) -> text {
  run "node mechanism/growth/steering/actions/write-decision.mjs --state-dir {state_dir} --seed-dir {seed_dir} --action {action} --reason {reason} --shoot-id {shoot_id} --candidate-id {candidate_id} --expected-value {expected_value} --confidence {confidence} --mode {mode} --source {source} --meta-file {meta_file} --skipped-llm {skipped_llm}"
}

flow main() -> text {
  verify-steering-genotype(state_dir, seed_dir)
  info = inspect-state(state_dir, seed_dir)
  if info.active {
    if info.score >= info.lignify and info.runs >= info.minRuns {
      if info.mode is "coded" {
        return write-decision(state_dir, seed_dir, "lignify", "score {info.score} >= lignify threshold {info.lignify} with {info.runs} run(s)", info.shootId, "", "", 0, info.mode, "coded", "", "")
      } else {
        return write-decision(state_dir, seed_dir, "lignify", "score {info.score} >= lignify threshold {info.lignify} with {info.runs} run(s)", info.shootId, "", "", 0, info.mode, "coded", "", "single_fixed_move")
      }
    } else if info.score <= info.abscise {
      if info.mode is "coded" {
        return write-decision(state_dir, seed_dir, "abscise", "score {info.score} <= abscise threshold {info.abscise}", info.shootId, "", "", 0, info.mode, "coded", "", "")
      } else {
        return write-decision(state_dir, seed_dir, "abscise", "score {info.score} <= abscise threshold {info.abscise}", info.shootId, "", "", 0, info.mode, "coded", "", "single_fixed_move")
      }
    } else {
      if info.mode is "coded" {
        return write-decision(state_dir, seed_dir, "run", "score {info.score} needs more validation", info.shootId, "", "", 0, info.mode, "coded", "", "")
      } else {
        choice = run-steering-unit(state_dir, seed_dir, "run", "", "score {info.score} needs more validation", "run,abscise")
        if choice.accepted {
          return write-decision(state_dir, seed_dir, choice.action, choice.reason, info.shootId, choice.candidateId, choice.expectedValue, choice.confidence, info.mode, choice.source, choice.metaFile, "")
        } else {
          return write-decision(state_dir, seed_dir, "run", "score {info.score} needs more validation", info.shootId, "", "", 0, info.mode, choice.source, choice.metaFile, "")
        }
      }
    }
  } else if info.candidateCount > 0 {
    reason = "no active shoot; probe candidate {info.firstCandidateId}"
    if info.candidateCount > 1 and info.mode is not "coded" {
      choice = run-steering-unit(state_dir, seed_dir, "probe", info.firstCandidateId, reason, "probe")
      if choice.accepted {
        return write-decision(state_dir, seed_dir, "probe", choice.reason, "", choice.candidateId, choice.expectedValue, choice.confidence, info.mode, choice.source, choice.metaFile, "")
      } else {
        return write-decision(state_dir, seed_dir, "probe", reason, "", info.firstCandidateId, "", 0, info.mode, choice.source, choice.metaFile, "")
      }
    } else {
      if info.mode is "coded" {
        return write-decision(state_dir, seed_dir, "probe", reason, "", info.firstCandidateId, "", 0, info.mode, "coded", "", "")
      } else {
        return write-decision(state_dir, seed_dir, "probe", reason, "", info.firstCandidateId, "", 0, info.mode, "coded", "", "single_fixed_move")
      }
    }
  } else {
    reason = "no active shoot and no unexhausted candidates; propose next shoot"
    if info.mode is "coded" {
      return write-decision(state_dir, seed_dir, "wait", reason, "", "", "", 0, info.mode, "coded", "", "")
    } else {
      choice = run-steering-unit(state_dir, seed_dir, "wait", "", reason, "propose")
      if choice.accepted {
        return write-decision(state_dir, seed_dir, choice.action, choice.reason, "", "", choice.expectedValue, choice.confidence, info.mode, choice.source, choice.metaFile, "")
      } else {
        return write-decision(state_dir, seed_dir, "wait", reason, "", "", "", 0, info.mode, choice.source, choice.metaFile, "")
      }
    }
  }
}

# Memory Architecture

Proposed memory design for the growth mechanism, aimed at strong agentic needs.

## Stores

- **Event log (source of truth):** append-only records of observations, actions, agent/tool results, eval outcomes, costs, and errors. Each entry carries `provenance` (source, actor, timestamp, trace/span id), `scope` (workspace / organism / agent / feature), `kind` (`observation | action | result | fact | inference | lesson`), and confidence.
- **Facts / evidence store:** derived, queryable records accepted from the event log. Only facts with provenance enter here; inferences live separately and are promoted only via a verification/filtering step.
- **Entity/relationship index:** lightweight links (project, agent, module, episode, platform, donation) for retrieval. No graph database early on.
- **Episodic summaries:** per-session/cycle digests distilled from events, pointing back to source events.
- **Procedural memory:** lessons, heuristics, failure maps, pruning thresholds — raw material compressed into Growth-Plan Seeds.
- **Agent scratchpads:** short-lived working state for active runs; discarded or summarized at cycle end.

## Lifecycle and safety

- **Write path:** agents never write facts directly. They submit candidate memories to Perception; the filter validates source/provenance and classifies fact vs inference. Conflicts are retained as competing evidence, not overwritten.
- **Salinization guard:** inferred entries are quarantined and tagged; recursive ingestion of model output as ground truth is blocked by a check on the provenance chain.
- **Recycling:** abscised modules emit lessons/summaries into procedural memory; raw events expire per retention policy while summaries and facts remain.
- **Snapshots:** releases snapshot the relevant state/memory view alongside module code; rollback restores both.

## Context assembly (for agents)

- A **Context Builder** selects facts, recent events, summaries, and task-relevant procedural memory by scope, relevance, recency, and importance, under a token budget.
- It returns cited, provenance-tagged context and marks inferences as such, so agents can distinguish evidence from guesses.
- Per-agent and per-feature scopes are default; workspace-wide context is opt-in.

## Implementation suggestion

Start simple and inspectable: JSONL event log, SQLite tables for facts/entities, Markdown for summaries/lessons, optional embeddings later. Keep everything easy to snapshot, and add schema versioning plus a migration path early.

## Write path

```mermaid
flowchart LR
  Agent -->|candidate memory + provenance| Perception
  Action["Tool / agent / eval results"] -->|raw events| EventLog["Event log (append-only)"]
  Perception -->|filter: fact vs inference| Filter
  Filter -->|verified fact| Facts["Facts / evidence store"]
  Filter -->|inference| Quarantine["Inferences (tagged, quarantined)"]
  Filter -->|observation| EventLog
  EventLog --> Summaries["Episodic summaries"]
  EventLog --> Procedural["Procedural memory (lessons)"]
  Facts --> Index["Entity / relationship index"]
  Summaries --> Context["Context Builder"]
  Facts --> Context
  Index --> Context
  Procedural --> Context
```

## Note: Consolidation ("Dreaming")

Inspired by the idea of offline memory refinement (Anthropic's "Dreaming"): a scheduled consolidation phase, not a new store.

- **When:** during dormancy/low-light periods — low budget, idle time, between growth cycles.
- **What:** replays the event log offline, merges duplicates, writes episodic summaries, extracts lessons into procedural memory, flags contradictions, prunes stale/low-value entries, and compresses lessons toward a Growth-Plan Seed.
- **Why it fits:** the plant's night metabolism — abscission, nutrient recycling, and seed compression.
- **Guardrails:** budget-capped; runs against snapshots/reversible; outputs are proposals — inferences stay quarantined and never become facts without provenance/verification; every consolidation is diffable and auditable.

This is a later phase (a consolidation job triggered by Steering), not v0.

## Context assembly

```mermaid
flowchart TD
  Request["Agent task request"] --> Scope["Resolve scope<br/>(workspace / organism / agent / feature)"]
  Scope --> Select["Select candidates<br/>facts + recent events + summaries + procedural"]
  Select --> Rank["Rank by relevance, recency, importance, provenance"]
  Rank --> Budget["Trim to token budget"]
  Budget --> Cite["Attach citations + mark inferences"]
  Cite --> Agent["Agent context"]
```

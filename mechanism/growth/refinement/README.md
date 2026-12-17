# Refinement and Verification

**Core principle:** every designed feature must aim to deliver end-to-end value to a real recipient or feedback loop — not a toy piece, report-shaped placeholder, or dangling code artifact. If it cannot be wired end-to-end and verified, refinement marks the proposal infeasible instead of shrinking it into something harmless-looking.

Before implementation, an approved proposal is refined by opencode acting as a **product owner/scopist** (not a schema filler) into a frozen spec under `state/specs/<id>.json` (+ readable `.md`). The refinement task works through recipient, observable value, end-to-end flow, feasibility under current runners, smallest vertical slice, verifiable evidence, anti-patterns, and feedback capture before writing the spec:

- **Value first:** recipient, end-to-end flow, and why it matters.
- **Deliverable contract:** exact type, files, and integration point.
- **Verifiable acceptance:** structured checks (`artifact_exists`, `artifact_contains`, `human_task_open`) that `verify.mjs` executes deterministically.
- **Feasibility:** if end-to-end delivery cannot be implemented/verified in the current runner, refinement marks `feasible: false` and the proposal is rejected with a lesson rather than degraded into a dangling report.

Lifecycle order: `propose → refine → validate spec → implement → run → verify acceptance → evaluate → lignify/abscise`.

Root and ops growth require real end-to-end integrations (connector sensing or operational wiring); report-only artifacts are rejected for those arenas.

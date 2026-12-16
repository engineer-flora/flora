# Technical Architecture

High-level layering for the Digital Flora workspace. Division of responsibility, not implementation detail. See `growth-mechanism.md` for component interaction diagrams and flows.

## Layers

- **Ash (`ash-next`) — orchestration shell.** Runs the growth cycle: sequences steps, invokes agents and coded evaluators, applies `within`/retry/fallback/`eval` contracts, emits telemetry, and supports flow checkpoint/resume. Focused on orchestration, not containment or memory.
- **Kernel (`mechanism/runtime`) — bounds and substrate.** Owned outside Ash: sandboxing (filesystem/network/process isolation), token/energy budget accounting and cutoffs, module release/rollback, and state snapshots.
- **Growth (`mechanism/growth`) — the cycle.** Perception, steering, lifecycle (shoot → lignify → abscise/recycle), and runners that call Ash/evaluators. Uses seed evaluators to judge and regulate growth.
- **Seed (`seeds/<name>`) — genotype.** Declarative intent (vision, ideas, fitness/budgets) plus coded evaluators (shell scripts or other logic invoked by Ash) and assets. Static, read-only input to the mechanism.
- **Organism (`organisms/<name>`) — what was grown.** Grown agents, modules, storytelling outputs, publishing surfaces, and finance operations. Social platforms are environment/substrate, not the organism.

## Open Design Area: State, Memory, Context

Ash persists flow bindings and checkpoints only. The following remain to be designed as a separate concern (likely its own `mechanism/` layer):

- **State:** per-agent and per-feature stores; workspace-wide state kept outside organisms.
- **Memory:** durable facts, evidence, and history with fact/inference filtering.
- **Context:** how selected state/memory is assembled and provided to agents when needed.

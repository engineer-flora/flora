# Growth Mechanism: Interactions and Flows

High-level Mermaid views of how the mechanism, seed, kernel, organism, and environment interact.

## Component interaction

```mermaid
flowchart LR
  Seed["Seed<br/>(intent + evaluators)"] --> Steering
  Environment["Environment<br/>(host, platforms, finance, sensors)"] --> Perception
  Perception -->|observations, facts| State["State / Memory / Context"]
  State --> Steering
  Steering -->|budget lease request| Kernel
  Kernel -->|grant / deny / cutoff| Steering
  Steering -->|action: probe / run / lignify / abscise / reproduce| Lifecycle
  Lifecycle --> Runner
  Runner -->|units + contracts| Ash["Ash orchestration"]
  Ash --> Sandbox
  Sandbox --> AG["Agents / CLIs"]
  Sandbox --> Eval["Seed evaluators<br/>(shell / coded logic)"]
  Sandbox --> Modules["Grown modules"]
  Kernel --> Sandbox
  Kernel <-->|snapshots, release, rollback| Organism
  Modules --> Organism
  Ash -->|telemetry| State
  Lifecycle -->|state changes| State
  State -->|events, snapshots| Progress["Public progress feed"]
  Organism -->|outputs| Environment
  Environment -->|income / tokens| Kernel
```

## One growth cycle

```mermaid
sequenceDiagram
  participant Env as Environment
  participant P as Perception
  participant S as State/Memory
  participant St as Steering
  participant K as Kernel
  participant L as Lifecycle
  participant R as Runner/Ash
  participant E as Evaluators
  participant O as Organism
  participant Pr as Progress feed

  Env->>P: raw signals
  P->>P: filter facts vs inferences
  P->>S: write observations
  S->>St: organism state + observations
  St->>E: run seed assessment
  E-->>St: scores, proposed actions
  St->>K: request budget lease
  K-->>St: grant / deny
  alt denied
    St->>Pr: record dormant / wait
  else granted
    St->>L: action (probe / run / lignify / abscise / reproduce)
    L->>R: execute shoot/module/agent
    R->>K: sandboxed resources
    R-->>L: outputs, telemetry, eval result
    L->>K: snapshot / release / rollback
    K-->>O: update organism release
    L->>S: update state + recycled lessons
    L->>Pr: append public event
  end
```

## Shoot lifecycle

```mermaid
stateDiagram-v2
  [*] --> Proposed: steering decides to probe
  Proposed --> Sandboxed: kernel grants lease
  Sandboxed --> Validating: run under contract
  Validating --> Failed: eval fails / timeout / error
  Validating --> TenderShoot: eval passes
  TenderShoot --> TenderShoot: observed in use
  TenderShoot --> Lignified: utility proven
  TenderShoot --> Abscised: unused / low yield
  Lignified --> Abscised: utility drops
  Failed --> Abscised: recycle logs
  Lignified --> Released: snapshot + release
  Abscised --> [*]: lessons recycled to memory
  Released --> [*]: module in organism
```

## Steering decision flow

```mermaid
flowchart TD
  A[Assessment + observations] --> B{Kernel budget available?}
  B -- no --> Z[Dormant / wait]
  B -- yes --> C{Seed directional tone fit?}
  C -- no --> Z
  C -- yes --> D{Organic need?}
  D -- new capability --> P[Probe: spawn tender shoot]
  D -- validate existing --> V[Run + validate]
  D -- proven utility --> L[Lignify + release]
  D -- low yield / failed --> X[Abscise + recycle]
  D -- mature + portability --> R[Compress growth-plan seed]
```

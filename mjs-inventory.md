# MJS Inventory

Generated: 2026-12-17T11:10:46.270Z

Regenerate with: `node scripts/inventory-mjs.mjs` (analysis notes live in `scripts/mjs-inventory-notes.json`).

Scope: project `.mjs` files excluding testing logic (`tests/`, `test/`, `__tests__/`, `*.test.mjs`, `*.spec.mjs`) and ignored/generated directories (`node_modules/`, `dist/`, `.astro/`, `.wrangler/`, `.flora/`, `.gh-config/`, `organisms/target/state/`, `.git/`).

Total files: 59

Total lines: 6654

## Ash replacement summary

Ash is the orchestration layer; `.mjs` remains the home for computation, parsing, filesystem/API I/O, CLI operations, configs, plugins, and shared libraries.

| Verdict | Files | Meaning |
| --- | ---: | --- |
| Keep | 43 | stay `.mjs` (computation/I/O/API/library/config); Ash orchestrates or loads it |
| Partial | 15 | core stays `.mjs`, but wrapper/glue could be simplified or split into Ash |
| Replace | 0 | thin orchestration that could become an Ash flow |
| Remove | 1 | obsolete or superseded |

No file is a clean Replace candidate today: the orchestration is already in Ash, and the remaining leaf scripts still need `.mjs` for state/file/API work. The practical cleanup is consolidating the Partial wrappers and removing the obsolete script.

### File kinds

| Kind | Files | Meaning |
| --- | ---: | --- |
| leaf action | 28 | single-purpose operation invoked by an Ash flow/runner as a leaf node |
| library | 8 | shared module imported by other `.mjs` files |
| plugin | 10 | dynamically loaded connector, evaluator, or steering unit |
| candidate script | 2 | organism candidate artifact executed by the mechanism runner |
| config | 1 | framework/build configuration file |
| CLI tool | 10 | standalone or multi-command CLI not wired as an Ash leaf node |

### Non-Keep files

- `mechanism/growth/implementation/prepare.mjs` — **Partial** — Spec checks and state writes stay mjs; handoff setup could be simplified by the Ash flow.
- `mechanism/growth/lifecycle/actions/abscise.mjs` — **Partial** — Ash already orchestrates it; could fold into a shared action dispatcher, but state writes stay mjs.
- `mechanism/growth/lifecycle/actions/evaluate-shoot.mjs` — **Partial** — Evaluator invocation could be an Ash code unit, but JSON persistence and event writes stay mjs.
- `mechanism/growth/lifecycle/actions/lease.mjs` — **Partial** — Thin leaf wrapper; could be simplified into kernel/Ash glue, but seed JSON reading stays mjs.
- `mechanism/growth/lifecycle/actions/lignify.mjs` — **Partial** — Ash already orchestrates it; could fold into a shared action dispatcher, but module/state writes stay mjs.
- `mechanism/growth/lifecycle/actions/probe-candidate.mjs` — **Partial** — Orchestration could partly be Ash, but shoot record construction and state persistence stay mjs.
- `mechanism/growth/lifecycle/actions/read-decision.mjs` — **Partial** — Simple read/projection adapter; could be absorbed at the flow boundary, but JSON read stays mjs.
- `mechanism/growth/lifecycle/actions/read-thresholds.mjs` — **Partial** — Tiny config leaf; could fold into kernel/inspect if desired; Ash cannot read JSON directly.
- `mechanism/growth/lifecycle/actions/run-candidate.mjs` — **Partial** — Thin orchestration but candidate execution and state persistence remain mjs.
- `mechanism/growth/lifecycle/actions/wait.mjs` — **Partial** — Trivial leaf; could become a kernel event command; Ash cannot write files directly.
- `mechanism/growth/refinement/prepare.mjs` — **Partial** — Mostly handoff-file glue; could be reduced or wrapped by the refinement Ash flow.
- `mechanism/growth/steering/actions/inspect.mjs` — **Partial** — Substantial aggregation overlaps evaluate-shoot; core evaluation/state checks stay mjs.
- `mechanism/growth/steering/actions/unit-run.mjs` — **Partial** — Ash ask could cover simple single-shot calls; tournament, budget, validation, and writes stay mjs.
- `mechanism/growth/steering/actions/write-decision.mjs` — **Partial** — Mostly persistence glue; could simplify wrapper, but file/event writes stay mjs.
- `organisms/target/agents/publishing/tools/publish-progress/scripts/publish-progress.mjs` — **Remove** — Superseded by the wrangler.mjs pipeline; no current Ash or script callers.
- `organisms/target/agents/social-media/scripts/reddit-agent.mjs` — **Partial** — Could split orchestration into an Ash flow later, but scraping, LLM drafting glue, and rate-limit state stay mjs.

## Files by area

### mechanism/ (32 — Keep 18, Partial 14)

| File | Kind | Lines | What it does | Ash replacement |
| --- | --- | ---: | --- | --- |
| `mechanism/growth/human/create.mjs` | leaf action | 142 | Validates a human-gated proposal and creates task, candidate, and shoot state records. | **Keep** — Policy validation plus multi-record state/file creation; nontrivial leaf operation called by Ash. |
| `mechanism/growth/human/task.mjs` | CLI tool | 136 | CLI to list or complete human tasks, parse metrics, and update shoot/candidate state. | **Keep** — Stateful CLI with JSON parsing, validation, and multi-file updates; nontrivial I/O. |
| `mechanism/growth/implementation/finalize.mjs` | leaf action | 111 | Runs safety regex checks and syntax validation on a generated candidate, records the proposal outcome. | **Keep** — Substantial static validation and artifact bookkeeping; core security gate. |
| `mechanism/growth/implementation/prepare.mjs` | leaf action | 83 | Validates the refined spec and writes the proposal record plus implementation handoff JSON. | **Partial** — Spec checks and state writes stay mjs; handoff setup could be simplified by the Ash flow. |
| `mechanism/growth/lifecycle/actions/_lib.mjs` | library | 164 | Shared library for shoot lookup, candidate spawning, module copying, lignify, and abscise transitions. | **Keep** — Core imported library with filesystem rewriting and state transition logic. |
| `mechanism/growth/lifecycle/actions/abscise.mjs` | leaf action | 26 | Thin CLI wrapper delegating shoot abscission to _lib helpers. | **Partial** — Ash already orchestrates it; could fold into a shared action dispatcher, but state writes stay mjs. |
| `mechanism/growth/lifecycle/actions/evaluate-shoot.mjs` | leaf action | 60 | Spawns the fitness evaluator, persists the evaluation record, and emits an event. | **Partial** — Evaluator invocation could be an Ash code unit, but JSON persistence and event writes stay mjs. |
| `mechanism/growth/lifecycle/actions/lease.mjs` | leaf action | 44 | Reads the action budget estimate and delegates budget leasing to the runtime kernel. | **Partial** — Thin leaf wrapper; could be simplified into kernel/Ash glue, but seed JSON reading stays mjs. |
| `mechanism/growth/lifecycle/actions/lignify.mjs` | leaf action | 25 | Thin CLI wrapper delegating shoot lignification to _lib helpers. | **Partial** — Ash already orchestrates it; could fold into a shared action dispatcher, but module/state writes stay mjs. |
| `mechanism/growth/lifecycle/actions/probe-candidate.mjs` | leaf action | 57 | Creates a shoot record for a candidate, runs it, saves state, and emits an event. | **Partial** — Orchestration could partly be Ash, but shoot record construction and state persistence stay mjs. |
| `mechanism/growth/lifecycle/actions/read-decision.mjs` | leaf action | 23 | Reads latest decision JSON and projects whitelisted action fields into a view. | **Partial** — Simple read/projection adapter; could be absorbed at the flow boundary, but JSON read stays mjs. |
| `mechanism/growth/lifecycle/actions/read-thresholds.mjs` | leaf action | 18 | Reads seed thresholds with defaults and prints lignify, abscise, minRuns values. | **Partial** — Tiny config leaf; could fold into kernel/inspect if desired; Ash cannot read JSON directly. |
| `mechanism/growth/lifecycle/actions/run-candidate.mjs` | leaf action | 29 | Loads the active shoot, runs its candidate, appends the run, saves the shoot, emits an event. | **Partial** — Thin orchestration but candidate execution and state persistence remain mjs. |
| `mechanism/growth/lifecycle/actions/wait.mjs` | leaf action | 12 | Appends a dormant event and returns a wait action result. | **Partial** — Trivial leaf; could become a kernel event command; Ash cannot write files directly. |
| `mechanism/growth/perception/collect.mjs` | leaf action | 133 | Loads connector manifest, imports connector modules, collects signals, and writes inbox. | **Keep** — Plugin loader with dynamic imports, env parsing, and connector API handling. |
| `mechanism/growth/perception/perceive.mjs` | leaf action | 103 | Normalizes signals into facts/inferences with dedupe, quarantine, and persistence. | **Keep** — Nontrivial parsing, classification, ID hashing, deduplication, and memory writes. |
| `mechanism/growth/refinement/prepare.mjs` | leaf action | 40 | Writes the refinement handoff JSON from the latest decision and seed configuration. | **Partial** — Mostly handoff-file glue; could be reduced or wrapped by the refinement Ash flow. |
| `mechanism/growth/refinement/validate-spec.mjs` | leaf action | 194 | Validates refined spec schema, feasibility, acceptance criteria, and records failure lessons. | **Keep** — Substantial schema validation and bookkeeping logic; core refinement gate. |
| `mechanism/growth/refinement/verify.mjs` | leaf action | 96 | Runs spec acceptance checks for artifacts and open human tasks against state. | **Keep** — Core verification logic with filesystem checks, path safety, and pass/fail aggregation. |
| `mechanism/growth/runners/local/run-shoot.mjs` | CLI tool | 68 | Runs a candidate subprocess with timeout and detects seed or mechanism tampering. | **Keep** — Sandboxed execution and genotype hash-diff integrity checks require the Node runtime. |
| `mechanism/growth/runners/progress.mjs` | leaf action | 110 | Aggregates events, memory, shoots, modules, proposals, and tasks into a progress summary. | **Keep** — Data aggregation across many state files; legitimate computation/data operation. |
| `mechanism/growth/steering/actions/arena.mjs` | library | 96 | Computes arena deficits, leading arena, signals, and guidance from seed and state. | **Keep** — Imported computation library for arena scoring and guidance generation. |
| `mechanism/growth/steering/actions/inspect.mjs` | leaf action | 106 | Verifies genotype, evaluates active shoot, and summarizes steering state and candidates. | **Partial** — Substantial aggregation overlaps evaluate-shoot; core evaluation/state checks stay mjs. |
| `mechanism/growth/steering/actions/unit-run.mjs` | leaf action | 481 | Builds steering prompts, leases budget, runs an LLM unit, validates the choice, writes metadata. | **Partial** — Ash ask could cover simple single-shot calls; tournament, budget, validation, and writes stay mjs. |
| `mechanism/growth/steering/actions/write-decision.mjs` | leaf action | 85 | Assembles the decision record from arguments and metadata, persists latest decision and event. | **Partial** — Mostly persistence glue; could simplify wrapper, but file/event writes stay mjs. |
| `mechanism/growth/steering/units/index.mjs` | library | 15 | Steering unit registry mapping names to llm and tournament implementations. | **Keep** — Imported plugin registry module; not an executable flow candidate. |
| `mechanism/growth/steering/units/llm.mjs` | plugin | 31 | LLM steering unit resolving config, calling completeJson, and normalizing usage. | **Keep** — Imported adapter around LLM config, API call, and usage accounting. |
| `mechanism/growth/steering/units/tournament.mjs` | plugin | 211 | Runs multiple proposer LLM calls, judges candidates, validates choices, aggregates usage. | **Keep** — Substantial multi-call tournament computation and validation logic. |
| `mechanism/runtime/kernel.mjs` | CLI tool | 263 | CLI kernel for budget lease/settle, snapshots, rollback, and genotype lock/verify. | **Keep** — Stateful runtime CLI with crypto, budget math, and filesystem snapshot logic. |
| `mechanism/runtime/lib/genotype.mjs` | library | 80 | Hashes seed directory trees and manages genotype lock verification. | **Keep** — Core integrity library using crypto, recursive traversal, and hash comparison. |
| `mechanism/runtime/lib/llm.mjs` | library | 143 | Loads env, resolves LLM profiles, calls the chat API with retries, normalizes token usage. | **Keep** — API client library with retry, parsing, and usage accounting. |
| `mechanism/runtime/lib/store.mjs` | library | 147 | Shared state utilities for paths, arg parsing, JSON/JSONL IO, events, and shoot queries. | **Keep** — Foundational data/filesystem library imported by nearly all mechanism modules. |

### organisms/ (25 — Keep 23, Partial 1, Remove 1)

| File | Kind | Lines | What it does | Ash replacement |
| --- | --- | ---: | --- | --- |
| `organisms/target/agents/publishing/email/scripts/browser.mjs` | CLI tool | 77 | Playwright CDP browser CLI for goto, fill, type, click, eval, and screenshots. | **Keep** — Browser automation API and DOM inspection logic; Ash can orchestrate it as a leaf. |
| `organisms/target/agents/publishing/email/scripts/register.mjs` | CLI tool | 377 | Interactive signup helper polls Cloudflare KV email, extracts codes/links, tracks platform state. | **Keep** — Nontrivial KV API, email parsing, state persistence, and interactive terminal flow. |
| `organisms/target/agents/publishing/tools/publish-progress/scripts/apply-update.mjs` | leaf action | 104 | Validates an update draft and merges it into the website updates.json file. | **Keep** — Schema validation, argument parsing, and filesystem JSON persistence; called as a leaf by Ash. |
| `organisms/target/agents/publishing/tools/publish-progress/scripts/prepare-publish.mjs` | leaf action | 537 | Builds the editorial context pack with normalized facts, deltas, gaps, lessons, and previous update. | **Keep** — Large data normalization, deduplication, rendering, and filesystem logic; core publishing computation. |
| `organisms/target/agents/publishing/tools/publish-progress/scripts/publish-progress.mjs` | leaf action | 149 | Legacy Cloudflare REST KV publisher for progress/latest, progress/events, and progress/digest. | **Remove** — Superseded by the wrangler.mjs pipeline; no current Ash or script callers. |
| `organisms/target/agents/publishing/tools/publish-progress/scripts/record-publish.mjs` | leaf action | 104 | Aggregates state, facts, modules, proposals, and updates into the publish-state ledger JSON. | **Keep** — Filesystem reads and cross-state aggregation producing the publication ledger; leaf called by Ash. |
| `organisms/target/agents/publishing/tools/publish-progress/scripts/verify-draft.mjs` | leaf action | 192 | Verifies update and digest drafts for schema, grounding, citations, length, and banned style. | **Keep** — Regex parsing, grounding checks, and validation logic are nontrivial computation; Ash invokes it. |
| `organisms/target/agents/publishing/tools/publish-progress/scripts/wrangler.mjs` | leaf action | 78 | Wrapper spawning wrangler with loaded .env credentials and caller-relative path resolution. | **Keep** — CLI environment/config wrapper around the external wrangler binary; Ash invokes it as a leaf. |
| `organisms/target/agents/publishing/tools/publish-progress/scripts/write-digest.mjs` | leaf action | 36 | Validates digest markdown and writes it to the public digest file. | **Keep** — Filesystem write and validation leaf; Ash cannot perform file I/O directly. |
| `organisms/target/agents/publishing/website/astro.config.mjs` | config | 10 | Astro static site configuration with custom domain and Tailwind Vite plugin. | **Keep** — Framework build config plugin; must remain JavaScript for Astro tooling. |
| `organisms/target/agents/social-media/scripts/bluesky.mjs` | CLI tool | 210 | Bluesky API CLI for posting threads, uploading images, deleting, and listing posts. | **Keep** — AT Protocol API calls, thread parsing, image upload, and grapheme validation logic. |
| `organisms/target/agents/social-media/scripts/lib.mjs` | library | 96 | Shared social-media library for args, env loading, frontmatter parsing, and grapheme counting. | **Keep** — Reusable parsing and setup library imported by multiple social scripts. |
| `organisms/target/agents/social-media/scripts/linkedin.mjs` | CLI tool | 63 | Playwright CDP script posting text to LinkedIn through browser automation. | **Keep** — Browser automation with selectors, keyboard input, and session handling; nontrivial API logic. |
| `organisms/target/agents/social-media/scripts/llm.mjs` | library | 91 | Resolves LLM profiles from env and provides retrying JSON completion calls. | **Keep** — Reusable library handling env selection, HTTP retries, and response parsing; shared by scripts. |
| `organisms/target/agents/social-media/scripts/medium.mjs` | CLI tool | 120 | Playwright CDP publisher parsing markdown drafts and posting to Medium with tags. | **Keep** — Markdown block planning, browser automation, and Medium editor interaction logic. |
| `organisms/target/agents/social-media/scripts/reddit-agent.mjs` | CLI tool | 259 | Browser agent scans subreddit, LLM drafts comments, enforces caps, optionally posts. | **Partial** — Could split orchestration into an Ash flow later, but scraping, LLM drafting glue, and rate-limit state stay mjs. |
| `organisms/target/candidates/fact-digest.mjs` | candidate script | 43 | Reads accepted facts and writes a markdown fact digest output file. | **Keep** — Candidate module performing state reads and filesystem output; invoked by the mechanism as a module. |
| `organisms/target/candidates/public-digest.mjs` | candidate script | 62 | Filters public-tagged facts and writes a curated public markdown digest. | **Keep** — Tag filtering and state/filesystem output logic inside a candidate module. |
| `organisms/target/connectors/bluesky.mjs` | plugin | 105 | Collects Bluesky profile metrics and per-post engagement via the public AT Protocol API. | **Keep** — HTTP API fetching and feed aggregation logic loaded by the perception connector runner. |
| `organisms/target/connectors/donations.mjs` | plugin | 47 | Fetches the public donation feed and emits formatted totals and recent supporter signals. | **Keep** — External API call, currency formatting, and signal construction logic. |
| `organisms/target/connectors/human.mjs` | plugin | 60 | Reads completed human task files and emits provenance-tagged result signals. | **Keep** — Filesystem scanning, JSON parsing, and signal construction for task state. |
| `organisms/target/connectors/medium.mjs` | plugin | 47 | Fetches the Medium RSS feed and parses story titles into perception signals. | **Keep** — HTTP fetch and XML regex parsing logic for connector signals. |
| `organisms/target/connectors/reddit.mjs` | plugin | 21 | Fetches Reddit public profile JSON and emits karma profile signals. | **Keep** — API connector implementation; currently disabled in the manifest but not obsolete code. |
| `organisms/target/connectors/stripe.mjs` | plugin | 93 | Collects Stripe account, balance, and recent charges with money formatting. | **Keep** — Stripe API calls, aggregation, secret handling, and currency formatting logic. |
| `organisms/target/connectors/youtube.mjs` | plugin | 50 | Fetches the YouTube channel RSS feed and parses uploaded video titles into signals. | **Keep** — HTTP fetch and XML parsing logic for perception connector signals. |

### scripts/ (1 — Keep 1)

| File | Kind | Lines | What it does | Ash replacement |
| --- | --- | ---: | --- | --- |
| `scripts/inventory-mjs.mjs` | CLI tool | 215 | Walks the repo for non-test .mjs files, annotates them from this notes file, writes the markdown inventory. | **Keep** — Filesystem traversal, parsing, and report generation CLI; Ash lacks computation/mutable state. |

### seeds/ (1 — Keep 1)

| File | Kind | Lines | What it does | Ash replacement |
| --- | --- | ---: | --- | --- |
| `seeds/flora/evaluators/fitness.mjs` | plugin | 76 | Reads state facts/inferences/shoots, computes weighted fitness score and metrics JSON. | **Keep** — Seed evaluator plugin with scoring computation invoked by Ash actions; must remain callable .mjs. |

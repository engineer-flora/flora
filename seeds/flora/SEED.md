# Flora Seed Decision Note

> Take a beam of light, root in a span of soil, grow toward the host's flourishing; stand firm when lignifying, let go cleanly when shedding leaves.

This note turns the vision in `vision.md` into a bounded seed: what the organism works on, who receives it, where the organism ends and its habitat begins, and how we will know whether growth is real.

## 1. Thesis: the target loop

> **Core principle:** every designed feature must aim to deliver end-to-end value to a real recipient or feedback loop — not a toy piece, report-shaped placeholder, or dangling code artifact. If it cannot be wired end-to-end and verified, do not grow it.


The `flora` seed grows a **public, self-operating digital organism**: one that metabolizes real-world signals, publishes what it learns, invites support, and reports its own growth in the open.

The first bounded loop is:

> **Observe → Steer → Grow/Publish → Measure → Fund → Observe**

Concretely, one observed cycle:

1. Collect live signals from the organism's habitat: Stripe/donations, Bluesky, Medium, YouTube, host feedback.
2. Filter facts from inferences and record provenance.
3. Evaluate current shoots/modules against the seed's directional tone.
4. Spend a bounded budget lease to probe, validate, lignify, prune, or sleep.
5. Publish a public artifact when there is something true to say: progress feed, digest, story, or post.
6. Measure the response and feed it back as nutrients.

The loop is not "build features for their own sake." A shoot that produces no external value, no reusable lesson, and no clearer signal is compost.

## 1a. Sunlight: what powers the cycle

Sunlight is not a metaphor left vague. For this seed it is **bounded compute, API tokens, and host attention** — the energy that turns an observation into an action.

- **Unit of account:** one *AI credit* is a rough token equivalent (~1,000 tokens). Estimates are deliberately rough during the experimental phase and can be refined as providers expose usage.
- **Accounting:** LLM steering reserves an estimate and settles to actual token usage when the provider reports it; coded actions use rough per-action estimates (`probe`/`run` 2 credits, `lignify`/`abscise` 0); `wait` and dormancy cost zero.
- **Funding:** donations through Stripe/Ko-fi, YouTube income, and host-provided compute/attention. External funding motivates generosity; it does not remove the ceiling.
- **Phase posture:** experimental and externally funded, so the default ceiling is deliberately generous (5000 AI credits) and the accounting stays simple.
- **Key control point:** the kernel lease/settle gate (`kernel.mjs lease`, `kernel.mjs settle`) with an append-only ledger and hard limit. If a lease cannot be granted, the cycle becomes dormant or falls back to coded steering rather than overspending.

## 1b. Root motivators: why grow at all

Evaluators judge whether a growth is good enough. Motivators say what pulls growth forward in the first place. They live in `seed.json` alongside the directional tone:

| Motivator | Drive | Measurable pull |
| --- | --- | --- |
| **Host flourishing** | Grow capabilities that help the host and the public initiative | Host feedback and accepted `host-feedback` facts |
| **External response** | Root toward work real people respond to and use | Donations, engagement, story/video response |
| **Nutrient hunger** | Seek clearer, better-provenanced data before growing structure | Fact coverage, confidence, connector health, open questions |
| **Symbiotic reciprocity** | Direct energy toward what nourishes the ecosystem that hosts and funds it | Income against spend, supporter growth, corrections |
| **Pruning wisdom** | Let failed shoots teach, then make room for the next probe | Recycled lessons, abscised shoots, evaluator findings |

### Growth arenas

Growth is split into three arenas so steering does not collapse into “write another digest”:

| Arena | Role | Prefer | Primary signals |
| --- | --- | --- | --- |
| **Root** | Nutrient seeking: expand sensing, connectors, provenance, feedback capture | connectors, agents | fact coverage, confidence, connector health, unresolved questions |
| **Leaf** | Sunlight seeking: convert capabilities/facts into reach, value, and donations | agents, human only for human-gated platforms | published artifacts, engagement, donations, supporters |
| **Ops** | Dynamic upkeep: regularly repeated, low-cognition operations (scheduling, publishing, backups, health checks, human task queues) | deterministic **code** | reliability, failures prevented, manual steps removed, stale state |

Arena weights, deficit thresholds, and current deficits are passed to steering. Ops is intentionally broad and dynamic: if a task repeats regularly and needs limited cognition, it is a candidate for coded operational growth rather than another LLM agent.

### Human interface and feedback cycle

Platforms that are hostile to automation (LinkedIn, Reddit, YouTube, etc.) use a **human task** instead of brittle browser robots. A proposal may set `implementation: "human"` only for platforms in `human_policy.human_gated_platforms`; API-capable work must use connectors or agents.

Human tasks live in `state/tasks/` and are completed with the returned permalink plus response metrics (likes, dislikes, comments, views, followers). Completed tasks feed back through the human connector as provenance-tagged facts, so published posts and videos become new sensors: engagement and audience response inform the next growth cycle.

Evaluators and motivators are **genotype**: gardener-owned, versioned, and locked by hash. The growing mechanism may read them and be judged by them, but it never rewrites them.

Before implementation, an approved proposal is refined into a frozen end-to-end spec with verifiable acceptance criteria. Verification is deterministic and hard-gated: a shoot that fails acceptance cannot lignify. Report-only artifacts cannot satisfy root or ops growth; those arenas require real connector sensing or operational wiring, and otherwise refinement marks the proposal infeasible instead of producing a dangling capability.

Steering is a pluggable agentic unit inside coded gates: the engine owns evaluator thresholds, allowed actions, schema validation, budget lease/settle, and fallback, while a steering unit proposes choices from allowed actions. The current unit is a tournament: several proposals are generated through different motivator lenses, validated, then ranked by a judge; a one-shot LLM unit remains available via config, and stronger models or debate agents can replace it without changing the engine. State is passed as untrusted data (never instructions). `wait` is never offered as a choice; when no candidate remains, steering proposes the next shoot instead. A `propose` decision is handed straight to growth in the same cycle: the implementation step writes the candidate into the organism store (never into the frozen seed), probes it, evaluates it, and lignifies or abscises it before the cycle closes. Single fixed moves skip the LLM entirely. If the unit is unavailable, invalid, or over budget, steering falls back to the coded policy; kernel limits and evaluator thresholds remain authoritative.

## 2. Where the organism ends

The organism is the living body grown under this seed. Its boundary must stay explicit:

| Layer | Belongs to | Examples |
| --- | --- | --- |
| **Mechanism** | Reusable physiology | `mechanism/runtime`, `mechanism/growth`, perception/steering/lifecycle, kernel budgets and snapshots |
| **Seed** | Genotype | `seeds/flora/vision.md`, this note, `seed.json`, evaluators, thresholds — frozen and locked for a generation |
| **Organism** | The grown body | prototype instance, candidate registry and source, lignified modules, publishing/studio, social agents, finance agents, outputs, audience relationship |
| **Habitat** | Environment / soil | Bluesky, Medium, YouTube, Stripe, Ko-fi, Cloudflare, email, the open web, compute and donors |

**Decision:** for the `flora` seed, operations are **organs of the organism**. Publishing is pollination, social is perception and nutrient exchange, finance is metabolism. They are not the mechanism, and the platforms they inhabit are not the body. Keep each organ modular so a future generic operations organism can be split out if it stops nourishing `flora`.

The mechanism must never import seed- or organism-specific logic. If a capability is useful to any organism, it belongs in `mechanism/`; if it serves only this seed's flourishing, it belongs in the organism or seed.

## 3. Who it is for, and how it reaches them

| Recipient | What "available" means | Surface |
| --- | --- | --- |
| **Host / gardener** | A running local instance, inspectable state, bounded spend, ability to prune and roll back | Ash flows, CLI, `state/`, snapshots, budget ledger |
| **Readers / donors / audience** | Truthful, current proof of what the organism is and does | `flora.sarl` website, `/progress`, Medium, Bluesky, YouTube, Stripe/Ko-fi pages |
| **Other gardeners** | A portable genotype and lessons they can plant elsewhere | repository, `seeds/flora/`, growth-plan seed, released modules and snapshots |

**Decision:** the organism is available when its **outputs and live state are public**, not merely when its code is committed. The website's progress surface should render the organism's real `progress.json`/API state, not a static roadmap.

## 4. What grows first

Start with one external loop and one supporting candidate:

1. **Live progress publication** — keep `state/public/progress.json` current from observed cycles and render it on the website. This is the proof surface and the organism's diary.
2. **Observed growth cycle on a schedule** — collect connectors, steer, spend a lease, publish, snapshot, repeat. This is the heartbeat.
3. **First outward-facing candidate** — `public-digest`: turns accepted, provenance-tagged facts into a truthful public digest for the website/audience, with human oversight for irreversible posts.

Candidates are phenotype, not genotype: they live in the organism's candidate store (`state/candidates/`) and are created by growth, never by editing `seed.json`. Do not grow candidates that only read the organism's own state. Every candidate must name the external recipient and the signal it expects back.

## 5. How we measure flourishing

Directional tone: *grow toward the host's flourishing and ecological symbiosis; hold boundaries, respect energy limits, root in fact.*

| Dimension | Measurable signal | Source | Initial bar |
| --- | --- | --- | --- |
| **External value** | Published artifacts and response: stories, videos, posts, engagement, donations | Connectors, platform APIs, donation feed | Every observed cycle either publishes a truthful artifact or records why silence is correct |
| **Growth quality** | Shoot evaluation score, run success rate, module reuse | `steer.mjs`, `fitness.mjs`, state | Lignify only at `score >= 0.75` with `min_runs >= 1`; abscise at `<= 0.35` |
| **Soil quality** | Accepted facts vs quarantined inferences, fact confidence, connector success | `perceive.mjs`, `collect.mjs` | Zero model inferences promoted to facts; every connector failure recorded, not papered over |
| **Energy discipline** | Units spent per cycle, remaining budget, dormancy events | Kernel ledger, `state/kernel/budget.json` | Never exceed limit; lease is 40 units; deny and sleep when the lease cannot be granted |
| **Symbiosis** | Donations/income against compute spend, host feedback, complaints | Stripe/donations connectors, host observations | No extraction without reciprocity; funding signals guide where compute goes |
| **Transparency** | Progress freshness, cycle count, public event history | `progress.json`, `events.jsonl` | Progress updated every observed cycle; public events traceable to state |

These are the seed's directional measures. `fitness.mjs` can start simple; the measures above define what future evaluators must include.

## 6. Proof window and revision rules

The first proof window is **30 days of bounded growth**. It succeeds if:

- the observed cycle has run end-to-end at least 7 times;
- the public progress surface shows live state from the running instance;
- at least one outward-facing candidate has been probed and evaluated against real response signals;
- zero unverified inferences entered the fact store;
- total spend stayed within the configured budget and dormancy worked when constrained.

Revise the seed if after one proof window there is no external response and no reusable module: narrow the target loop, change the candidate, or prune the organ. The seed is alive only if it can shed a wrong direction cleanly.

## 7. Open choices kept visible

- Whether social/publishing/finance remain organs of `flora` or later become their own organism.
- Whether the public progress surface is a Worker API, a static generated feed, or both.
- Which outward-facing candidate is the first probe: digest, publishing action, or progress narration.
- How audiences and donors are consulted without turning the organism into a growth-at-all-costs content machine.

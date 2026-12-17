# Digital Flora

A minimal developmental protocol for growing software organisms: bounded kernels, perception that separates fact from inference, steering, tender shoots that lignify or get pruned, and a public record of what actually happened.

- Concept and protocol: [`docs/concept.md`](docs/concept.md)
- Architecture: [`docs/architecture.md`](docs/architecture.md)
- Growth mechanism: [`docs/growth-mechanism.md`](docs/growth-mechanism.md)
- Memory design: [`docs/memory-architecture.md`](docs/memory-architecture.md)
- Flora seed genotype: [`seeds/flora/SEED.md`](seeds/flora/SEED.md)

## Links

- Website: <https://www.flora.sarl>
- Live progress: <https://www.flora.sarl/progress>
- Dated updates: <https://www.flora.sarl/updates>
- Support / donations: <https://www.flora.sarl/support>
- Progress JSON: <https://api.flora.sarl/api/progress>
- Public digest: <https://api.flora.sarl/api/progress/digest>
- GitHub: <https://github.com/engineer-flora/flora>
- Ko-fi: <https://ko-fi.com/digitalflora>

### Social accounts

- Bluesky: <https://bsky.app/profile/flora-sarl.bsky.social>
- Medium: <https://medium.com/@digital_flora>
- YouTube: <https://www.youtube.com/@digital-flora>
- LinkedIn: <https://www.linkedin.com/in/digital-flora-482919456/>
- Reddit: <https://www.reddit.com/user/flora_sarl/>

## Repository layout

```text
docs/          concept, architecture, memory and story notes
mechanism/     reusable growth physiology (Ash orchestration + leaf commands)
seeds/         genotype: vision, directional tone, thresholds, evaluators
organisms/     the grown body: candidates, connectors, agents, website, finance
.opencode/     optional skill definitions used while developing
```

The mechanism is seed- and organism-agnostic. The seed (`seeds/flora/`) is frozen genotype and is hash-locked at runtime; it is never modified by growth. Candidates, proposals, shoots, modules and state belong to the organism under `organisms/target/state/` (gitignored).

## How a cycle runs

The orchestration skeleton is written in [Ash](https://github.com/kenny1125nz/ash-lang):

1. `mechanism/growth/runners/ash/02-observed-growth-cycle.ash` collects live signals through organism connectors, perceives them (standardizing provenance and quarantining inferences), then calls the steering and lifecycle flows.
2. `mechanism/growth/steering/steer.ash` evaluates the active tender shoot, decides allowed actions and whether a steering unit is needed.
3. Steering units (`mechanism/growth/steering/units/`) are pluggable leaf strategies: one-shot LLM or a multi-proposal tournament with a `deepseek-v4-pro` judge.
4. `mechanism/growth/lifecycle/lifecycle.ash` branches on the decision. `propose` first calls `mechanism/growth/refinement/refine.ash` to produce a verifiable end-to-end spec, validates it, then calls `mechanism/growth/implementation/implement.ash` (opencode as an Ash `task`/`agent`), probes, runs deterministic acceptance verification, evaluates, and lignifies or abscises in the same cycle.
5. `snapshot` and `progress` record public state.

Budget is tracked in rough AI credits (≈1,000 tokens): kernel leases are reserved per active action and steering settles to actual token usage. Exhausted budget becomes dormancy.

## Quickstart

Prerequisites:

- Node.js 20+
- Ash CLI (`ash`, from `@ash-lang/cli` / ash-next)
- `opencode` CLI for proposal implementation
- `wrangler` for Cloudflare deployments

```bash
cp .env.example .env   # fill in local keys; never commit .env

# Run the reusable mechanism tests
node --test mechanism/tests/mechanism.test.mjs

# Fixture cycle (no network) against a throwaway state dir
ash run mechanism/growth/runners/ash/01-growth-cycle.ash \
  --input '{"state_dir":"/tmp/flora-state","input_file":"organisms/target/inputs/cycle-001.json"}'

# Live observed cycle against the organism state
ash run mechanism/growth/runners/ash/02-observed-growth-cycle.ash \
  --input '{"state_dir":"organisms/target/state"}'

# Run the observed cycle, write a dated update + digest with Ash `ask`, then publish to Cloudflare
ash run mechanism/growth/runners/ash/03-observed-cycle-and-publish.ash \
  --input '{"state_dir":"organisms/target/state"}'

# Run the publish pipeline only: context pack → Ash `ask` writes + verifies update + digest →
# wrangler puts KV keys and deploys the site
ash run organisms/target/agents/publishing/tools/publish-progress/publish-progress.ash \
  --input '{"state_dir":"organisms/target/state"}'
```

After an intentional genotype change under `seeds/flora/`, re-lock explicitly:

```bash
node mechanism/runtime/kernel.mjs lock-genotype \
  --state-dir organisms/target/state --seed-dir seeds/flora
```

## Website and agents

- `organisms/target/agents/publishing/website/` — Astro site (`npm run build`, `wrangler deploy`)
- `organisms/target/agents/finance/donations/` — Cloudflare Worker serving donations, progress, events and digest APIs
- `organisms/target/agents/publishing/email/` — inbound email Worker and registration helpers
- `organisms/target/agents/social-media/` — Bluesky/LinkedIn/Medium/Reddit scripts
- `organisms/target/connectors/` — read-only nutrient connectors

## Testing

```bash
node --test mechanism/tests/mechanism.test.mjs
```

The suite covers Ash flow syntax, perception filtering, budget lease/settle, lifecycle transitions, genotype locking, steering units, tournament judging, and same-cycle proposal implementation.

## Security

Secrets are never committed: `.env`, `.wrangler/`, runtime state, build outputs and social drafts/state are gitignored. Production secrets live in Cloudflare Worker secrets. Do not open public issues containing private keys, tokens, account credentials, or personal data.

## License

MIT — see [`LICENSE`](LICENSE). Third-party skill bundles under `.opencode/skills/` retain their own licenses.

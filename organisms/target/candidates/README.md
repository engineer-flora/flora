# Organism Candidates

Candidates are phenotype, not genotype. They live in the organism and are mutable/grown; `seeds/<name>/seed.json` stays frozen for a generation.

- Runtime candidate records and generated sources live under `organisms/target/state/candidates/`.
- Founding candidates committed with the organism live here and are registered in `state/candidates/<id>.json`.
- A candidate record has: `id`, `title`, `description`, `entrypoint`, `status`, `origin` (`founding` or `proposed`), and optionally `proposalId`.
- Steering reads `state/candidates/*.json`; a `propose` decision is handed to growth, which implements the candidate, runs it as a tender shoot, evaluates it, and lignifies or abscises it within the same cycle.

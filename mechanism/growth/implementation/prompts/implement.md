# Digital Flora — Implementation Task

You are the growth implementation unit of a Digital Flora organism.

First read `.flora/handoff/implementation.json`. It contains the approved proposal, steering reason, the full frozen `spec` object (including acceptance criteria), and a `paths` object with exact absolute paths:
- `paths.specFile` — the validated spec (read it)
- `paths.stateDir` — the state directory
- `paths.candidateSource` — the exact candidate source file to create
- `paths.outputDir` / `paths.outputRelative` — where artifacts belong under the state directory

Implement the specification as a self-contained Node.js ESM candidate script at `paths.candidateSource`. Do not modify any other file. Do not commit. Do not create extra files.

## Candidate contract

- Invoked as: `node <sourcePath> --state-dir <path>` (default `organisms/target/state`).
- Allowed imports: `node:fs` and `node:path` only.
- State layout under `--state-dir`: `memory/facts.jsonl` (fields: text, source, confidence, tags), `memory/inferences.jsonl`, `memory/lessons.jsonl`, `proposals/*.json`, `modules/*.json`, `public/progress.json`, `public/digest.md`, `outputs/`.
- Write the files required by the specification acceptance criteria (for artifact deliverables normally `<state-dir>/outputs/<id>.md` or `.json`).
- The specification acceptance criteria are the definition of done. Do not claim success without producing the required artifacts.
- Print one JSON line to stdout: `{{"ok":true,"output":"<path>",...}}`.
- Hard rules: no network, no `child_process`, no `eval`/`new Function`, no dynamic `import()`/`require()`, no `appendFile`; never write outside `<state-dir>`; only write under `<state-dir>/outputs/` (or `public/` when the spec requires it); never write `memory/`, `proposals/`, or `lessons/`; never modify `seeds/` or `mechanism/`; no external side effects or posting.
- Be truthful and provenance-grounded: read `facts.jsonl` at runtime and quote sources; do not invent facts. If data is insufficient, write a clear report saying so.
- If `implementation` is `code` (especially for `kind: ops`), prefer deterministic coded logic: no runtime LLM calls, idempotent, inspectable, repeatable.
- Keep it simple, deterministic, and inspectable (under ~200 lines).
- Verify with `node --check` on the new file. Do not execute it against the live state; the lifecycle runner will run it.

Write the candidate source file now.

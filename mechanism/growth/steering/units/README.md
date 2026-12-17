# Steering Units

Steering is an agentic step with a stable boundary. The Ash flow (`steer.ash`) owns the coded gates, threshold branching, fallback, and decision recording; leaf commands own state inspection, budget lease/settle, validation, and strategy execution. A steering unit only proposes choices from the allowed actions passed by the leaf `unit-run.mjs` command.

## Unit contract

```js
{
  name: string,
  async decide({
    context,         // seed + state summary used for steering
    prompt,          // { system, user } base prompt
    config,          // seed.steering config
    env,             // merged environment (secrets stay here)
    validate,        // (rawChoice) => { ok, action, candidate, proposal, ... }
    profileOverride, // args/env profile override, if any
  }) => {
    ok: boolean,
    chosen?: rawChoice,
    proposals?: [{ id, lens?, ...summary }],
    rejected?: [{ error, ... }],
    judge?: object,
    usage?: { promptTokens, completionTokens, totalTokens, calls },
    model?: string,
    profile?: string,
    error?: string,
  }
}
```

The engine validates `chosen` again before acting, so a unit can never bypass coded gates. New units (stronger single model, debate, planner/executor loop) can be added in this folder and selected via `seed.steering.mode`.

Current units:
- `llm` — one-shot structured decision.
- `tournament` — N proposers with different motivator lenses, validated, then a judge selects the best. The judge sees core principle, arena deficits, and must reject toy/report-only proposals. Configure `steering.tournament.judge_model` (currently `deepseek-v4-pro`) and `judge_max_tokens` so the judge can think before answering.

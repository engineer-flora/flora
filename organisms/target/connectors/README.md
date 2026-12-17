# Organism Connectors

Target-specific nutrient adapters. These sit in the organism (not the mechanism) and are discovered through `manifest.json` by `mechanism/growth/perception/collect.mjs`.

## Contract

Each module exports `collect(context)` (or default `{ collect }`) and returns normalized signals:

```js
{
  kind: "fact", // fact | inference | observation
  source: "stripe:api",
  text: "...",
  confidence: 1,
  tags: ["finance"],
  observedAt: new Date().toISOString()
}
```

Rules:
- Read-only by default; no posting, replying, or mutating account state.
- Never include tokens, full emails, or private messages in signal text.
- API-backed data is a fact with source provenance; derived interpretation must be marked `inference`.
- Connector failure is allowed; `collect.mjs` records the error and continues with other connectors.

## Enabled connectors

- `stripe.mjs` — Stripe live balance/account/charges summary (`stripe_api_key` in repo `.env`)
- `donations.mjs` — public donation feed totals/recent public support (`api.flora.sarl/api/donations`)
- `bluesky.mjs` — public profile metrics plus per-post engagement (likes, reposts, replies, quotes, URLs) via the AT Protocol public API; emits summary and per-post facts with `external-response` / `engagement` tags
- `medium.mjs` — Medium RSS published stories
- `youtube.mjs` — YouTube channel RSS uploaded videos
- `reddit.mjs` — scaffolded public JSON connector; disabled because server IP gets HTTP 403 (can be replaced with browser snapshot or enabled from a residential network)
- `human.mjs` — completed human tasks (permalink, notes, likes/dislikes/comments/metrics) returned as provenance-tagged external-response facts

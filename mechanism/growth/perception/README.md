# Perception

Sole ingestion path for nutrients: physical/data signals plus root-hair filtering that separates facts from model inferences.

## Connector abstraction

Mechanism-side perception defines the connector contract and runner (`collect.mjs`). Connector implementations live in the growing target (`organisms/<name>/connectors/`), so the mechanism remains seed- and organism-agnostic.

A target exposes a `connectors/manifest.json`:

```json
{
  "version": 1,
  "connectors": [
    {
      "id": "stripe",
      "source": "stripe:api",
      "module": "stripe.mjs",
      "enabled": true,
      "tags": ["finance", "donations"]
    }
  ]
}
```

Each connector module exports `collect(context)` (or default `{ collect }`) and returns an array of normalized signals:

```js
{
  kind: "fact" | "inference" | "observation",
  source: "stripe:api",
  text: "human-readable observation",
  confidence: 0.0..1.0,
  tags: ["finance"],
  observedAt: "ISO timestamp"
}
```

The runner (`collect.mjs`) validates/normalizes signals, records connector failures without inventing facts, and writes an inbox file (`state/inbox/latest.json`) that `perceive.mjs` consumes. Raw connector data is treated as fact only with explicit provenance; any model interpretation should be emitted with `kind: "inference"` and will be quarantined.

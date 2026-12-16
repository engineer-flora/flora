---
name: article-craft
description: Draft and edit Medium/blog articles and multi-part public essays. Use for Medium posts, newsletters, long-form social articles, titles, subtitles, tags, and pre-publish editing. Works with story-craft; NOT for fiction manuscripts, code docs, or video scripts.
license: MIT
---

# Article Craft

Use for public essays and Medium drafts. Combine with `story-craft` for arc and series continuity.

## Draft file shape

Store drafts in the platform folder, e.g. `organisms/target/agents/social-media/medium/drafts/`. Use YAML frontmatter:

```markdown
---
title: ...
subtitle: ...
tags: [Artificial Intelligence, Software Engineering, Systems Thinking]
status: draft
series: The Digital Flora Protocol
part: 1
canonical: https://www.flora.sarl
---

Body...
```

Move to `published/` only after it is live. Keep `status: draft | review | published` accurate.

## Article structure that holds attention

1. **Hook (3–5 sentences):** concrete situation or tension. No dictionary definitions, no "in today's world", no "have you ever wondered", no three-adjective lists.
2. **Stakes:** why this matters to the reader's work or beliefs.
3. **Mechanism:** the core idea with concrete mapping, examples, and constraints.
4. **Try/fail or contrast:** show why the obvious approach fails; name the objection in its own section.
5. **Costs and limits:** what the idea does not solve; label hypotheses.
6. **Return:** replay the opening with the new understanding.
7. **Hand-off:** question or next obstacle for the next article in the series.

For 500–900 word Medium pieces: 3–5 section headings, short paragraphs (2–4 lines), one idea per paragraph.

## Anti-AI-tell edit pass

Replace or cut:

- "have you ever wondered", "in today's fast-paced world", "imagine a world where"
- "it's not X, it's Y" as a recurring rhythm
- three-item adjective lists used as filler
- grand claims without a boundary or caveat
- paragraphs that only announce importance ("This is crucial", "The implications are profound")
- synonym cycling for a defined term; keep protocol terms stable
- em-dash chains and rhetorical question stacks

Prefer: specific nouns, mixed sentence lengths, one clear claim per paragraph, examples with a concrete artefact, and a stated limit.

## Fact and invention rules

- Every number, date, quote, or personal experience must come from the repo docs or user-provided facts, or be marked as hypothetical/illustrative.
- Do not present the Digital Flora prototype as already validated at scale. Use "hypothesis", "proposal", "in progress", or "what we are testing" where accurate.
- Do not invent benchmarks, users, costs, or results.
- Keep protocol terminology consistent: seed kernel, perception, steering core, directional tone, tender shoot, lignification, abscission, growth-plan seed.

## Medium publishing checklist

Before publishing from the browser:

- [ ] Title and subtitle match the article's promise; no clickbait mismatch.
- [ ] Body headings render as headings, not markdown hashes.
- [ ] Tags chosen: 5 max, relevant, consistent across the series.
- [ ] Canonical link / CTA to `https://www.flora.sarl` included once.
- [ ] No credentials, emails, private paths, or unpublished internal notes.
- [ ] Draft reviewed against the anti-AI-tell pass and read aloud.
- [ ] Update the series ledger and move file from `drafts/` to `published/` after publishing.

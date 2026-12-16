---
platform: reddit
account: u/flora_sarl
source: organisms/target/agents/social-media/medium/published/01-software-that-grows.md
status: draft
series: The Digital Flora Protocol
part: 1
suggested_subreddits: [AI_Agents, SideProject]
---

# Reddit self-post — Episode 1

## Recommended title
What if agent software grew more like a plant than a machine?

## Alternate titles
- Agents feel either too rigid or too unhinged — trying to sketch a middle path
- Been thinking about a "developmental" way to build agent software

## Body

I've been building with agents for a while and keep hitting the same fork.

Either you put the model in a tight workflow and it's basically normal software with a language model bolted on. Or you take the guardrails off, let it loop, and it slowly burns compute, forgets what mattered, and starts treating its own guesses as facts.

I've been sketching a third option: treat the software more like a plant. A small kernel sets the boundary (budget, sandbox, rollback). Perception separates real feedback from model inference. A steering loop decides when to try something new, harden it into boring deterministic code, or cut it off. None of those pieces is new on its own; putting them in one life cycle is the part I'm trying to figure out.

I wrote down the start of the idea here: https://www.flora.sarl

It's still a hypothesis and a small prototype, not a finished system. For people running agents in production: where does this break first? Budget enforcement? Evaluators? Memory poisoning? Curious what you'd prune.

## Posting notes
- Reddit prefers a self-post with real context; avoid a bare link post.
- Pick one subreddit first (suggest r/AI_Agents); do not cross-post the same link to many subs at once.
- Check subreddit self-promotion and link rules before posting.
- Account is new/low activity; posting may hit filters or require manual CAPTCHA.
- Keep the "hypothesis + prototype" caveat intact.

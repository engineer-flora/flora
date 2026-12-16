# Social Media Scripts

Reusable scripts for the organism's social surfaces. They live in the target (`organisms/target/agents/social-media/`) because accounts and platform choices are organism-specific, not mechanism code.

## Setup

```bash
cd organisms/target/agents/social-media
npm install
```

Secrets live in the repo `.env` (never commit): `bluesky_password`, `LLM_DEEPSEEK_*`, `LLM_OPENROUTER_*`, `COMMENT_LLM=deepseek`, etc.

## Bluesky (AT Protocol API)

```bash
node scripts/bluesky.mjs post --text "..." [--image bluesky/assets/image.jpg --alt "..."] [--dry-run]
node scripts/bluesky.mjs thread --file bluesky/drafts/episode-01-thread.md [--image ...] [--dry-run]
node scripts/bluesky.mjs list --limit 10
node scripts/bluesky.mjs delete --uri at://... | --rkey <rkey>
```

Uses `bluesky_password` (app password) from `.env`. Defaults handle to `flora-sarl.bsky.social` (`BLUESKY_HANDLE` override).

## LinkedIn (browser/CDP)

```bash
node scripts/linkedin.mjs post --text "..." [--dry-run]
node scripts/linkedin.mjs post --text-file post.txt
```

Requires Chrome with CDP on `http://127.0.0.1:9222` (`CDP_URL` override) and a logged-in LinkedIn session.

## Medium (browser/CDP)

```bash
node scripts/medium.mjs publish --file medium/drafts/02-five-conditions.md [--dry-run]
```

Reads frontmatter (`title`, `subtitle`, `tags`), fills the Medium editor, adds topics, and publishes. Requires Chrome CDP + logged-in Medium session. Use `--dry-run` to inspect the parsed plan first.

## Reddit commenting agent (browser + LLM)

```bash
# Normal run: uses reddit/agent.config.json (scan 8, draft 1, post at most 1, 3/day cap)
node scripts/reddit-agent.mjs

# Preview candidates without LLM/posting
node scripts/reddit-agent.mjs --dry-run

# Draft only (no posting)
node scripts/reddit-agent.mjs --no-post
```

Config defaults live in `reddit/agent.config.json`:

```json
{
  "subreddit": "AI_Agents",
  "scan": 8,
  "drafts": 1,
  "post": true,
  "maxPostsPerRun": 1,
  "dailyCap": 3,
  "minDelayMinutes": 45,
  "excludePatterns": ["weekly thread", "project display"]
}
```

CLI flags override config (`--subreddit`, `--scan`, `--drafts`, `--post`/`--no-post`, `--max-posts`, `--daily-cap`, `--min-delay-ms`).

Example schedule (requires Chrome CDP running with the Reddit session logged in):

```cron
0 */3 * * * cd /opt/apps/flora/organisms/target/agents/social-media && node scripts/reddit-agent.mjs >> /tmp/flora-reddit-agent.log 2>&1
```

- Scans new posts through Chrome CDP (Reddit public JSON is blocked from server IP)
- Drafts comments with the LLM configured via `COMMENT_LLM` / `PIPELINE_LLM` / `ENRICH_LLM` (providers copied into repo `.env`; optional `/opt/apps/bamboo/.env` fallback remains)
- Enforces `maxPostsPerRun`, `dailyCap`, and `minDelayMinutes`
- Drafts are written to `reddit/comment-drafts/` (gitignored); state in `reddit/.agent-state.json` (gitignored)
- Prompt rules: no links, no promotion, no bullet lists, no invented results

## Notes

- Browser scripts are sensitive to UI changes; the Bluesky API script is the most reliable.
- Drafts and assets stay in each platform folder (`bluesky/`, `medium/`, `linkedin/`, `reddit/`).

# Flora Email & Account Registration

Inbound email for `flora.sarl` is routed through Cloudflare Email Routing (including a catch-all rule) to the `flora-email` Worker, which parses messages and stores them in a KV namespace under `emails/<timestamp>-<uuid>`. Any address at `*@flora.sarl` is accepted and stored.

## Email addresses

| Address | Purpose |
| --- | --- |
| `support@flora.sarl` | Support inbox |
| `hello@flora.sarl` | General contact |
| `social@flora.sarl` | Social/account signups |
| `dev@flora.sarl` | Developer accounts and repository hosting |
| `engineering@flora.sarl` | Engineering accounts and repository hosting |
| `engineer@flora.sarl` | Engineering accounts and repository hosting |

## Registered accounts

| Platform | Status | Email | Handle / Username | Notes |
| --- | --- | --- | --- | --- |
| Reddit | Done | `social@flora.sarl` | `u/flora_sarl` | Credentials in local `.env` (gitignored) |
| Medium | Done | `social@flora.sarl` | Digital Flora | Passwordless email-code account; free plan |
| Bluesky | Done | `social@flora.sarl` | `flora-sarl.bsky.social` | App password in local `.env` (gitignored); API posting verified |
| Google / YouTube | Done | `social@flora.sarl` | `@digital-flora` | Channel: https://www.youtube.com/@digital-flora. Description, website link, and `support@flora.sarl` contact set. |
| LinkedIn | Done | `social@flora.sarl` | Digital Flora | Profile: https://www.linkedin.com/in/digital-flora-482919456/ · Headline: Marketing Director at flora sarl · Auckland, New Zealand · Company: flora sarl |
| Discord | Blocked | `social@flora.sarl` | `flora_sarl` (Digital Flora) | Account created; phone verification paused at hCaptcha/rate limit. |
| GitHub | Blocked | — | — | Signup blocked from the current server IP. |

Credentials are stored only in local `.env` (gitignored) or a password manager and are never committed.

## Useful commands

```bash
npm run deploy        # deploy the flora-email Worker
npm run emails:list   # list stored emails in KV
npm run emails:get -- <key>
npm run register      # interactive email-verification assistant
npm run register -- --status
```

Browser automation helpers live in `scripts/browser.mjs` and connect to Chrome with CDP on `http://127.0.0.1:9222`.

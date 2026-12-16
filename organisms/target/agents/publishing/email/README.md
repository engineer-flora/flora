# Flora Email & Account Registration

Inbound email for `flora.sarl` is routed through Cloudflare Email Routing to the `flora-email` Worker, which parses messages and stores them in KV namespace `FLORA_EMAIL` (`53bd291ce87e457da1b8add28af15592`) under `emails/<timestamp>-<uuid>`.

## Email addresses

| Address | Purpose |
| --- | --- |
| `support@flora.sarl` | Support inbox |
| `hello@flora.sarl` | General contact |
| `social@flora.sarl` | Social/account signups |

## Registered accounts

| Platform | Status | Email | Handle / Username | Notes |
| --- | --- | --- | --- | --- |
| Reddit | Done | `social@flora.sarl` | `u/flora_sarl` | Password: `reddit_password` in repo `.env` |
| Medium | Done | `social@flora.sarl` | Digital Flora | Passwordless email-code account; free plan |
| Bluesky | Done | `social@flora.sarl` | `flora-sarl.bsky.social` | Password/app password: `bluesky_password` in repo `.env`; API posting verified |
| Google / YouTube | Done | `social@flora.sarl` | `@digital-flora` | Channel: https://www.youtube.com/@digital-flora (ID `UCQi8z_EcBK_ZrG8T8_0PcUg`). Description, website link, and `support@flora.sarl` contact set. Password: `reddit_password` in repo `.env`. DOB used: `1981-08-11` |
| LinkedIn | Done | `social@flora.sarl` | Digital Flora | Profile: https://www.linkedin.com/in/digital-flora-482919456/ · Headline: Marketing Director at flora sarl · Auckland, New Zealand · Company: flora sarl |
| Discord | Blocked | `social@flora.sarl` | `flora_sarl` (Digital Flora) | Account created; phone verification paused at hCaptcha/rate limit. DOB used: `1981-08-11` |
| GitHub | Blocked | — | — | Signup blocked by GitHub for server IP `116.251.143.78` |

Passwords are intentionally not stored in this file. The shared signup password is in the repo `.env` as `reddit_password`.

## Useful commands

```bash
npm run deploy        # deploy the flora-email Worker
npm run emails:list   # list stored emails in KV
npm run emails:get -- <key>
npm run register      # interactive email-verification assistant
npm run register -- --status
```

Browser automation helpers live in `scripts/browser.mjs` and connect to Chrome with CDP on `http://127.0.0.1:9222`.

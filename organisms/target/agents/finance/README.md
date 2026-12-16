# Finance / Donations

Operational notes for the funding organs. Credentials and account IDs live in local `.env` (gitignored) or Cloudflare Worker secrets; never commit them.

## Stripe

- Live account: **Flora Digital** — active for payments and payouts
- Sandbox/test account: **Flora Digital sandbox**
- Public payment links:
  - NZ$2: `https://donate.stripe.com/4gMfZib621wJ7n90sG4F200`
  - NZ$5: `https://donate.stripe.com/6oUdRa1vs5MZcHt0sG4F201`
  - NZ$10: `https://donate.stripe.com/eVq28s7TQ2AN6j5fnA4F202`
- Webhook endpoint: `https://api.flora.sarl/webhooks/stripe`
  - Events: `checkout.session.completed`, `invoice.paid`
  - Signing secret stored as Worker secret `STRIPE_WEBHOOK_SECRET`
- Test flow verified end-to-end: test card payment → Stripe webhook → Worker KV → `/api/donations` feed.

## Ko-fi

- Page: `https://ko-fi.com/digitalflora`
- Handle: `digitalflora`
- Currency: NZD; suggested amounts NZ$2 / NZ$5 / NZ$10; minimum NZ$2
- Webhook endpoint: `https://api.flora.sarl/webhooks/kofi`
- Verification token stored as Worker secret `KOFI_VERIFICATION_TOKEN`

## Cloudflare Worker: `flora-donations`

Source: `organisms/target/agents/finance/donations/`

- Domain: `https://api.flora.sarl`
- KV binding: `DONATIONS` (namespace ID in `wrangler.jsonc`)
- Endpoints:
  - `GET /health`
  - `POST /webhooks/stripe` — verifies Stripe signature, stores donation/subscription events
  - `POST /webhooks/kofi` — verifies Ko-fi token, stores events
  - `GET /api/donations` — totals by currency + recent public supporters
  - `GET /api/donations/feed` — JSON Feed 1.1
  - `GET /api/progress` — latest published growth progress
  - `GET /api/progress/events?page=N&limit=M` — paginated public growth events
  - `GET /api/progress/digest` — public digest markdown
- Storage keys: `events/<provider>/<event-id>` (donations) and `progress/*` (growth progress).

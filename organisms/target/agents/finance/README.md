# Finance / Donations

## Stripe

- Live account: **Flora Digital** (`acct_1UnBInKFkWxydOmi`) — approved/activation submitted, currently **review in progress (2–3 days)** with some capabilities paused
- Sandbox/test account: **Flora Digital sandbox** (`acct_1UmLbdKDRKPKJPtB`)
- Email: `social@flora.sarl`
- Password: stored in repo `.env` as `reddit_password`
- Live webhook destination: `we_1UnC8NKFkWxydOmi9E3jYfMJ` ("Digital Flora donations (live)")
  - Endpoint: `https://api.flora.sarl/webhooks/stripe`
  - Events: `checkout.session.completed`, `invoice.paid`
  - Payload style: Snapshot
  - Live signing secret stored as Worker secret `STRIPE_WEBHOOK_SECRET`
- Live Payment Links:
  - NZ$2: `https://donate.stripe.com/4gMfZib621wJ7n90sG4F200` (`plink_1UnC4xKFkWxydOmibKdgaCni`)
  - NZ$5: `https://donate.stripe.com/6oUdRa1vs5MZcHt0sG4F201` (`plink_1UnC5EKFkWxydOmitwxRtB2o`)
  - NZ$10: `https://donate.stripe.com/eVq28s7TQ2AN6j5fnA4F202` (`plink_1UnC5WKFkWxydOmiDXyReo62`)
- Test products: Digital Flora Support (NZ$2, NZ$5, NZ$10 one-off)
- Test Payment Links:
  - NZ$2: `https://donate.stripe.com/test_7sY4gA7TybUAad5abN0ZW01` (`plink_1UnBXKKDRKPKJPtBV6eFwcmP`)
  - NZ$5: `https://donate.stripe.com/test_7sY14oa1GcYE0Cvfw70ZW02` (`plink_1UnBXcKDRKPKJPtBuPvEbMKq`)
  - NZ$10: `https://donate.stripe.com/test_bJe8wQ8XCaQw70TbfR0ZW00` (`plink_1UnBSUKDRKPKJPtBqmh3jWKS`)
- Test flow verified: `4242 4242 4242 4242` payment -> Stripe webhook -> Worker KV -> `/api/donations` feed. Test event removed from KV afterwards.
- Test webhook destination: `we_1UnBNRKDRKPKJPtBvNavlpjL` (test mode)

## Ko-fi

- Page: `https://ko-fi.com/digitalflora`
- Handle: `digitalflora`
- Email: `social@flora.sarl`
- Password: stored in repo `.env` as `reddit_password`
- Stripe Connect: connected to live Flora Digital Stripe account
- Currency: NZD; suggested amounts NZ$2 / NZ$5 / NZ$10; minimum NZ$2; CTA: Donate
- Webhook URL: `https://api.flora.sarl/webhooks/kofi`
- `KOFI_VERIFICATION_TOKEN` stored as Worker secret
- Test webhook verified and test event removed from KV

## Cloudflare Worker: `flora-donations`

Source: `organisms/target/agents/finance/donations/`

- Domain: `https://api.flora.sarl`
- KV namespace: `FLORA_DONATIONS` (`f8afabb99fcd41efbfa54e86d82bf7b9`), binding `DONATIONS`
- Endpoints:
  - `GET /health`
  - `POST /webhooks/stripe` — verifies Stripe signature, stores donation/subscription events
  - `POST /webhooks/kofi` — verifies Ko-fi token, stores events (waiting for Ko-fi token)
  - `GET /api/donations` — totals by currency + recent public supporters
  - `GET /api/donations/feed` — JSON Feed 1.1
- Storage keys: `events/<provider>/<event-id>` with public-safe metadata

## Next steps

1. Activate Stripe live account (identity, bank, business details).
2. Create live/test donation Payment Link(s) or custom-amount donation flow and add to website `/support`.
3. Set up Ko-fi account + webhook token, add as `KOFI_VERIFICATION_TOKEN` Worker secret, create Ko-fi routing rule.
4. Build `/support` page with donation buttons and live feed from `/api/donations`.

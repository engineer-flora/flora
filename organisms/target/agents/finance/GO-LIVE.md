# Donations Go-Live Checklist

## Current state

- Stripe sandbox/test account: `acct_1UmLbdKDRKPKJPtB` (**Flora Digital sandbox / test mode**) — retained for testing
- Stripe live account: `acct_1UnBInKFkWxydOmi` (**Flora Digital**) — **active** for Payments and Payouts; no active tasks. (Two optional methods paused: Afterpay/Clearpay, Cartes Bancaires.) Live donation verified: NZ$2 from Kenny Liu on 2026-12-16; gross NZ$2.00, net NZ$1.65; public feed updated correctly.
- Worker: `flora-donations` at `https://api.flora.sarl`
- KV: `FLORA_DONATIONS` (`f8afabb99fcd41efbfa54e86d82bf7b9`)
- Live webhook destination: `we_1UnC8NKFkWxydOmi9E3jYfMJ` ("Digital Flora donations (live)")
  - URL: `https://api.flora.sarl/webhooks/stripe`
  - Events: `checkout.session.completed`, `invoice.paid`
  - Payload style: Snapshot
  - Live signing secret stored in Worker secret `STRIPE_WEBHOOK_SECRET`
- Test webhook destination: `we_1UnBNRKDRKPKJPtBvNavlpjL` (test mode; old test secret replaced by live secret)
- Live Payment Links:
  - NZ$2: `https://donate.stripe.com/4gMfZib621wJ7n90sG4F200` (`plink_1UnC4xKFkWxydOmibKdgaCni`)
  - NZ$5: `https://donate.stripe.com/6oUdRa1vs5MZcHt0sG4F201` (`plink_1UnC5EKFkWxydOmitwxRtB2o`)
  - NZ$10: `https://donate.stripe.com/eVq28s7TQ2AN6j5fnA4F202` (`plink_1UnC5WKFkWxydOmiDXyReo62`)
- Test Payment Links (sandbox only):
  - NZ$2: `https://donate.stripe.com/test_7sY4gA7TybUAad5abN0ZW01`
  - NZ$5: `https://donate.stripe.com/test_7sY14oa1GcYE0Cvfw70ZW02`
  - NZ$10: `https://donate.stripe.com/test_bJe8wQ8XCaQw70TbfR0ZW00`
- End-to-end test passed in sandbox: test card → webhook → KV → `/api/donations` (test event removed afterwards)
- Website `/support` page now uses live Payment Links and notes Stripe is in final review
- Ko-fi: account created and verified — page `https://ko-fi.com/digitalflora`, email `social@flora.sarl`, password in `.env` as `reddit_password`, Stripe connected, currency NZD, suggested amounts NZ$2/5/10, minimum NZ$2, CTA Donate, auto-reply set
- Ko-fi webhook: `https://api.flora.sarl/webhooks/kofi`, verification token stored as Worker secret `KOFI_VERIFICATION_TOKEN`; test tip webhook passed and test event removed from KV

## Why real donations do not work yet

- Stripe is in sandbox/test mode: real cards are rejected and no money moves.
- Website buttons point to test Payment Links.
- Webhook destination is test-mode only. Live mode needs its own destination + signing secret.
- Ko-fi is not configured; `/webhooks/kofi` returns 503 until `KOFI_VERIFICATION_TOKEN` is set.

## What is required from you

### Stripe live activation

In Stripe Dashboard → **Switch to live account** / Activate payments:

1. Legal identity: legal name, date of birth, home address, phone, email
2. Business type: individual/sole trader or company (company needs NZBN, directors/owners)
3. NZ bank account for payouts
4. Identity verification: passport/driver licence + selfie/liveness; sometimes proof of address/bank statement
5. Tax details (NZ IRD number/business tax info if requested)
6. Business/product description and website: `https://www.flora.sarl` — donations for Digital Flora
7. 2FA/email confirmation as prompted

### After Stripe approval

1. Create live products/Payment Links for NZ$2, NZ$5, NZ$10 (or custom amount)
2. Create a **live-mode** webhook destination:
   - URL: `https://api.flora.sarl/webhooks/stripe`
   - Events: `checkout.session.completed`, `invoice.paid`
   - Copy live signing secret → update Worker secret `STRIPE_WEBHOOK_SECRET`
3. Update `/support` page with live links and remove sandbox note
4. Make one small live test donation if desired, then verify the public feed and refund/cancel if needed

### Ko-fi (setup complete)

1. ~~Create Ko-fi account with `social@flora.sarl`~~ — done (`ko-fi.com/digitalflora`)
2. ~~Set payout method and page details (Digital Flora, NZD)~~ — done, connected to Stripe live account
3. ~~Add webhook URL: `https://api.flora.sarl/webhooks/kofi`~~ — done
4. ~~Copy verification token → add Worker secret `KOFI_VERIFICATION_TOKEN`~~ — done
5. ~~Update `/support` page with Ko-fi link~~ — done
6. Pending only: Stripe live review completion before payments fully settle

## Legal/accounting notes

- Decide whether donations go to you personally or a company/organisation.
- Keep donation records for tax; check NZ income/GST treatment if volume grows.
- Add/maintain contact, privacy, and refund wording on `/support`.
- Never commit Stripe secret keys or webhook secrets to the repo.

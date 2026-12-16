# Donations Go-Live Checklist

## Current state

- Stripe live account: **Flora Digital** — active for Payments and Payouts; live donation flow verified end-to-end and the public feed updates correctly.
- Stripe sandbox account retained for testing; test events are removed after verification.
- Worker: `flora-donations` at `https://api.flora.sarl`
- Live webhook endpoint: `https://api.flora.sarl/webhooks/stripe`
  - Events: `checkout.session.completed`, `invoice.paid`
  - Signing secret stored as Worker secret `STRIPE_WEBHOOK_SECRET`
- Live Payment Links are wired into the website `/support` page and homepage.
- Ko-fi: page live at `https://ko-fi.com/digitalflora`, connected to Stripe, NZD with suggested NZ$2 / NZ$5 / NZ$10. Webhook verified; verification token stored as Worker secret `KOFI_VERIFICATION_TOKEN`.
- Progress publishing: live growth progress, digest, and paginated events are published to KV and served through the `api.flora.sarl` endpoints.

## Secrets and configuration

- Never commit Stripe keys, webhook secrets, Cloudflare tokens, or account passwords.
- Local development secrets belong in `.env` (gitignored); production secrets live in Cloudflare Worker secrets.
- Worker and KV bindings are declared in each agent's `wrangler.jsonc`.

## Remaining operational choices

1. Decide whether donations are received personally or through a company/organisation.
2. Keep donation records for tax; check NZ income/GST treatment if volume grows.
3. Maintain contact, privacy, and refund wording on `/support`.
4. Review Stripe/Ko-fi fees periodically and adjust the preferred donation surface accordingly.

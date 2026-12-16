function formatMoney(amountMinor, currency) {
  const zeroDecimal = new Set(['JPY', 'KRW', 'VND', 'CLP', 'ISK', 'UGX']);
  const decimals = zeroDecimal.has(currency) ? 0 : 2;
  const value = Number(amountMinor || 0) / 10 ** decimals;
  try {
    return new Intl.NumberFormat('en-NZ', {
      style: 'currency',
      currency,
      maximumFractionDigits: decimals,
    }).format(value);
  } catch {
    return `${value} ${currency}`;
  }
}

export default {
  id: 'stripe',
  async collect(context) {
    const key = context.env.stripe_api_key;
    if (!key) throw new Error('stripe_api_key missing from environment');
    const auth = `Basic ${Buffer.from(`${key}:`).toString('base64')}`;

    async function get(path) {
      const res = await fetch(`https://api.stripe.com/v1${path}`, {
        headers: { Authorization: auth },
        signal: AbortSignal.timeout(15000),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || `Stripe API HTTP ${res.status}`);
      }
      return data;
    }

    const [account, balance] = await Promise.all([get('/account'), get('/balance')]);
    const signals = [
      {
        kind: 'fact',
        source: 'stripe:api',
        text: `Stripe live account ${account.id} is active: charges_enabled=${Boolean(account.charges_enabled)}, payouts_enabled=${Boolean(account.payouts_enabled)}, details_submitted=${Boolean(account.details_submitted)}.`,
        confidence: 1,
        tags: ['account-status'],
      },
    ];

    const currencies = new Set([
      ...(balance.available || []).map((b) => String(b.currency).toUpperCase()),
      ...(balance.pending || []).map((b) => String(b.currency).toUpperCase()),
    ]);
    for (const currency of currencies) {
      const available = (balance.available || [])
        .filter((b) => String(b.currency).toUpperCase() === currency)
        .reduce((sum, b) => sum + Number(b.amount || 0), 0);
      const pending = (balance.pending || [])
        .filter((b) => String(b.currency).toUpperCase() === currency)
        .reduce((sum, b) => sum + Number(b.amount || 0), 0);
      signals.push({
        kind: 'fact',
        source: 'stripe:api',
        text: `Stripe live balance (${currency}): ${formatMoney(available, currency)} available and ${formatMoney(pending, currency)} pending.`,
        confidence: 1,
        tags: ['balance'],
      });
    }

    try {
      const charges = await get('/charges?limit=100');
      const since = Math.floor(Date.now() / 1000) - 7 * 24 * 60 * 60;
      const recent = (charges.data || []).filter(
        (charge) => charge.paid && charge.status === 'succeeded' && Number(charge.created || 0) >= since,
      );
      if (recent.length) {
        const totals = new Map();
        for (const charge of recent) {
          const currency = String(charge.currency || 'nzd').toUpperCase();
          totals.set(currency, (totals.get(currency) || 0) + Number(charge.amount || 0));
        }
        const totalText = [...totals.entries()].map(([currency, amount]) => formatMoney(amount, currency)).join(' + ');
        signals.push({
          kind: 'fact',
          source: 'stripe:api',
          text: `Stripe recorded ${recent.length} successful charge(s) in the last 7 days totaling ${totalText}.`,
          confidence: 1,
          tags: ['charges', 'last-7-days'],
        });
      }
    } catch {
      // Restricted key may not include charge read; balance/account facts still flow.
    }

    return signals;
  },
};

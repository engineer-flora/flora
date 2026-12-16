function formatMoney(amount, currency) {
  try {
    return new Intl.NumberFormat('en-NZ', {
      style: 'currency',
      currency,
      maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

export default {
  id: 'donations',
  async collect() {
    const res = await fetch('https://api.flora.sarl/api/donations', {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`donations API HTTP ${res.status}`);
    const data = await res.json();
    const signals = [];
    const totals = Array.isArray(data.totals) ? data.totals : [];
    const totalText = totals.length
      ? totals.map((t) => formatMoney(t.amount, t.currency)).join(' + ')
      : formatMoney(0, 'NZD');
    signals.push({
      kind: 'fact',
      source: 'api.flora.sarl:donations',
      text: `Public donation feed reports ${totalText} raised from ${Number(data.supporterCount || 0)} supporter(s).`,
      confidence: 1,
      tags: ['totals'],
    });
    const recent = Array.isArray(data.recent) ? data.recent : [];
    if (recent.length) {
      const latest = recent[0];
      signals.push({
        kind: 'fact',
        source: 'api.flora.sarl:donations',
        text: `Latest public donation: ${formatMoney(latest.amount, latest.currency)} from ${latest.name || 'Supporter'} via ${latest.provider}${latest.message ? ` with message "${String(latest.message).slice(0, 120)}"` : ''}.`,
        confidence: 1,
        tags: ['recent', 'public'],
      });
    }
    return signals;
  },
};

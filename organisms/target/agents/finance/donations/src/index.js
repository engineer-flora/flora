const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'VND', 'CLP', 'ISK', 'UGX']);
const PUBLIC_EVENT_LIMIT = 30;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders },
  });
}

function cleanText(value, max = 280) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

function currencyDecimals(currency) {
  return ZERO_DECIMAL.has(currency) ? 0 : 2;
}

function majorAmount(amountMinor, currency) {
  return Number((amountMinor / 10 ** currencyDecimals(currency)).toFixed(currencyDecimals(currency)));
}

function toMinor(amount, currency) {
  const numeric = Number.parseFloat(String(amount ?? '0').replace(/[^0-9.-]/g, ''));
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  return Math.round(numeric * 10 ** currencyDecimals(currency));
}

async function listEvents(env) {
  const events = [];
  let cursor;
  do {
    const page = await env.DONATIONS.list({ prefix: 'events/', cursor, limit: 1000 });
    for (const key of page.keys) {
      if (!key.metadata) continue;
      events.push({ key: key.name, ...key.metadata });
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return events;
}

async function buildDonationFeed(env) {
  const events = await listEvents(env);
  events.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  const totalsByCurrency = new Map();
  for (const event of events) {
    const currency = String(event.currency || 'NZD').toUpperCase();
    const amountMinor = Number(event.amountMinor || 0);
    if (!amountMinor) continue;
    totalsByCurrency.set(currency, (totalsByCurrency.get(currency) || 0) + amountMinor);
  }

  const totals = [...totalsByCurrency.entries()].map(([currency, amountMinor]) => ({
    currency,
    amountMinor,
    amount: majorAmount(amountMinor, currency),
  }));

  const recent = events
    .filter((event) => event.isPublic === true || event.isPublic === 'true')
    .slice(0, PUBLIC_EVENT_LIMIT)
    .map((event) => ({
      provider: event.provider,
      kind: event.kind,
      name: event.publicName || 'Supporter',
      message: event.publicMessage || '',
      currency: event.currency,
      amountMinor: Number(event.amountMinor || 0),
      amount: majorAmount(Number(event.amountMinor || 0), event.currency || 'NZD'),
      createdAt: event.createdAt,
    }));

  return {
    updatedAt: new Date().toISOString(),
    totals,
    recent,
    supporterCount: events.filter((e) => Number(e.amountMinor || 0) > 0).length,
  };
}

async function saveEvent(env, provider, eventId, payload) {
  const safeId = String(eventId).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180);
  const key = `events/${provider}/${safeId}`;
  const createdAt = String(payload.createdAt || new Date().toISOString());
  const amountMinor = Number(payload.amountMinor || 0);
  if (!amountMinor) {
    return { skipped: true, reason: 'zero amount' };
  }
  const currency = String(payload.currency || 'NZD').toUpperCase();
  const isPublic =
    payload.isPublic === true ||
    payload.isPublic === 'true' ||
    payload.isPublic === 1 ||
    payload.isPublic === '1';
  const metadata = {
    provider,
    eventId: safeId,
    kind: payload.kind || 'donation',
    amountMinor,
    currency,
    createdAt,
    isPublic,
    publicName: isPublic ? cleanText(payload.name, 80) : '',
    publicMessage: isPublic ? cleanText(payload.message, 280) : '',
  };
  const record = {
    ...metadata,
    raw: payload.raw ?? null,
  };
  await env.DONATIONS.put(key, JSON.stringify(record), { metadata });
  return { saved: true, key, metadata };
}

async function verifyStripeSignature(payload, header, secret) {
  if (!header || !secret) return false;
  let timestamp = '';
  const signatures = [];
  for (const part of header.split(',')) {
    const [key, value] = part.trim().split('=');
    if (key === 't') timestamp = value;
    if (key === 'v1' && value) signatures.push(value);
  }
  if (!timestamp || !signatures.length) return false;

  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number.parseInt(timestamp, 10)) > 300) return false;

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signed = await crypto.subtle.sign('HMAC', key, enc.encode(`${timestamp}.${payload}`));
  const expected = [...new Uint8Array(signed)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

  if (expected.length !== 64) return false;
  let mismatch = 0;
  for (const candidate of signatures) {
    if (candidate.length !== expected.length) continue;
    let diff = 0;
    for (let i = 0; i < expected.length; i++) {
      diff |= expected.charCodeAt(i) ^ candidate.charCodeAt(i);
    }
    mismatch |= diff;
  }
  return mismatch === 0;
}

async function handleKofi(request, env) {
  if (!env.KOFI_VERIFICATION_TOKEN) {
    return json({ error: 'Ko-fi webhook not configured' }, 503);
  }
  const form = await request.formData();
  const rawData = form.get('data');
  if (typeof rawData !== 'string') {
    return json({ error: 'Missing Ko-fi data field' }, 400);
  }
  let data;
  try {
    data = JSON.parse(rawData);
  } catch {
    return json({ error: 'Invalid Ko-fi JSON' }, 400);
  }
  if (data.verification_token !== env.KOFI_VERIFICATION_TOKEN) {
    return json({ error: 'Invalid verification token' }, 401);
  }
  const currency = String(data.currency || 'NZD').toUpperCase();
  const result = await saveEvent(env, 'kofi', data.message_id || data.kofi_transaction_id || crypto.randomUUID(), {
    kind: String(data.type || 'Donation').toLowerCase().includes('sub') ? 'subscription' : 'donation',
    amountMinor: toMinor(data.amount, currency),
    currency,
    createdAt: data.timestamp ? new Date(data.timestamp).toISOString() : new Date().toISOString(),
    isPublic: data.is_public,
    name: data.from_name,
    message: data.message,
    raw: {
      type: data.type,
      messageId: data.message_id,
      kofiTransactionId: data.kofi_transaction_id,
      fromName: data.from_name,
      message: data.message,
      amount: data.amount,
      currency: data.currency,
      isPublic: data.is_public,
      timestamp: data.timestamp,
    },
  });
  return json({ ok: true, ...result });
}

async function handleStripe(request, env) {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    return json({ error: 'Stripe webhook not configured' }, 503);
  }
  const payload = await request.text();
  const signature = request.headers.get('stripe-signature') || '';
  const valid = await verifyStripeSignature(payload, signature, env.STRIPE_WEBHOOK_SECRET);
  if (!valid) {
    return json({ error: 'Invalid Stripe signature' }, 401);
  }
  let event;
  try {
    event = JSON.parse(payload);
  } catch {
    return json({ error: 'Invalid Stripe JSON' }, 400);
  }

  let saved = { skipped: true, reason: 'unhandled event type' };
  if (event.type === 'checkout.session.completed') {
    const session = event.data?.object || {};
    if (session.payment_status === 'paid' && session.mode !== 'subscription') {
      const currency = String(session.currency || 'NZD').toUpperCase();
      const name =
        session.customer_details?.name ||
        session.custom_fields?.find?.((field) => field.key === 'name')?.text?.value ||
        session.metadata?.name ||
        '';
      const message =
        session.custom_fields?.find?.((field) => field.key === 'message')?.text?.value ||
        session.metadata?.message ||
        '';
      const isPublic = session.metadata?.is_public !== 'false';
      saved = await saveEvent(env, 'stripe', `checkout_${session.id}`, {
        kind: 'donation',
        amountMinor: Number(session.amount_total || 0),
        currency,
        createdAt: new Date((event.created || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
        isPublic,
        name,
        message,
        raw: {
          checkoutSessionId: session.id,
          paymentIntent: session.payment_intent,
          amountTotal: session.amount_total,
          currency,
          customerName: session.customer_details?.name || '',
          customFields: session.custom_fields || [],
          metadata: session.metadata || {},
        },
      });
    }
  } else if (event.type === 'invoice.paid') {
    const invoice = event.data?.object || {};
    if (Number(invoice.amount_paid || 0) > 0) {
      const currency = String(invoice.currency || 'NZD').toUpperCase();
      const name = invoice.customer_name || invoice.customer_details?.name || invoice.metadata?.name || '';
      const message = invoice.metadata?.message || '';
      const isPublic = invoice.metadata?.is_public !== 'false';
      saved = await saveEvent(env, 'stripe', `invoice_${invoice.id}`, {
        kind: 'subscription',
        amountMinor: Number(invoice.amount_paid || 0),
        currency,
        createdAt: new Date((event.created || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
        isPublic,
        name,
        message,
        raw: {
          invoiceId: invoice.id,
          subscription: invoice.subscription,
          amountPaid: invoice.amount_paid,
          currency,
          customerName: name,
          metadata: invoice.metadata || {},
        },
      });
    }
  }

  return json({ ok: true, received: event.type, ...saved });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method === 'GET' && url.pathname === '/health') {
      return json({ ok: true, service: 'flora-donations' });
    }
    if (request.method === 'GET' && url.pathname === '/api/donations') {
      return json(await buildDonationFeed(env));
    }
    if (request.method === 'GET' && url.pathname === '/api/progress') {
      const raw = await env.DONATIONS.get('progress/latest');
      if (!raw) return json({ error: 'No progress published yet' }, 404);
      try {
        return json(JSON.parse(raw));
      } catch {
        return json({ error: 'Published progress is invalid JSON' }, 500);
      }
    }
    if (request.method === 'GET' && url.pathname === '/api/progress/events') {
      const raw = await env.DONATIONS.get('progress/events');
      if (!raw) return json({ error: 'No progress events published yet' }, 404);
      try {
        const data = JSON.parse(raw);
        const events = Array.isArray(data.events) ? data.events : [];
        const limit = Math.min(50, Math.max(1, Number.parseInt(url.searchParams.get('limit') || '10', 10) || 10));
        const pages = Math.max(1, Math.ceil(events.length / limit));
        const requested = Number.parseInt(url.searchParams.get('page') || '1', 10) || 1;
        const page = Math.min(pages, Math.max(1, requested));
        const start = (page - 1) * limit;
        return json({
          generatedAt: data.generatedAt || null,
          page,
          limit,
          total: events.length,
          pages,
          events: events.slice(start, start + limit),
        });
      } catch {
        return json({ error: 'Published progress events are invalid JSON' }, 500);
      }
    }
    if (request.method === 'GET' && url.pathname === '/api/progress/digest') {
      const digest = await env.DONATIONS.get('progress/digest');
      if (digest === null) return json({ error: 'No digest published yet' }, 404);
      return new Response(digest, {
        status: 200,
        headers: { 'Content-Type': 'text/markdown; charset=utf-8', ...corsHeaders },
      });
    }
    if (request.method === 'GET' && url.pathname === '/api/donations/feed') {
      const feed = await buildDonationFeed(env);
      return json({
        version: 'https://jsonfeed.org/version/1.1',
        title: 'Digital Flora supporters',
        home_page_url: 'https://www.flora.sarl/support',
        feed_url: 'https://api.flora.sarl/api/donations/feed',
        items: feed.recent.map((item) => ({
          id: `${item.provider}:${item.createdAt}:${item.amountMinor}`,
          url: 'https://www.flora.sarl/support',
          title: `${item.name} contributed ${item.amount} ${item.currency}`,
          content_text: item.message || `${item.name} supported Digital Flora.`,
          date_published: item.createdAt,
        })),
      });
    }
    if (request.method === 'POST' && url.pathname === '/webhooks/kofi') {
      return handleKofi(request, env);
    }
    if (request.method === 'POST' && url.pathname === '/webhooks/stripe') {
      return handleStripe(request, env);
    }

    return json({ error: 'Not found' }, 404);
  },
};

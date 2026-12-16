import PostalMime from 'postal-mime';

interface Env {
  EMAIL_STORE: KVNamespace;
}

interface StoredEmail {
  id: string;
  receivedAt: string;
  from: string;
  to: string;
  subject: string;
  messageId: string | null;
  inReplyTo: string | null;
  references: string | null;
  headers: Record<string, string>;
  text: string;
  html: string;
  attachments: Array<{
    filename: string | null;
    mimeType: string;
    size: number;
  }>;
  rawSize: number;
  read: boolean;
}

const ALLOWED_ADDRESSES = new Set([
  'support@flora.sarl',
  'hello@flora.sarl',
  'social@flora.sarl',
]);

export default {
  async email(message, env, ctx) {
    if (!ALLOWED_ADDRESSES.has(message.to.toLowerCase())) {
      message.setReject(`This mailbox does not accept mail for ${message.to}`);
      return;
    }

    const raw = await new Response(message.raw).arrayBuffer();
    const parsed = await PostalMime.parse(raw);

    const headers: Record<string, string> = {};
    for (const [key, value] of message.headers.entries()) {
      headers[key] = value;
    }

    const messageId = message.headers.get('message-id');
    const now = new Date();
    const id = crypto.randomUUID();

    const stored: StoredEmail = {
      id,
      receivedAt: now.toISOString(),
      from: message.from,
      to: message.to,
      subject: parsed.subject || '(no subject)',
      messageId,
      inReplyTo: message.headers.get('in-reply-to'),
      references: message.headers.get('references'),
      headers,
      text: parsed.text || '',
      html: parsed.html || '',
      attachments: (parsed.attachments || []).map((attachment) => ({
        filename: attachment.filename ?? null,
        mimeType: attachment.mimeType,
        size: attachment.content
          ? typeof attachment.content === 'string'
            ? attachment.content.length
            : attachment.content.byteLength
          : 0,
      })),
      rawSize: raw.byteLength,
      read: false,
    };

    const key = `emails/${now.getTime()}-${id}`;
    await env.EMAIL_STORE.put(key, JSON.stringify(stored));
  },
} satisfies ExportedHandler<Env>;

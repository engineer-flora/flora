#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {
  graphemeLength,
  jsonOut,
  loadEnv,
  parseArgs,
  parseFrontmatter,
  readTextInput,
} from './lib.mjs';

const BASE = 'https://bsky.social/xrpc';
const DEFAULT_HANDLE = 'flora-sarl.bsky.social';

function showHelp() {
  console.log(`Usage:
  node scripts/bluesky.mjs post [--text "..."] [--text-file file] [--image path] [--alt "..."] [--dry-run]
  node scripts/bluesky.mjs thread --file draft.md [--image path] [--alt "..."] [--dry-run]
  node scripts/bluesky.mjs delete --uri <at://...> | --rkey <rkey>
  node scripts/bluesky.mjs list [--limit 10]

Environment: bluesky_password in repo .env; optional BLUESKY_HANDLE.`);
}

async function createSession(env, flags) {
  const identifier = flags.handle || env.BLUESKY_HANDLE || env.bluesky_handle || DEFAULT_HANDLE;
  const password = env.bluesky_password || env.BLUESKY_PASSWORD;
  if (!password) throw new Error('bluesky_password not found in .env');
  const res = await fetch(`${BASE}/com.atproto.server.createSession`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Bluesky login failed: ${data.error || res.status}`);
  return data;
}

function mimeFor(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  return 'image/jpeg';
}

async function uploadImage(session, imageFile) {
  const filePath = path.resolve(process.cwd(), imageFile);
  if (!fs.existsSync(filePath)) throw new Error(`image not found: ${imageFile}`);
  const res = await fetch(`${BASE}/com.atproto.repo.uploadBlob`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.accessJwt}`,
      'content-type': mimeFor(filePath),
    },
    body: fs.readFileSync(filePath),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Bluesky blob upload failed: ${data.error || res.status}`);
  return data.blob;
}

async function createPost(session, { text, blob, alt, reply }) {
  const length = graphemeLength(text);
  if (length > 300) throw new Error(`Bluesky post is ${length} graphemes (limit 300)`);
  const record = {
    $type: 'app.bsky.feed.post',
    text,
    createdAt: new Date().toISOString(),
    langs: ['en'],
  };
  if (reply) record.reply = reply;
  if (blob) {
    record.embed = {
      $type: 'app.bsky.embed.images',
      images: [{ image: blob, alt: alt || '' }],
    };
  }
  const res = await fetch(`${BASE}/com.atproto.repo.createRecord`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.accessJwt}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      repo: session.did,
      collection: 'app.bsky.feed.post',
      record,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Bluesky post failed: ${data.error || res.status}`);
  const rkey = data.uri.split('/').pop();
  return {
    uri: data.uri,
    cid: data.cid,
    url: `https://bsky.app/profile/${session.handle}/post/${rkey}`,
    graphemes: length,
  };
}

async function parseThreadFile(file, flags) {
  const raw = fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');
  const { body } = parseFrontmatter(raw);
  const sections = body
    .split(/^##\s+Post\b[^\n]*\n/gm)
    .map((section) => section.replace(/^#\s+.*\n/gm, '').trim())
    .filter(Boolean);
  if (sections.length > 1) return sections;
  const cleaned = body.replace(/^#\s+.*\n/gm, '').trim();
  return cleaned ? [cleaned] : [];
}

async function main() {
  const { positional, flags } = parseArgs();
  const command = positional[0] || 'help';
  if (command === 'help' || flags.help) {
    showHelp();
    return;
  }
  const env = loadEnv(flags['env-file']);

  if (command === 'post' || command === 'thread') {
    let posts;
    let image = flags.image;
    let alt = flags.alt || '';
    if (command === 'thread') {
      if (!flags.file) throw new Error('thread requires --file <draft.md>');
      posts = await parseThreadFile(flags.file, flags);
    } else {
      posts = [readTextInput(flags)];
    }
    if (!posts.length) throw new Error('no post text found');
    for (const post of posts) {
      const length = graphemeLength(post);
      if (length > 300) throw new Error(`post is ${length} graphemes (limit 300): ${post.slice(0, 60)}`);
    }
    if (flags['dry-run']) {
      jsonOut({ dryRun: true, posts: posts.map((text) => ({ text, graphemes: graphemeLength(text) })), image: image || null });
      return;
    }
    const session = await createSession(env, flags);
    const blob = image ? await uploadImage(session, image) : null;
    const created = [];
    for (let i = 0; i < posts.length; i++) {
      const reply =
        i === 0
          ? undefined
          : {
              root: { uri: created[0].uri, cid: created[0].cid },
              parent: { uri: created[i - 1].uri, cid: created[i - 1].cid },
            };
      created.push(await createPost(session, { text: posts[i], blob: i === 0 ? blob : null, alt, reply }));
    }
    jsonOut({ ok: true, posts: created });
    return;
  }

  if (command === 'delete') {
    const session = await createSession(env, flags);
    let rkey = flags.rkey;
    if (!rkey && flags.uri) rkey = String(flags.uri).split('/').pop();
    if (!rkey) throw new Error('delete requires --rkey or --uri');
    const res = await fetch(`${BASE}/com.atproto.repo.deleteRecord`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.accessJwt}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        repo: session.did,
        collection: 'app.bsky.feed.post',
        rkey,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(`Bluesky delete failed: ${data.error || res.status}`);
    jsonOut({ ok: true, deleted: rkey });
    return;
  }

  if (command === 'list') {
    const session = await createSession(env, flags);
    const limit = Number(flags.limit || 10);
    const res = await fetch(
      `${BASE}/com.atproto.repo.listRecords?repo=${encodeURIComponent(session.did)}&collection=app.bsky.feed.post&limit=${limit}`,
      { headers: { Authorization: `Bearer ${session.accessJwt}` } },
    );
    const data = await res.json();
    if (!res.ok) throw new Error(`Bluesky list failed: ${data.error || res.status}`);
    jsonOut(
      (data.records || []).map((record) => ({
        uri: record.uri,
        rkey: record.uri.split('/').pop(),
        createdAt: record.value?.createdAt,
        text: record.value?.text,
        hasEmbed: Boolean(record.value?.embed),
      })),
    );
    return;
  }

  throw new Error(`Unknown command: ${command}`);
}

main().catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
});

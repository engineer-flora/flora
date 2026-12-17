const ACTOR = 'flora-sarl.bsky.social';
const BASE = 'https://public.api.bsky.app/xrpc';

function excerpt(text, max = 140) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1)}…`;
}

export default {
  id: 'bluesky',
  async collect() {
    const profileRes = await fetch(
      `${BASE}/app.bsky.actor.getProfile?actor=${encodeURIComponent(ACTOR)}`,
      { signal: AbortSignal.timeout(15000) },
    );
    if (!profileRes.ok) throw new Error(`Bluesky public API HTTP ${profileRes.status}`);
    const profile = await profileRes.json();
    const signals = [
      {
        kind: 'fact',
        source: 'bluesky:public-api',
        text: `Bluesky account @${profile.handle} has ${Number(profile.followersCount || 0)} follower(s), ${Number(profile.followsCount || 0)} following, and ${Number(profile.postsCount || 0)} post(s).`,
        confidence: 1,
        tags: ['social', 'bluesky', 'profile-metrics', 'external-response'],
      },
    ];

    let feed = null;
    let feedError = null;
    try {
      const feedRes = await fetch(
        `${BASE}/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(ACTOR)}&limit=50`,
        { signal: AbortSignal.timeout(15000) },
      );
      if (!feedRes.ok) throw new Error(`HTTP ${feedRes.status}`);
      feed = await feedRes.json();
    } catch (error) {
      feedError = String(error?.message || error);
    }

    if (feedError || !Array.isArray(feed?.feed)) {
      signals.push({
        kind: 'observation',
        source: 'bluesky:public-api',
        text: `Bluesky per-post engagement could not be collected: ${feedError || 'missing feed'}`,
        confidence: 0.5,
        tags: ['social', 'bluesky', 'engagement', 'connector-error'],
      });
      return signals;
    }

    const items = feed.feed
      .map((item) => item.post)
      .filter(Boolean)
      .filter((post) => {
        const author = post.author?.handle || '';
        return author.toLowerCase() === profile.handle.toLowerCase() || post.author?.did === profile.did;
      });

    let totals = { likes: 0, reposts: 0, replies: 0, quotes: 0 };
    for (const post of items.slice(0, 30)) {
      const rkey = String(post.uri || '').split('/').pop() || 'unknown';
      const counts = {
        likes: Number(post.likeCount || 0),
        reposts: Number(post.repostCount || 0),
        replies: Number(post.replyCount || 0),
        quotes: Number(post.quoteCount || 0),
      };
      totals = {
        likes: totals.likes + counts.likes,
        reposts: totals.reposts + counts.reposts,
        replies: totals.replies + counts.replies,
        quotes: totals.quotes + counts.quotes,
      };
      const url = `https://bsky.app/profile/${profile.handle}/post/${rkey}`;
      const text = excerpt(post.record?.text || '');
      signals.push({
        kind: 'fact',
        source: 'bluesky:public-api',
        text: `Bluesky post ${rkey} (${post.record?.createdAt || post.indexedAt || 'unknown time'}) "${text}": likes=${counts.likes}, reposts=${counts.reposts}, replies=${counts.replies}, quotes=${counts.quotes} — ${url}`,
        confidence: 1,
        tags: [
          'social',
          'bluesky',
          'engagement',
          'per-post',
          'external-response',
          'url',
          `post:${rkey}`,
        ],
        observedAt: post.indexedAt || undefined,
      });
    }

    signals.push({
      kind: 'fact',
      source: 'bluesky:public-api',
      text: `Bluesky engagement snapshot: ${items.length} post(s), likes=${totals.likes}, reposts=${totals.reposts}, replies=${totals.replies}, quotes=${totals.quotes}.`,
      confidence: 1,
      tags: ['social', 'bluesky', 'engagement', 'summary', 'external-response'],
    });

    return signals;
  },
};

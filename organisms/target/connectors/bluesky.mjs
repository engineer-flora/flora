export default {
  id: 'bluesky',
  async collect() {
    const res = await fetch(
      'https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=flora-sarl.bsky.social',
      { signal: AbortSignal.timeout(15000) },
    );
    if (!res.ok) throw new Error(`Bluesky public API HTTP ${res.status}`);
    const profile = await res.json();
    return [
      {
        kind: 'fact',
        source: 'bluesky:public-api',
        text: `Bluesky account @${profile.handle} has ${Number(profile.followersCount || 0)} follower(s), ${Number(profile.followsCount || 0)} following, and ${Number(profile.postsCount || 0)} post(s).`,
        confidence: 1,
        tags: ['profile-metrics'],
      },
    ];
  },
};

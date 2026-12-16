export default {
  id: 'reddit',
  async collect() {
    const res = await fetch('https://www.reddit.com/user/flora_sarl/about.json', {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DigitalFlora/0.1)' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Reddit public JSON HTTP ${res.status}`);
    const json = await res.json();
    const data = json?.data || {};
    return [
      {
        kind: 'fact',
        source: 'reddit:public-json',
        text: `Reddit account flora_sarl has ${Number(data.link_karma || 0)} post karma and ${Number(data.comment_karma || 0)} comment karma.`,
        confidence: 1,
        tags: ['profile-metrics'],
      },
    ];
  },
};

function extractTitles(xml, itemTag) {
  const items = [...xml.matchAll(new RegExp(`<${itemTag}>([\\s\\S]*?)<\\/${itemTag}>`, 'g'))];
  return items
    .map((match) => {
      const titleMatch = match[1].match(/<title>([\s\S]*?)<\/title>/);
      return titleMatch
        ? titleMatch[1]
            .replace(/^<!\[CDATA\[/, '')
            .replace(/\]\]>$/, '')
            .replace(/<!\[CDATA\[|\]\]>/g, '')
            .trim()
        : '';
    })
    .filter(Boolean);
}

export default {
  id: 'medium',
  async collect() {
    const res = await fetch('https://medium.com/feed/@digital_flora', {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DigitalFlora/0.1)' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Medium RSS HTTP ${res.status}`);
    const xml = await res.text();
    const titles = extractTitles(xml, 'item');
    const signals = [
      {
        kind: 'fact',
        source: 'medium:rss',
        text: `Medium RSS feed contains ${titles.length} published story(ies).`,
        confidence: 1,
        tags: ['rss-count'],
      },
    ];
    if (titles.length) {
      signals.push({
        kind: 'fact',
        source: 'medium:rss',
        text: `Latest Medium story: "${titles[0].slice(0, 120)}".`,
        confidence: 1,
        tags: ['latest-story'],
      });
    }
    return signals;
  },
};

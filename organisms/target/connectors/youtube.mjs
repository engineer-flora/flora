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
  id: 'youtube',
  async collect() {
    const res = await fetch(
      'https://www.youtube.com/feeds/videos.xml?channel_id=UCQi8z_EcBK_ZrG8T8_0PcUg',
      {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DigitalFlora/0.1)' },
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!res.ok) throw new Error(`YouTube RSS HTTP ${res.status}`);
    const xml = await res.text();
    const titles = extractTitles(xml, 'entry');
    const signals = [
      {
        kind: 'fact',
        source: 'youtube:rss',
        text: `YouTube channel RSS feed contains ${titles.length} uploaded video(s).`,
        confidence: 1,
        tags: ['rss-count'],
      },
    ];
    if (titles.length) {
      signals.push({
        kind: 'fact',
        source: 'youtube:rss',
        text: `Latest YouTube video: "${titles[0].slice(0, 120)}".`,
        confidence: 1,
        tags: ['latest-video'],
      });
    }
    return signals;
  },
};

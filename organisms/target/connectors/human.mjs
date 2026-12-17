function formatMetricValue(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

export default {
  id: 'human-tasks',
  async collect(context) {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const tasksDir = path.join(context.stateDir, 'tasks');
    if (!fs.existsSync(tasksDir)) return [];
    const files = fs
      .readdirSync(tasksDir)
      .filter((name) => name.endsWith('.json'))
      .sort();
    const signals = [];
    for (const file of files) {
      let task;
      try {
        task = JSON.parse(fs.readFileSync(path.join(tasksDir, file), 'utf8'));
      } catch {
        continue;
      }
      if (!task || task.status !== 'done' || !task.result?.url) continue;
      const platform = String(task.platform || 'unknown').toLowerCase();
      const baseTags = ['human-task', 'external-response', 'published-artifact', 'url', `platform:${platform}`];
      const source = `human:task:${task.id}`;
      signals.push({
        kind: 'fact',
        source,
        text: `Human task ${task.id} completed on ${platform}: ${task.result.url}`,
        confidence: 0.95,
        tags: baseTags,
      });
      if (task.result.note) {
        signals.push({
          kind: 'fact',
          source,
          text: `Human task ${task.id} note: ${task.result.note}`,
          confidence: 0.9,
          tags: [...baseTags, 'note'],
        });
      }
      for (const [key, value] of Object.entries(task.result.metrics || {})) {
        if (value === undefined || value === null || value === '') continue;
        const text = formatMetricValue(value);
        signals.push({
          kind: 'fact',
          source,
          text: `Human-reported ${key} for ${task.result.url}: ${text}`,
          confidence: 0.85,
          tags: ['human-task', 'engagement', 'external-response', `platform:${platform}`, `metric:${key}`],
        });
      }
    }
    return signals;
  },
};

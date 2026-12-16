import fs from 'node:fs';
import path from 'node:path';

export function loadEnvFile(envFile = '.env') {
  const file = path.resolve(envFile);
  if (!fs.existsSync(file)) return {};
  const env = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[trimmed.slice(0, eq).trim()] = value;
  }
  return env;
}

export function resolveLlmConfig(env, { profile, role = 'STEER' } = {}) {
  const candidates = [];
  if (profile) candidates.push(String(profile));
  for (const key of [`${role}_LLM`, 'COMMENT_LLM', 'PIPELINE_LLM', 'ENRICH_LLM']) {
    if (env[key]) candidates.push(String(env[key]));
  }
  for (const rawName of candidates) {
    const name = rawName.trim().toUpperCase();
    const endpoint = env[`LLM_${name}_ENDPOINT`];
    if (!endpoint) continue;
    return {
      profile: name.toLowerCase(),
      endpoint,
      model: env[`LLM_${name}_MODEL`] || 'unknown',
      apiKey: env[`LLM_${name}_API_KEY`] || env[`${name}_API_KEY`] || undefined,
    };
  }
  const endpoint = env.STEER_ENDPOINT || env.LLM_ENDPOINT;
  if (!endpoint) {
    throw new Error('No LLM endpoint configured (set STEER_LLM/COMMENT_LLM profile or LLM endpoint)');
  }
  return {
    profile: 'legacy',
    endpoint,
    model: env.STEER_MODEL || env.LLM_MODEL || 'unknown',
    apiKey: env.STEER_API_KEY || env.LLM_API_KEY || undefined,
  };
}

function stripFences(content) {
  const trimmed = String(content || '').trim();
  if (!trimmed.startsWith('```')) return trimmed;
  return trimmed
    .replace(/^```(?:json|JSON)?\s*/, '')
    .replace(/\s*```$/, '')
    .trim();
}

export async function completeJson(config, { system, user, maxTokens = 600, temperature = 0.2 }) {
  const body = {
    model: config.model,
    temperature,
    max_tokens: maxTokens,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  };
  if (config.endpoint.includes('openrouter')) {
    body.reasoning = { enabled: false };
  }
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    let res;
    let raw;
    try {
      res = await fetch(config.endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
        },
        body: JSON.stringify(body),
      });
      if ((res.status === 429 || res.status >= 500) && attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, Math.min(2000 * 2 ** attempt, 10000)));
        continue;
      }
      raw = await res.text();
    } catch (error) {
      lastError = error;
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, Math.min(2000 * 2 ** attempt, 10000)));
        continue;
      }
      throw error;
    }
    if (!res.ok) throw new Error(`LLM HTTP ${res.status}: ${raw.slice(0, 300)}`);
    const data = JSON.parse(raw);
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      lastError = new Error(`LLM returned no content: ${raw.slice(0, 200)}`);
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, Math.min(2000 * 2 ** attempt, 10000)));
        continue;
      }
      throw lastError;
    }
    return {
      json: JSON.parse(stripFences(content)),
      usage: data.usage || null,
      model: data.model || config.model,
    };
  }
  throw lastError || new Error('LLM request failed after retries');
}

export function roughTokenCount(text) {
  return Math.max(1, Math.ceil(String(text || '').length / 4));
}

export function normalizeUsage(usage, promptText = '', outputText = '') {
  const promptTokens =
    Number(usage?.prompt_tokens ?? usage?.input_tokens ?? 0) || roughTokenCount(promptText);
  const completionTokens =
    Number(usage?.completion_tokens ?? usage?.output_tokens ?? 0) || roughTokenCount(outputText);
  const totalTokens = Number(usage?.total_tokens ?? 0) || promptTokens + completionTokens;
  return { promptTokens, completionTokens, totalTokens };
}

export function addUsage(a, b) {
  return {
    promptTokens: (a?.promptTokens || 0) + (b?.promptTokens || 0),
    completionTokens: (a?.completionTokens || 0) + (b?.completionTokens || 0),
    totalTokens: (a?.totalTokens || 0) + (b?.totalTokens || 0),
    calls: (a?.calls || 0) + (b?.calls || 0),
  };
}

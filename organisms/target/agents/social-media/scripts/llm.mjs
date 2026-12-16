import path from 'node:path';
import { loadEnv, repoRoot } from './lib.mjs';

function firstEnv(env, names) {
  for (const name of names) {
    if (env[name]) return env[name];
  }
  return undefined;
}

export function loadLlmEnv({ envFile, llmEnvFile } = {}) {
  const floraEnv = loadEnv(envFile);
  const extraFile = llmEnvFile || process.env.BAMBOO_ENV_FILE || '/opt/apps/bamboo/.env';
  const extraEnv = loadEnv(path.isAbsolute(extraFile) ? extraFile : path.join(repoRoot, extraFile));
  return { ...extraEnv, ...floraEnv };
}

export function resolveLlmConfig(env, role = 'COMMENT') {
  const selectors = [`${role.toUpperCase()}_LLM`, 'PIPELINE_LLM', 'ENRICH_LLM'];
  for (const selector of selectors) {
    const profile = env[selector];
    if (!profile) continue;
    const name = String(profile).trim().toUpperCase();
    const endpoint = env[`LLM_${name}_ENDPOINT`];
    if (!endpoint) continue;
    return {
      profile: name.toLowerCase(),
      endpoint,
      model: env[`LLM_${name}_MODEL`] || 'qwen2.5:3b',
      apiKey: env[`LLM_${name}_API_KEY`] || env[`${name}_API_KEY`] || undefined,
    };
  }
  const endpoint = env.ENRICH_ENDPOINT || env.LLM_ENDPOINT;
  if (!endpoint) {
    throw new Error('No LLM endpoint configured (set COMMENT_LLM/PIPELINE_LLM profile or ENRICH_ENDPOINT)');
  }
  return {
    profile: 'legacy',
    endpoint,
    model: env.ENRICH_MODEL || env.LLM_MODEL || 'qwen2.5:3b',
    apiKey: firstEnv(env, ['DEEPSEEK_API_KEY', 'OPENAI_API_KEY', 'ENRICH_API_KEY']),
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

export async function completeJson(config, system, user, maxTokens = 1200) {
  const body = {
    model: config.model,
    temperature: 0.35,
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
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(config.endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120000),
    });
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      await new Promise((resolve) => setTimeout(resolve, Math.min(2000 * 2 ** attempt, 15000)));
      continue;
    }
    const raw = await res.text();
    if (!res.ok) throw new Error(`LLM HTTP ${res.status}: ${raw.slice(0, 400)}`);
    const data = JSON.parse(raw);
    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new Error(`LLM returned no content: ${raw.slice(0, 300)}`);
    const parsed = JSON.parse(stripFences(content));
    return { json: parsed, usage: data.usage || null, model: data.model || config.model };
  }
  throw new Error('LLM request failed after retries');
}

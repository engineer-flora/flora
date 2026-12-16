import { completeJson, normalizeUsage, resolveLlmConfig } from '../../../runtime/lib/llm.mjs';

export default {
  name: 'llm',
  async decide({ prompt, config, env, profileOverride }) {
    const llmConfig = resolveLlmConfig(env, {
      profile: profileOverride || config.llm_profile,
      role: 'STEER',
    });
    const result = await completeJson(llmConfig, {
      system: prompt.system,
      user: prompt.user,
      maxTokens: Number(config.max_tokens || 600),
      temperature: Number(config.temperature ?? 0.2),
    });
    const usage = normalizeUsage(
      result.usage,
      prompt.system + prompt.user,
      JSON.stringify(result.json || {}),
    );
    return {
      ok: true,
      unit: 'llm',
      chosen: result.json,
      proposals: [{ id: 'p1', choice: result.json }],
      usage: { ...usage, calls: 1 },
      model: result.model || llmConfig.model,
      profile: llmConfig.profile,
    };
  },
};

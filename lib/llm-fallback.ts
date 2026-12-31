import { generateText } from 'ai';
import { deepseek } from '@ai-sdk/deepseek';
import { openai } from '@ai-sdk/openai';

// Provider/model selection is environment config (Jim's Dec 30 ruling:
// DeepSeek ⇄ OpenAI is a config swap, not a code edit). The defaults below
// preserve the historical production behavior exactly — DeepSeek
// deepseek-v4-flash primary, OpenAI gpt-4o-mini fallback. To run the chat
// brain on the OpenAI route with the model the Phase 1 spike proved out,
// set CLEA_LLM_PRIMARY_PROVIDER=openai and CLEA_LLM_PRIMARY_MODEL=gpt-6-luna
// (an available config value, not a new default — defaults are Jim's call).
type ProviderName = 'deepseek' | 'openai';
const PROVIDERS = { deepseek, openai } as const;

function providerFromEnv(value: string | undefined, fallback: ProviderName): ProviderName {
  return value === 'deepseek' || value === 'openai' ? value : fallback;
}

export function resolveLlmConfig(env: Record<string, string | undefined> = process.env) {
  return {
    primaryProvider: providerFromEnv(env.CLEA_LLM_PRIMARY_PROVIDER, 'deepseek'),
    primaryModel: env.CLEA_LLM_PRIMARY_MODEL || 'deepseek-v4-flash',
    fallbackProvider: providerFromEnv(env.CLEA_LLM_FALLBACK_PROVIDER, 'openai'),
    fallbackModel: env.CLEA_LLM_FALLBACK_MODEL || 'gpt-4o-mini',
  };
}

// Once the primary fails, every other call in the process skips straight to
// the fallback — no auto-retry timer. Stays down until the process restarts
// (manual redeploy/restart = the "manual" reset).
// ponytail: process-lifetime in-memory flag, not persisted — fine for this
// single-instance deployment; a multi-instance/serverless deploy would need
// this in Supabase/Redis instead.
let primaryDown = false;

// ponytail: test-only reset — not exported in prod bundle (tree-shaken),
// but lets unit tests clear the circuit breaker between runs.
export function _resetFallbackState() {
  primaryDown = false;
}

export async function generateTextWithFallback(opts: Record<string, unknown>) {
  const config = resolveLlmConfig();
  const fallbackModel = PROVIDERS[config.fallbackProvider](config.fallbackModel);
  if (primaryDown) {
    // The fallback is the only path left — if it fails, let the error
    // propagate (no further fallback to try).
    return await generateText({ ...opts, model: fallbackModel } as any);
  }
  try {
    return await generateText({ ...opts, model: PROVIDERS[config.primaryProvider](config.primaryModel) } as any);
  } catch (e) {
    console.warn(`[llm-fallback] ${config.primaryProvider} failed, disabling it for rest of process — falling back to ${config.fallbackProvider} until manual restart`, e);
    primaryDown = true;
    return await generateText({ ...opts, model: fallbackModel } as any);
  }
}

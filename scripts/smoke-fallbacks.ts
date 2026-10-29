import 'dotenv/config';
import { callLLM } from '../src/server/lib/llm';
import { getLlmProviderConfig } from '../src/server/config/env';

/**
 * Smoke test for the configured completion runtime.
 *
 * AGY-342: the chain is OpenCode primary -> OpenCode fallback -> surfaced
 * error. There is no Gemini completion backup; a stale GEMINI_API_KEY must
 * not affect this run.
 */
async function runFallbacksSmokeTest(): Promise<void> {
  const config = getLlmProviderConfig();

  console.log(
    `🛡️  Completion runtime: ${config.provider} | [${config.primary}] -> [${config.fallback}]`,
  );

  try {
    console.log('🌊 Sending a minimal completion request...');
    const result = await callLLM('Reply with exactly: ok', {});
    console.log(`\n✅ Completion succeeded: ${String(result).trim().slice(0, 80)}`);
  } catch (error: unknown) {
    const err = error as Error;
    console.error('❌ Completion smoke test failed:', err.message);
    process.exit(1);
  }
}

runFallbacksSmokeTest();

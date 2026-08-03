import 'dotenv/config';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';

async function runFallbacksSmokeTest(): Promise<void> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error('❌ GEMINI_API_KEY environment variable is missing.');
    process.exit(1);
  }

  const primaryModelName = process.env.PRIMARY_MODEL || 'gemini-2.5-flash';
  const fallbackModelName = process.env.FALLBACK_MODEL || 'gemini-2.5-pro';

  console.log(`🛡️  Setting up LLM Fallback Chain: [${primaryModelName}] -> [${fallbackModelName}]`);

  const primaryLlm = new ChatGoogleGenerativeAI({
    model: primaryModelName,
    temperature: 0,
    apiKey,
  });

  const fallbackLlm = new ChatGoogleGenerativeAI({
    model: fallbackModelName,
    temperature: 0,
    apiKey,
  });

  const llmWithFallbacks = primaryLlm.withFallbacks({ fallbacks: [fallbackLlm] });

  try {
    console.log('🌊 Testing streaming with fallbacks configured...');
    const streamEvents = await llmWithFallbacks.streamEvents('Hello! Confirm you are operational.', { version: 'v2' });

    let chunkCount = 0;
    for await (const event of streamEvents) {
      if (event.event === 'on_chat_model_stream') {
        chunkCount++;
        process.stdout.write(event.data.chunk?.content || '');
      }
    }
    console.log(`\n✅ Fallback stream completed successfully (${chunkCount} chunks received).`);
  } catch (error: unknown) {
    const err = error as Error;
    console.error('❌ LLM Fallback smoke test failed:', err.message);
    process.exit(1);
  }
}

runFallbacksSmokeTest();

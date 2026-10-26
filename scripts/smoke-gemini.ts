import 'dotenv/config';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import { DEFAULT_GEMINI_PRIMARY_MODEL } from '../src/server/config/models';

async function runGeminiSmokeTest(): Promise<void> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error('❌ GEMINI_API_KEY environment variable is missing.');
    process.exit(1);
  }

  const modelName = process.env.GEMINI_PRIMARY_MODEL || process.env.PRIMARY_MODEL || DEFAULT_GEMINI_PRIMARY_MODEL;
  console.log(`📡 Connecting to Gemini API model: ${modelName}...`);

  const llm = new ChatGoogleGenerativeAI({
    model: modelName,
    apiKey,
  });

  try {
    console.log('⏳ Sending system and human prompt...');
    const response = await llm.invoke([
      new SystemMessage('You are a helpful engineering assistant.'),
      new HumanMessage("Reply with 'OK' if you receive this message."),
    ]);

    console.log('✅ Response received successfully:');
    console.log(`   Output: ${response.content}`);
  } catch (error: unknown) {
    const err = error as Error;
    console.error('❌ Gemini API test failed:', err.message);
    process.exit(1);
  }
}

runGeminiSmokeTest();

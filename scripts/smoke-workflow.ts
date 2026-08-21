import 'dotenv/config';
import { createOnboardingWorkflow } from '../src/server/agents/onboardingWorkflow.ts';

async function runWorkflowSmokeTest(): Promise<void> {
  console.log('⚙️  Initializing Onboarding Workflow...');
  const workflow = createOnboardingWorkflow();
  const threadId = 'smoke-thread-' + Date.now();
  const config = { configurable: { thread_id: threadId } };

  try {
    // 1. Initialize workflow with mock resume input
    console.log('📥 Invoking initial workflow state with mock resume...');
    await workflow.invoke({ resumeText: 'Mock resume text for CLI testing', messages: [] }, config);

    const initialState = await workflow.getState(config);
    console.log('✅ Initial Profile state created successfully:');
    console.log('   Status:', initialState.values?.profile?.status || 'INCOMPLETE');

    // 2. Stream initial response
    console.log('🌊 Streaming initial response...');
    let stream = await workflow.streamEvents(null, { ...config, version: 'v2' });
    for await (const event of stream) {
      if (event.event === 'on_chat_model_stream') {
        process.stdout.write(event.data.chunk?.content || '');
      }
    }
    console.log('\n--- Initial Stream Complete ---\n');

    // 3. Simulate user response
    console.log('💬 Injecting user message into state...');
    await workflow.updateState(config, {
      messages: [{ role: 'user', content: 'I am looking for a Senior Software Engineer position.' }],
    });

    // 4. Stream response to user message
    console.log('🌊 Streaming model response to user message...');
    stream = await workflow.streamEvents(null, { ...config, version: 'v2' });
    for await (const event of stream) {
      if (event.event === 'on_chat_model_stream') {
        process.stdout.write(event.data.chunk?.content || '');
      }
    }
    console.log('\n--- Follow-up Stream Complete ---\n');

    const finalState = await workflow.getState(config);
    console.log('✅ Final Profile state:');
    console.log('   Status:', finalState.values?.profile?.status || 'INCOMPLETE');
    console.log('   Next Nodes:', finalState.next);
  } catch (error: unknown) {
    const err = error as Error;
    console.error('❌ Workflow smoke test failed:', err.message);
    process.exit(1);
  }
}

runWorkflowSmokeTest();

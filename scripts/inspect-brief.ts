import 'dotenv/config';
import { adminDb } from '../src/server/api/lib/firestore-admin.ts';
import { createOnboardingWorkflow } from '../src/server/agents/onboardingWorkflow.ts';

async function inspectBrief(uid: string) {
  const workflow = createOnboardingWorkflow();
  const state = await workflow.getState({ configurable: { thread_id: uid } });
  console.log('=== SEARCH BRIEF FROM LANGGRAPH CHECKPOINT ===');
  console.log(JSON.stringify(state.values?.profile?.searchBrief, null, 2));
}

inspectBrief('76GH6lb3mehuE0Tz89GaoqMFwlb2').catch(console.error);

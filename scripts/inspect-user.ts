import 'dotenv/config';

import { adminDb } from '../src/server/api/lib/firestore-admin.ts';
import { createOnboardingWorkflow } from '../src/server/agents/onboardingWorkflow.ts';

async function inspectUser(uid: string) {
  console.log(`\n========================================`);
  console.log(`Inspecting Firestore state for UID: ${uid}`);
  console.log(`========================================\n`);

  // 1. user_profiles
  const profileDoc = await adminDb.collection('user_profiles').doc(uid).get();
  if (!profileDoc.exists) {
    console.log(`[user_profiles] No document found for ${uid}`);
  } else {
    console.log(`[user_profiles] Document data:`);
    console.log(JSON.stringify(profileDoc.data(), null, 2));
  }

  // 2. messages subcollection
  const messagesSnap = await adminDb.collection('user_profiles').doc(uid).collection('messages').orderBy('timestamp', 'asc').get();
  console.log(`\n[messages] Total messages: ${messagesSnap.size}`);
  messagesSnap.docs.forEach((doc: any, idx: number) => {
    const data = doc.data();
    console.log(`  [${idx + 1}] (${data.sender}): ${data.text?.substring(0, 100)}...`);
  });

  // 3. checkpoints
  const workflow = createOnboardingWorkflow();
  const state = await workflow.getState({ configurable: { thread_id: uid } });
  console.log(`\n[LangGraph State]`);
  console.log(`  Profile Status:`, state.values?.profile?.status);
  console.log(`  Name:`, state.values?.profile?.name);
  console.log(`  Experience:`, state.values?.profile?.experience ? `${state.values.profile.experience.substring(0, 100)}...` : 'EMPTY');
  console.log(`  Skills:`, state.values?.profile?.skills);
  console.log(`  Next Nodes:`, state.next);
  console.log(`  Active Vector:`, state.values?.active_vector);
  console.log(`  Vectors:`, JSON.stringify(state.values?.vectors, null, 2));
}

const uid = process.argv[2] || '76GH6lb3mehuE0Tz89GaoqMFwlb2';
inspectUser(uid).catch(console.error);

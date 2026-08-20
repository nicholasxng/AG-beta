import dotenv from 'dotenv';
dotenv.config();

import { adminDb, adminStorage } from '../src/server/api/lib/firestore-admin.ts';

async function deleteUserData(uid: string) {
  console.log(`[Reset] Starting full data wipe for user: ${uid}`);

  // 1. Delete Firestore user_profiles doc and subcollections
  try {
    const userProfileRef = adminDb.collection('user_profiles').doc(uid);
    await adminDb.recursiveDelete(userProfileRef);
    console.log(`[Firestore] Deleted user_profiles/${uid} recursively.`);
  } catch (e: any) {
    console.error(`[Firestore] Error deleting user_profiles:`, e.message);
  }

  // 2. Delete Firestore checkpoints
  try {
    const checkpointRef = adminDb.collection('checkpoints').doc(uid);
    await adminDb.recursiveDelete(checkpointRef);
    console.log(`[Firestore] Deleted checkpoints/${uid} recursively.`);
  } catch (e: any) {
    console.warn(`[Firestore] Error deleting checkpoints:`, e.message);
  }

  // 3. Delete seen_jobs
  try {
    const seenJobsQuery = await adminDb.collection('seen_jobs').where('userId', '==', uid).get();
    if (!seenJobsQuery.empty) {
      const batch = adminDb.batch();
      seenJobsQuery.docs.forEach((doc: any) => batch.delete(doc.ref));
      await batch.commit();
      console.log(`[Firestore] Deleted ${seenJobsQuery.size} seen_jobs entries.`);
    } else {
      console.log(`[Firestore] No seen_jobs found for user.`);
    }
  } catch (e: any) {
    console.error(`[Firestore] Error deleting seen_jobs:`, e.message);
  }

  // 4. Delete Storage files
  if (adminStorage) {
    try {
      const bucketName = process.env.FIREBASE_STORAGE_BUCKET || 'ai-career-agency-dev-2026.firebasestorage.app';
      const bucket = adminStorage.bucket(bucketName);
      const [files] = await bucket.getFiles({ prefix: `resumes/${uid}/` });
      if (files.length > 0) {
        await Promise.all(files.map(file => file.delete()));
        console.log(`[Storage] Deleted ${files.length} resume files.`);
      } else {
        console.log(`[Storage] No resume files found in storage.`);
      }
    } catch (e: any) {
      console.warn(`[Storage] Error deleting storage files:`, e.message);
    }
  }

  // 5. Delete Mem0 memories & user entity
  const mem0Key = process.env.MEM0_ATLAS_API_KEY;
  if (mem0Key) {
    try {
      const mem0Res = await fetch(`https://api.mem0.ai/v1/memories/?user_id=${uid}`, {
        method: 'DELETE',
        headers: { Authorization: `Token ${mem0Key}` },
      });
      console.log(`[Mem0] Delete memories response status:`, mem0Res.status);

      const mem0EntityRes = await fetch(`https://api.mem0.ai/v2/entities/user/${uid}/`, {
        method: 'DELETE',
        headers: { Authorization: `Token ${mem0Key}` },
      });
      console.log(`[Mem0] Delete entity (v2) response status:`, mem0EntityRes.status);
    } catch (e: any) {
      console.warn(`[Mem0] Error deleting Mem0 memories:`, e.message);
    }
  }

  console.log(`[Reset] Successfully completed data wipe for user: ${uid}`);
}

const targetUid = process.argv[2] || '76GH6lb3mehuE0Tz89GaoqMFwlb2';
deleteUserData(targetUid).catch(console.error);

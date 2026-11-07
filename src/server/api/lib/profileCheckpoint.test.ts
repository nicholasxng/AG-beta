import { describe, it, expect, beforeEach } from 'vitest';
import { adminDb } from './firestore-admin';
import { readProfileFromCheckpoint } from './profileCheckpoint';

describe('readProfileFromCheckpoint', () => {
  const uid = 'checkpoint-profile-test';

  beforeEach(async () => {
    await adminDb.doc(`checkpoints/${uid}`).delete();
  });

  it('reads profile and resumeText from the serialized checkpoint document', async () => {
    await adminDb.doc(`checkpoints/${uid}`).set({
      checkpointData: JSON.stringify({
        v: 4,
        channel_values: {
          profile: {
            name: 'Nicholas Ng',
            status: 'COMPLETE',
            searchBrief: {
              schemaVersion: 2,
              targetJobs: { exampleRoleTitles: [{ text: 'Technical Program Manager' }] },
            },
          },
          resumeText: 'Nicholas Ng\nTechnical Program Manager',
        },
      }),
    });

    const snapshot = await readProfileFromCheckpoint(uid);
    expect(snapshot?.profile.status).toBe('COMPLETE');
    expect(snapshot?.profile.searchBrief.targetJobs.exampleRoleTitles[0].text).toBe('Technical Program Manager');
    expect(snapshot?.resumeText).toContain('Technical Program Manager');
  });

  it('returns null for a missing checkpoint or malformed payload', async () => {
    expect(await readProfileFromCheckpoint(uid)).toBeNull();

    await adminDb.doc(`checkpoints/${uid}`).set({ checkpointData: '{not-json' });
    expect(await readProfileFromCheckpoint(uid)).toBeNull();
  });
});

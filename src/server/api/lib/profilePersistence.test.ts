import { describe, it, expect, beforeEach } from 'vitest';
import { adminDb } from './firestore-admin';
import { normalizeProfileSnapshot, persistProfileSnapshot } from './profilePersistence';

describe('profilePersistence', () => {
  const uid = 'profile-persistence-test';

  beforeEach(async () => {
    await adminDb.doc(`user_profiles/${uid}`).delete();
  });

  it('persists searchBrief and resumeText into the user_profiles read model', async () => {
    const ok = await persistProfileSnapshot(
      uid,
      {
        name: 'Test Candidate',
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: { exampleRoleTitles: [{ text: 'Technical Program Manager', provenance: 'ai' }] },
        },
        experience: [{ role: 'TPM', company: 'Acme' }],
      },
      { resumeText: 'Nicholas Ng\nTechnical Program Manager', source: 'test' },
    );

    expect(ok).toBe(true);
    const snap = await adminDb.doc(`user_profiles/${uid}`).get();
    const data = snap.data() as any;
    expect(data.status).toBe('COMPLETE');
    expect(data.searchBrief.targetJobs.exampleRoleTitles[0].text).toBe('Technical Program Manager');
    expect(data.experience).toBe(JSON.stringify([{ role: 'TPM', company: 'Acme' }]));
    expect(data.resumeText).toContain('Technical Program Manager');
    expect(data.updatedAt).toBeDefined();
  });

  it('does not clobber an existing searchBrief when the incoming snapshot has none', async () => {
    await adminDb.doc(`user_profiles/${uid}`).set({
      status: 'COMPLETE',
      searchBrief: { schemaVersion: 2, targetJobs: { exampleRoleTitles: [{ text: 'Existing Role' }] } },
    });

    await persistProfileSnapshot(uid, { name: 'Updated Name', status: 'COMPLETE' });

    const snap = await adminDb.doc(`user_profiles/${uid}`).get();
    const data = snap.data() as any;
    expect(data.name).toBe('Updated Name');
    expect(data.searchBrief.targetJobs.exampleRoleTitles[0].text).toBe('Existing Role');
  });

  it('normalizes undefined fields and timestamps', () => {
    const snapshot = normalizeProfileSnapshot({ name: 'N', searchBrief: undefined }, { resumeText: 'R' });
    expect(snapshot).not.toHaveProperty('searchBrief');
    expect(snapshot.resumeText).toBe('R');
    expect(typeof snapshot.updatedAt).toBe('string');
  });
});

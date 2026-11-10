import { describe, it, expect, beforeEach } from 'vitest';
import { adminDb } from './firestore-admin';
import { healProfileSnapshot, normalizeProfileSnapshot, persistProfileSnapshot } from './profilePersistence';

describe('profilePersistence', () => {
  const uid = 'profile-persistence-test';

  beforeEach(async () => {
    await adminDb.doc(`user_profiles/${uid}`).delete();
  });

  it('coerces a JSON-string nextRole to a plain title on write', () => {
    const snapshot = normalizeProfileSnapshot({
      nextRole: JSON.stringify({
        floor_title: 'Technical Program Manager',
        target_title_two_years: 'Lead/Group Program Manager',
      }),
    });

    expect(snapshot.nextRole).toBe('Technical Program Manager');
  });

  it('seeds both role titles from a legacy nextRole before coercing it', () => {
    const snapshot = normalizeProfileSnapshot({
      nextRole: {
        floor_title: 'Technical Program Manager',
        target_title_two_years: 'Lead/Group Program Manager',
      },
      searchBrief: { schemaVersion: 2, targetJobs: { exampleRoleTitles: [] } },
    });

    expect(snapshot.nextRole).toBe('Technical Program Manager');
    const titles = (snapshot.searchBrief.targetJobs.exampleRoleTitles || []).map((role: any) => role.text);
    expect(titles).toEqual(['Technical Program Manager', 'Lead/Group Program Manager']);
  });

  it('persists searchBrief and derived resume into the user_profiles read model', async () => {    const ok = await persistProfileSnapshot(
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
      {
        resume: {
          role: 'Technical Program Manager',
          company: '',
          period: '',
          bullets: ['Led cross-team programs'],
        },
        source: 'test',
      },
    );

    expect(ok).toBe(true);
    const snap = await adminDb.doc(`user_profiles/${uid}`).get();
    const data = snap.data() as any;
    expect(data.status).toBe('COMPLETE');
    expect(data.searchBrief.targetJobs.exampleRoleTitles[0].text).toBe('Technical Program Manager');
    expect(data.experience).toBe(JSON.stringify([{ role: 'TPM', company: 'Acme' }]));
    expect(data.resume.role).toBe('Technical Program Manager');
    expect(data.resume.bullets).toContain('Led cross-team programs');
    expect(data.resumeText).toBeUndefined();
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
    const snapshot = normalizeProfileSnapshot(
      { name: 'N', searchBrief: undefined },
      { resume: { role: 'Engineer', company: '', period: '', bullets: [] } },
    );
    expect(snapshot).not.toHaveProperty('searchBrief');
    expect(snapshot.resume.role).toBe('Engineer');
    expect(snapshot).not.toHaveProperty('resumeText');
    expect(typeof snapshot.updatedAt).toBe('string');
  });

  it('heals only missing fields without overwriting newer profile data', async () => {
    await adminDb.doc(`user_profiles/${uid}`).set({
      name: 'Newer Name',
      status: 'COMPLETE',
      searchBrief: { schemaVersion: 2, targetJobs: { exampleRoleTitles: [{ text: 'Newer Role' }] } },
    });

    const healed = await healProfileSnapshot(uid, {
      searchBrief: { schemaVersion: 2, targetJobs: { exampleRoleTitles: [{ text: 'Stale Role' }] } },
      resume: { role: 'Stale Role', company: '', period: '', bullets: [] },
    });

    expect(healed).toBe(true);
    const snap = await adminDb.doc(`user_profiles/${uid}`).get();
    const data = snap.data() as any;
    expect(data.name).toBe('Newer Name');
    expect(data.searchBrief.targetJobs.exampleRoleTitles[0].text).toBe('Newer Role');
    expect(data.resume.role).toBe('Stale Role');
  });

  it('heals a stale status and missing role context from the checkpoint', async () => {
    await adminDb.doc(`user_profiles/${uid}`).set({
      name: 'Nicholas Ng',
      status: 'VERIFYING',
    });

    const healed = await healProfileSnapshot(uid, {
      status: 'COMPLETE',
      nextRole: {
        floor_title: 'Technical Program Manager',
        target_title_two_years: 'Lead/Group Program Manager',
      },
      experience: [{ role: 'Technical Program Manager', company: 'Acme', period: '2020 - 2024' }],
      skills: ['Program Management'],
    });

    expect(healed).toBe(true);
    const snap = await adminDb.doc(`user_profiles/${uid}`).get();
    const data = snap.data() as any;
    expect(data.status).toBe('COMPLETE');
    expect(data.nextRole).toBe('Technical Program Manager');
    expect(data.experience).toBe(
      JSON.stringify([{ role: 'Technical Program Manager', company: 'Acme', period: '2020 - 2024' }]),
    );
    expect(data.skills).toEqual(['Program Management']);
  });

  it('does not overwrite an existing newer status or role when healing', async () => {
    await adminDb.doc(`user_profiles/${uid}`).set({
      status: 'COMPLETE',
      nextRole: 'Newer Role',
      experience: 'Newer experience',
      skills: ['Newer skill'],
    });

    const healed = await healProfileSnapshot(uid, {
      status: 'COMPLETE',
      nextRole: 'Stale Role',
      experience: 'Stale experience',
      skills: ['Stale skill'],
    });

    expect(healed).toBe(false);
    const snap = await adminDb.doc(`user_profiles/${uid}`).get();
    const data = snap.data() as any;
    expect(data.nextRole).toBe('Newer Role');
    expect(data.experience).toBe('Newer experience');
    expect(data.skills).toEqual(['Newer skill']);
  });

  it('does not write when the fields are already present', async () => {
    await adminDb.doc(`user_profiles/${uid}`).set({
      searchBrief: { schemaVersion: 2 },
      resume: { role: 'Existing', company: '', period: '', bullets: [] },
    });

    const healed = await healProfileSnapshot(uid, {
      searchBrief: { schemaVersion: 2 },
      resume: { role: 'Stale', company: '', period: '', bullets: [] },
    });

    expect(healed).toBe(false);
    const snap = await adminDb.doc(`user_profiles/${uid}`).get();
    expect((snap.data() as any).resume.role).toBe('Existing');
  });
});

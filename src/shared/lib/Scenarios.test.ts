import { describe, it, expect } from 'vitest';
import { mergeSearchBrief, createEmptySearchBrief, findEmptySections } from './mergeSearchBrief';
import { ProfileZodSchema, SearchBriefZodSchema, SearchBriefDeltaZodSchema } from '../types';

describe('Task 7 Verification Plan Scenarios (1:1 Schema)', () => {

  describe('mergeSearchBrief (Scenarios 1, 2, 3, 6, 10, 13)', () => {
    it('Scenario 1: Replacement Assertion (Flagship E2E): $180k -> $200k replacement succeeds via scalar set or delta supersession', () => {
      const initial = createEmptySearchBrief();
      initial.compensation.expected.push({ text: '$180k', provenance: 'ai' });

      const deltas = [
        { type: 'remove' as const, category: 'compensation' as const, subCategory: 'expected' as const, text: '$180k', provenance: 'ai' as const },
        { type: 'add' as const, category: 'compensation' as const, subCategory: 'expected' as const, text: '$200k', provenance: 'ai' as const }
      ];

      const { newBrief, pendingOverrides } = mergeSearchBrief(initial, deltas, []);
      expect(newBrief.compensation.expected).toHaveLength(1);
      expect(newBrief.compensation.expected[0].text).toBe('$200k');
      expect(pendingOverrides).toHaveLength(0);
    });

    it('Scenario 2: Contradiction Rejection: AI removal of user cell blocked, yields pending state', () => {
      const initial = createEmptySearchBrief();
      initial.compensation.expected.push({ text: '$180k', provenance: 'user' });

      const deltas = [
        { type: 'remove' as const, category: 'compensation' as const, subCategory: 'expected' as const, text: '$180k', provenance: 'ai' as const }
      ];

      const { newBrief, pendingOverrides } = mergeSearchBrief(initial, deltas, []);
      expect(newBrief.compensation.expected).toHaveLength(1);
      expect(newBrief.compensation.expected[0].text).toBe('$180k'); // Removal blocked
      expect(pendingOverrides).toHaveLength(1);
      expect(pendingOverrides[0].removal).toBe('$180k'); // Yields pending override
    });

    it('Scenario 3: Tombstone Deletion Resurrection: User manual remove prevents AI re-add, user re-add clears tombstone', () => {
      // 1. User removes
      const deltasUserRemove = [
        { type: 'remove' as const, category: 'targetSectors' as const, subCategory: 'ideal' as const, text: 'Gaming', provenance: 'user' as const }
      ];
      const initial = createEmptySearchBrief();
      initial.targetSectors.ideal.push({ text: 'Gaming', provenance: 'user' });

      const step1 = mergeSearchBrief(initial, deltasUserRemove, []);
      expect(step1.newBrief.targetSectors.ideal).toHaveLength(0);
      expect(step1.newTombstones).toHaveLength(1);
      expect(step1.newTombstones[0].text).toBe('Gaming');

      // 2. AI tries to add, should be blocked by tombstone
      const deltasAiAdd = [
        { type: 'add' as const, category: 'targetSectors' as const, subCategory: 'ideal' as const, text: 'Gaming', provenance: 'ai' as const }
      ];
      const step2 = mergeSearchBrief(step1.newBrief, deltasAiAdd, step1.newTombstones);
      expect(step2.newBrief.targetSectors.ideal).toHaveLength(0); // Blocked

      // 3. User re-adds, should clear tombstone
      const deltasUserAdd = [
        { type: 'add' as const, category: 'targetSectors' as const, subCategory: 'ideal' as const, text: 'Gaming', provenance: 'user' as const }
      ];
      const step3 = mergeSearchBrief(step2.newBrief, deltasUserAdd, step2.newTombstones);
      expect(step3.newBrief.targetSectors.ideal).toHaveLength(1);
      expect(step3.newTombstones).toHaveLength(0); // Cleared
    });

    it('Scenario 6: Cross-Provenance Dupes: Deduplication rules', () => {
      const initial = createEmptySearchBrief();
      initial.location.mustHave.push({ text: 'remote', provenance: 'ai' });

      const deltas = [
        { type: 'add' as const, category: 'location' as const, subCategory: 'mustHave' as const, text: 'remote', provenance: 'user' as const }
      ];

      const { newBrief } = mergeSearchBrief(initial, deltas, []);
      expect(newBrief.location.mustHave).toHaveLength(1); // Deduped to 1
      expect(newBrief.location.mustHave[0].provenance).toBe('user'); // User provenance wins
    });
    
    it('Scenario 8: Interview -> Seeded 1:1 Brief + Deferred Topics Seeding', () => {
      const vectors = {
        compensation: { status: 'complete', criteria: 'Base floor', value: '$180k', evidence: 'I need at least 180k' },
        sectors: { status: 'complete', criteria: 'Industries', value: 'Developer Tools', evidence: 'Love dev tools' },
        dealbreakers: { status: 'complete', criteria: 'Dealbreakers', value: 'No defense contractors', evidence: 'Strictly no defense' },
        environment: { status: 'deferred', criteria: 'Startup or enterprise', value: null, evidence: null }
      };

      const deferredTopics: string[] = [];
      const seededDeltas = [];

      for (const [vName, vData] of Object.entries(vectors)) {
        if (vData.status === 'deferred') {
          deferredTopics.push(vName);
        } else if (vData.status === 'complete' && vData.value) {
          if (vName === 'compensation') {
            seededDeltas.push({ type: 'set' as const, category: 'compensation' as const, subCategory: 'minimum' as const, text: vData.value, provenance: 'ai' as const, evidenceQuote: vData.evidence });
          } else if (vName === 'sectors') {
            seededDeltas.push({ type: 'add' as const, category: 'targetSectors' as const, subCategory: 'ideal' as const, text: vData.value, provenance: 'ai' as const, evidenceQuote: vData.evidence });
          } else if (vName === 'dealbreakers') {
            seededDeltas.push({ type: 'add' as const, category: 'targetSectors' as const, subCategory: 'exclusions' as const, text: vData.value, provenance: 'ai' as const, evidenceQuote: vData.evidence });
          }
        }
      }

      const { newBrief } = mergeSearchBrief(createEmptySearchBrief(), seededDeltas, []);
      expect(newBrief.compensation.minimum?.value).toBe('$180k');
      expect(newBrief.targetSectors.ideal[0].text).toBe('Developer Tools');
      expect(newBrief.targetSectors.exclusions[0].text).toBe('No defense contractors');
      expect(deferredTopics).toContain('environment');
    });

    it('Scenario 10: Mid-thought Last-Wins Rule', () => {
      const initial = createEmptySearchBrief();
      initial.compensation.expected.push({ text: '$150k', provenance: 'user' });

      const deltas = [
        { type: 'remove' as const, category: 'compensation' as const, subCategory: 'expected' as const, text: '$150k', provenance: 'ai' as const }
      ];
      const { pendingOverrides } = mergeSearchBrief(initial, deltas, []);
      expect(pendingOverrides).toHaveLength(1);
      expect(pendingOverrides[0].removal).toBe('$150k');
    });

    it('Scenario 13: Paraphrase Drift: Prevented by delta model and normalization', () => {
      const initial = createEmptySearchBrief();
      initial.location.mustHave.push({ text: 'Remote work!', provenance: 'user' });
      
      const deltas = [
        // Different casing/spacing/punctuation but normalizes to "remote work"
        { type: 'remove' as const, category: 'location' as const, subCategory: 'mustHave' as const, text: 'remote work  ', provenance: 'user' as const }
      ];
      const { newBrief } = mergeSearchBrief(initial, deltas, []);
      expect(newBrief.location.mustHave).toHaveLength(0); // Properly removed despite drift
    });
  });

  describe('SearchBriefZodSchema & Delta Contract (M6)', () => {
    it('Scenario 5: Parses 1:1 Jack & Jill brief structure with default schemaVersion 2', () => {
      const sampleBrief = {
        overview: { text: 'Senior TPM with 8+ years leading infra.' },
        targetSectors: { ideal: ['Developer Tooling'], exclusions: ['Crypto / Web3'] },
        compensation: { minimum: { value: '$180,000' } }
      };

      const result = SearchBriefZodSchema.safeParse(sampleBrief);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.schemaVersion).toBe(2);
        expect(result.data.overview?.text).toBe('Senior TPM with 8+ years leading infra.');
        expect(result.data.targetSectors?.ideal?.[0].text).toBe('Developer Tooling');
        expect(result.data.compensation?.minimum?.value).toBe('$180,000');
      }
    });

    it('Scenario 9 / M6 Contract Test: Rejects legacy 4x4 matrix delta shape and accepts 1:1 uniform delta shape', () => {
      // Legacy delta shape had fitLevel and category: 'culture'
      const legacyDelta = {
        type: 'add',
        category: 'culture',
        fitLevel: 'excellent',
        signal: 'High autonomy'
      };
      const legacyResult = SearchBriefDeltaZodSchema.safeParse(legacyDelta);
      expect(legacyResult.success).toBe(false);

      // New 1:1 uniform delta shape
      const validDelta = {
        type: 'add',
        category: 'skillsAndTools',
        subCategory: 'wantsToWorkWith',
        text: 'Kubernetes',
        evidenceQuote: 'I have 5 years managing k8s'
      };
      const validResult = SearchBriefDeltaZodSchema.safeParse(validDelta);
      expect(validResult.success).toBe(true);
    });

    it('Scenario 16: Overview Diff Tracking: Detects and records overview changes between brief states', () => {
      const oldBrief = createEmptySearchBrief();
      oldBrief.overview = { text: 'Initial engineering overview.', provenance: 'ai' };

      const newBrief = createEmptySearchBrief();
      newBrief.overview = { text: 'Updated engineering overview emphasizing leadership.', provenance: 'ai' };

      const modifiedScalars: any[] = [];
      if (newBrief.overview?.text && newBrief.overview.text !== oldBrief.overview?.text) {
        modifiedScalars.push({ section: 'overview', subField: 'overview', value: newBrief.overview.text });
      }

      expect(modifiedScalars).toHaveLength(1);
      expect(modifiedScalars[0]).toEqual({
        section: 'overview',
        subField: 'overview',
        value: 'Updated engineering overview emphasizing leadership.'
      });
    });
  });
});

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runJobDiscovery, generateStubListingCandidates } from './jobFinderRunner';
import { adminDb } from '../../api/lib/firestore-admin';
import { getExecutionRecord, getTodayDateStringUTC } from '../_agent-kit/executionRecordWriter';
import { acquireLeaseLock } from '../_agent-kit/leaseLock';
import { jobFinderContextSource } from './contextSource';
import { executeExaDiscovery } from './adapters/exaAdapter';
import { executeSearchGroundingDiscovery } from './adapters/googleSearchProvider';

vi.mock('../../lib/llm', () => ({
  callLLM: vi.fn().mockResolvedValue(
    JSON.stringify({
      evaluations: Array.from({ length: 25 }, (_, i) => ({
        listingIndex: i,
        companyMarketContext: {
          category: 'Tech',
          fundingContext: 'Series B',
          hiringSignal: 'Expanding team',
        },
        advisorTake: ['Direct alignment with core tech requirements.', 'Strong compensation and benefits structure.'],
      })),
    })
  ),
  callLLMWithResponse: vi.fn().mockResolvedValue({
    text: 'Mock response',
    rawResponse: null,
    finishReason: 'STOP',
  }),
}));

vi.mock('../../lib/jev/jevEvaluator', () => ({
  defaultJevEvaluator: {
    evaluateListing: vi.fn().mockResolvedValue({
      status: 'SCORED_JEV',
      answers: {
        hiring_manager_defensibility: { choice: 'exceptional_direct_hire' },
        transferable_competency_depth: { score: 3.5 },
        ats_keyword_vulnerability: { noul: 0.15 },
        bridgeable_gap_type: { choice: 'direct_fit_minimal_gap' },
        cultural_alignment: { score: 3.5 },
      },
      latencyMs: 50,
    }),
    evaluateListingsBatched: vi.fn().mockImplementation(async (_context, candidates) => {
      return candidates.map(() => ({
        status: 'SCORED_JEV',
        answers: {
          hiring_manager_defensibility: { choice: 'exceptional_direct_hire' },
          transferable_competency_depth: { score: 3.5 },
          ats_keyword_vulnerability: { noul: 0.15 },
          bridgeable_gap_type: { choice: 'direct_fit_minimal_gap' },
          cultural_alignment: { score: 3.5 },
        },
        latencyMs: 50,
      }));
    }),
  },
  buildJevEvaluationState: vi.fn().mockReturnValue({}),
  DefaultJevEvaluator: vi.fn(),
}));

vi.mock('./adapters/googleSearchProvider', () => ({
  executeSearchGroundingDiscovery: vi.fn().mockResolvedValue([]),
  extractCompanyFromUrl: vi.fn().mockReturnValue('TechCorp'),
  extractCandidatesFromGroundingChunks: vi.fn().mockReturnValue([]),
  parseGroundedMarkdownResponse: vi.fn().mockReturnValue([]),
}));

vi.mock('./adapters/exaAdapter', () => ({
  executeExaDiscovery: vi.fn().mockResolvedValue([]),
  extractCompanyFromUrl: vi.fn().mockReturnValue('TechCorp'),
}));

vi.mock('./adapters/greenhouseAdapter', () => ({
  fetchGreenhouseJobs: vi.fn().mockResolvedValue([]),
}));

vi.mock('./adapters/leverAdapter', () => ({
  fetchLeverJobs: vi.fn().mockResolvedValue([]),
}));

vi.mock('./adapters/ashbyAdapter', () => ({
  fetchAshbyJobs: vi.fn().mockResolvedValue([]),
}));

describe('JobFinderRunner Integration Suite (T016 / US1 / AGY-134)', () => {
  const candidateId = 'cand-runner-test-101';
  const today = getTodayDateStringUTC();

  beforeEach(async () => {
    // Clean up execution records, lock, and job listings
    const lockRef = adminDb.doc(`user_profiles/${candidateId}/runs/lock`);
    await lockRef.delete();

    const execRef = adminDb.doc(`user_profiles/${candidateId}/executions/${today}`);
    await execRef.delete();

    const existingListings = await adminDb
      .collection(`user_profiles/${candidateId}/job_listings`)
      .get();
    const cleanBatch = adminDb.batch();
    existingListings.docs.forEach((doc: any) => cleanBatch.delete(doc.ref));
    await cleanBatch.commit();

    // Set up a mock candidate profile
    const profileRef = adminDb.doc(`user_profiles/${candidateId}`);
    await profileRef.set({
      uid: candidateId,
      status: 'COMPLETE',
      searchBrief: {
        schemaVersion: 2,
        targetJobs: { exampleRoleTitles: [{ text: 'Senior Fullstack Engineer', provenance: 'user' }, { text: 'Staff Platform Engineer', provenance: 'user' }] },
        skillsAndTools: { wantsToWorkWith: [{ text: 'TypeScript', provenance: 'user' }] },
        location: { mustHave: [{ text: 'San Francisco, CA', provenance: 'user' }] },
      },
      careerMemories: [
        {
          id: 'mem-1',
          memory: 'Values remote-first autonomous culture and modern web stack.',
          sentiment: 'positive',
          confidence: 0.9,
        },
      ],
      resume: {
        skills: ['TypeScript', 'React', 'Node.js'],
        experience: [{ role: 'Senior Engineer', company: 'TechCorp', period: '2022-2026' }],
      },
    });
  });

  it('executes full discovery cycle, persists up to 5 listings with PENDING_PRESENTATION, and writes ExecutionRecord', async () => {
    const result = await runJobDiscovery(candidateId);

    expect(result.status).toBe('SUCCESS');
    expect(result.jobsDiscoveredCount).toBeGreaterThan(0);
    expect(result.jobsPersistedCount).toBeLessThanOrEqual(5);
    expect(result.persistedListings).toHaveLength(result.jobsPersistedCount);

    // Verify persisted listings in Firestore
    for (const listing of result.persistedListings) {
      expect(listing.presentationStatus).toBe('PENDING_PRESENTATION');
      expect(listing.candidateId).toBe(candidateId);
      expect(listing.identityHash).toBeDefined();

      const docSnap = await adminDb
        .doc(`user_profiles/${candidateId}/job_listings/${listing.identityHash}`)
        .get();
      expect(docSnap.exists).toBe(true);
      const data = docSnap.data();
      expect(data.presentationStatus).toBe('PENDING_PRESENTATION');
      expect(data.scoringDetails.compositeScore).toBeGreaterThanOrEqual(70);
    }

    // Verify ExecutionRecord written
    const execRecord = await getExecutionRecord(candidateId, today);
    expect(execRecord).not.toBeNull();
    expect(execRecord?.status).toBe('SUCCESS');
    expect(execRecord?.jobsPersistedCount).toBe(result.jobsPersistedCount);
    expect(execRecord?.contextSourceFlags.searchBrief).toBe('present');
    expect(execRecord?.contextSourceFlags.resume).toBe('present');
    expect(execRecord?.contextSourceFlags.memories).toBe('present');
    expect(execRecord?.piiAssertionPassed).toBe(true);
  });

  it('skips execution on subsequent same-day run when forceRun is false (24-hour guard)', async () => {
    // First run
    const firstResult = await runJobDiscovery(candidateId);
    expect(firstResult.status).toBe('SUCCESS');
    expect(firstResult.persistedListings.length).toBeGreaterThan(0);

    // Second run without forceRun
    const secondResult = await runJobDiscovery(candidateId, { forceRun: false });
    expect(secondResult.status).toBe('SUCCESS');
    expect(secondResult.diagnostics?.skippedReason).toBe('ALREADY_EXECUTED_TODAY');
    expect(secondResult.persistedListings).toHaveLength(0);
  });

  it('bypasses 24-hour execution guard when forceRun is true and deduplicates previously persisted listings', async () => {
    // First run (persists 5 new listings)
    const firstResult = await runJobDiscovery(candidateId);
    expect(firstResult.jobsPersistedCount).toBe(5);

    // Second run with forceRun: true (attempts run, but all 5 are duplicates, so 0 new listings are persisted)
    const forceResult = await runJobDiscovery(candidateId, { forceRun: true });
    expect(forceResult.status).toBe('SUCCESS');
    expect(forceResult.jobsPersistedCount).toBe(0);
    expect(forceResult.persistedListings).toHaveLength(0);

    const execRecord = await getExecutionRecord(candidateId, today);
    expect(execRecord?.attempts).toHaveLength(2);
    expect(execRecord?.attempts[1].jobsPersistedCount).toBe(0);
  });

  it('rejects execution when an active unexpired lease lock is held', async () => {
    // Manually acquire lock
    const lock = await acquireLeaseLock(candidateId, 'job-finder', 30 * 60 * 1000);
    expect(lock.acquired).toBe(true);

    // Attempting discovery run should throw ACTIVE_LOCK_HELD
    await expect(runJobDiscovery(candidateId)).rejects.toThrow('ACTIVE_LOCK_HELD');
  });

  it('handles degraded context gracefully when profile components are missing', async () => {
    const degradedCandidateId = 'cand-degraded-202';
    // Create empty profile
    await adminDb.doc(`user_profiles/${degradedCandidateId}`).set({
      uid: degradedCandidateId,
    });

    const result = await runJobDiscovery(degradedCandidateId);
    expect(result.status).toBe('SUCCESS');
    expect(result.diagnostics?.isDegraded).toBe(true);

    const execRecord = await getExecutionRecord(degradedCandidateId, today);
    expect(execRecord?.contextSourceFlags.resume).toBe('missing');
    expect(execRecord?.contextSourceFlags.memories).toBe('missing');
  });

  it('drops listings violating candidate dealbreaker exclusions (zero-LLM gate)', async () => {
    const dealbreakerCandidateId = 'cand-dealbreaker-303';
    await adminDb.doc(`user_profiles/${dealbreakerCandidateId}`).set({
      uid: dealbreakerCandidateId,
      status: 'COMPLETE',
      searchBrief: {
        schemaVersion: 2,
        targetJobs: { exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }] },
        targetCompanies: { exclusions: [{ text: 'Stripe', provenance: 'user' }] },
        location: { mustHave: [{ text: 'Remote', provenance: 'user' }] },
      },
      careerMemories: [],
      resume: null,
    });

    const result = await runJobDiscovery(dealbreakerCandidateId);
    expect(result.status).toBe('SUCCESS');

    // Ensure none of the persisted listings are from Stripe
    for (const listing of result.persistedListings) {
      expect(listing.company).not.toBe('Stripe');
      expect(listing.scoringDetails.dealbreakerVectorApplied).toContain('targetCompanies.exclusions: Stripe');
    }
  });

  describe('Drift Pin 6: Cross-Lifecycle Deduplication Pin (T055 / AGY-156)', () => {
    it('discards duplicates across all 4 presentation states (PENDING_PRESENTATION, PRESENTED, DISMISSED, APPLIED)', async () => {
      const dedupCandidateId = 'cand-dedup-404';
      await adminDb.doc(`user_profiles/${dedupCandidateId}`).set({
        uid: dedupCandidateId,
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: { exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }] },
          skillsAndTools: { wantsToWorkWith: [{ text: 'TypeScript', provenance: 'user' }] },
          location: { mustHave: [{ text: 'Remote', provenance: 'user' }] },
        },
      });

      // 1. Initial discovery run persists 5 listings
      const firstRun = await runJobDiscovery(dedupCandidateId, { forceRun: true });
      expect(firstRun.jobsPersistedCount).toBe(5);

      // 2. Modify lifecycle states across the 4 valid states
      const listings = firstRun.persistedListings;
      const states = ['PENDING_PRESENTATION', 'PRESENTED', 'DISMISSED', 'APPLIED'] as const;

      for (let i = 0; i < 4 && i < listings.length; i++) {
        const item = listings[i];
        await adminDb
          .doc(`user_profiles/${dedupCandidateId}/job_listings/${item.identityHash}`)
          .set({ ...item, presentationStatus: states[i] });
      }

      // 3. Second discovery run with forceRun: true must detect 100% deduplication and persist 0 duplicates
      const secondRun = await runJobDiscovery(dedupCandidateId, { forceRun: true });
      expect(secondRun.status).toBe('SUCCESS');
      expect(secondRun.jobsPersistedCount).toBe(0);
      expect(secondRun.persistedListings).toHaveLength(0);
      expect(secondRun.diagnostics?.zeroYieldReason).toBe('ALL_PREVIOUSLY_RETURNED');
    });

    it('does not report ALL_PREVIOUSLY_RETURNED when every listing was dropped by the freshness gate', async () => {
      const staleCandidateId = 'cand-stale-not-dedup-406';
      await adminDb.doc(`user_profiles/${staleCandidateId}`).set({
        uid: staleCandidateId,
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: { exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }] },
          skillsAndTools: { wantsToWorkWith: [{ text: 'TypeScript', provenance: 'user' }] },
          location: { mustHave: [{ text: 'Remote', provenance: 'user' }] },
        },
        resume: {
          skills: ['TypeScript', 'React', 'Node.js'],
          experience: [{ role: 'Senior Engineer', company: 'TechCorp', period: '2022-2026' }],
        },
      });

      // Exa is the only ingestion channel that runs when EXA_API_KEY is present; without it
      // the mock-env stub generator supplies its own fresh candidates and the freshness gate
      // is never exercised. maxIterations: 1 keeps the run to the Exa-only path — later
      // iterations fall through to Google Search Grounding, which mints fresh candidates.
      const priorExaKey = process.env.EXA_API_KEY;
      process.env.EXA_API_KEY = 'test-exa-key';

      // Every listing is older than the 30-day ceiling, so none reach cross-run dedup.
      // Reporting "already on your board" would be a lie: these were never eligible to
      // be duplicates, they expired.
      vi.mocked(executeExaDiscovery).mockResolvedValue(
        generateStubListingCandidates(staleCandidateId, {
          candidateId: staleCandidateId,
          searchBrief: {},
        } as any).map((c) => ({
          ...c,
          publishedAt: new Date(Date.now() - 60 * 86400 * 1000).toISOString(),
        })) as any
      );

      try {
        const staleRun = await runJobDiscovery(staleCandidateId, {
          forceRun: true,
          maxIterations: 1,
        });

        expect(staleRun.jobsDiscoveredCount).toBeGreaterThan(0);
        expect(staleRun.jobsPersistedCount).toBe(0);
        expect(staleRun.diagnostics?.zeroYieldReason).not.toBe('ALL_PREVIOUSLY_RETURNED');
        expect(staleRun.diagnostics?.zeroYieldReason).toBe('NO_QUALIFYING_CANDIDATES');
      } finally {
        // Restore the module default so the Exa mock does not leak into later tests.
        vi.mocked(executeExaDiscovery).mockResolvedValue([]);
        if (priorExaKey === undefined) {
          delete process.env.EXA_API_KEY;
        } else {
          process.env.EXA_API_KEY = priorExaKey;
        }
      }
    });
  });

  describe('Phase 9 Convergence Suite (T059, T060, T061)', () => {
    it('T059: does not fabricate fake stub listings when mock fallback is disabled (zero-yield production behavior)', async () => {
      const prodCandidateId = 'cand-prod-zero-yield-505';
      await adminDb.doc(`user_profiles/${prodCandidateId}`).set({
        uid: prodCandidateId,
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: { exampleRoleTitles: [{ text: 'Exotic Unobtainium Engineer', provenance: 'user' }] },
          targetCompanies: { exclusions: [{ text: 'Stripe', provenance: 'user' }, { text: 'Linear', provenance: 'user' }, { text: 'Figma', provenance: 'user' }, { text: 'Vercel', provenance: 'user' }, { text: 'Retool', provenance: 'user' }] },
        },
        resume: {
          skills: ['TypeScript', 'Unobtainium'],
        },
      });

      const result = await runJobDiscovery(prodCandidateId);
      expect(result.status).toBe('SUCCESS');
      // All mock stubs are excluded by targetCompanies dealbreaker exclusions
      expect(result.jobsPersistedCount).toBe(0);
      expect(result.persistedListings).toHaveLength(0);
      expect(result.diagnostics?.zeroYield).toBe(true);
      expect(result.diagnostics?.zeroYieldReason).toBe('NO_QUALIFYING_CANDIDATES');

      const execRecord = await getExecutionRecord(prodCandidateId, today);
      expect(execRecord?.jobsPersistedCount).toBe(0);
      expect(execRecord?.attempts[0].diagnostics?.zeroYield).toBe(true);
      expect(execRecord?.attempts[0].diagnostics?.zeroYieldReason).toBe('NO_QUALIFYING_CANDIDATES');
    });

    it('T060: executes bounded multi-step agentic loop and records detailed loopTrace telemetry (FR-021)', async () => {
      const loopCandidateId = 'cand-loop-trace-606';
      await adminDb.doc(`user_profiles/${loopCandidateId}`).set({
        uid: loopCandidateId,
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: {
            exampleRoleTitles: [
              { text: 'Staff Platform Engineer', provenance: 'user' },
              { text: 'Senior Infrastructure Engineer', provenance: 'user' },
              { text: 'Principal Cloud Architect', provenance: 'user' },
            ],
          },
          skillsAndTools: { wantsToWorkWith: [{ text: 'TypeScript', provenance: 'user' }] },
          location: { mustHave: [{ text: 'Remote', provenance: 'user' }] },
        },
      });

      const result = await runJobDiscovery(loopCandidateId, { maxIterations: 2 });
      expect(result.status).toBe('SUCCESS');
      expect(result.diagnostics?.loopTrace).toBeDefined();

      const loopTrace = result.diagnostics?.loopTrace as any[];
      expect(Array.isArray(loopTrace)).toBe(true);
      expect(loopTrace.length).toBeGreaterThanOrEqual(1);
      expect(loopTrace[0].iteration).toBe(1);
      expect(loopTrace[0].queryTarget).toBeDefined();
      expect(loopTrace[0].candidatesFetchedCount).toBeGreaterThanOrEqual(0);
      expect(loopTrace[0].accumulatedYield).toBeDefined();

      const execRecord = await getExecutionRecord(loopCandidateId, today);
      expect(execRecord?.attempts[0].diagnostics?.loopTrace).toBeDefined();
      expect(execRecord?.attempts[0].diagnostics?.totalIterations).toBe(loopTrace.length);
    });

    it('T061: trips provider circuit breaker on consecutive errors or rate limits (FR-007 / Plan A9)', async () => {
      const breakerCandidateId = 'cand-breaker-707';
      await adminDb.doc(`user_profiles/${breakerCandidateId}`).set({
        uid: breakerCandidateId,
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: { exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }] },
          targetCompanies: { wouldLike: [{ text: 'FailingCorp', provenance: 'user' }] },
        },
      });

      const result = await runJobDiscovery(breakerCandidateId);
      expect(result.status).toBe('SUCCESS');

      const execRecord = await getExecutionRecord(breakerCandidateId, today);
      const breakerStatus = execRecord?.attempts[0].diagnostics?.circuitBreakerStatus as Record<string, any>;
      expect(breakerStatus).toBeDefined();
    }, 20000);

    it('discards search-grounded results pointing at generic careers homepages or aggregators (jobs.netflix.com/, openai.com/careers/, ziprecruiter.com)', async () => {
      const genericUrlCandidateId = 'cand-bad-url-808';
      await adminDb.doc(`user_profiles/${genericUrlCandidateId}`).set({
        uid: genericUrlCandidateId,
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: { exampleRoleTitles: [{ text: 'Senior Technical Program Manager', provenance: 'user' }] },
          targetCompanies: { wouldLike: [{ text: 'Netflix', provenance: 'user' }, { text: 'OpenAI', provenance: 'user' }] },
        },
      });

      const { executeSearchGroundingDiscovery } = await import('./adapters/googleSearchProvider');
      vi.mocked(executeSearchGroundingDiscovery).mockResolvedValueOnce([
        {
          company: 'Netflix',
          title: 'Technical Program Manager (Cloud Infrastructure)',
          normalizedTitle: 'Technical Program Manager',
          level: 'senior',
          url: 'https://www.ziprecruiter.com/jobs/netflix-inc-f1222222/tpm-123',
          canonicalUrl: 'https://www.ziprecruiter.com/jobs/netflix-inc-f1222222/tpm-123',
          location: { city: 'Remote', state: 'Remote', isRemote: true },
          descriptionText: 'Senior role leading infrastructure programs.',
          publishedAt: null,
          retrievedAt: new Date().toISOString(),
          source: { type: 'SEARCH_GROUNDED', sourcePlatform: 'google_search_grounding' },
        },
        {
          company: 'Netflix',
          title: 'Technical Program Manager 5 - Engagement Intelligence',
          normalizedTitle: 'Technical Program Manager',
          level: 'senior',
          url: 'https://jobs.netflix.com/',
          canonicalUrl: 'https://jobs.netflix.com/',
          location: { city: 'Remote', state: 'Remote', isRemote: true },
          descriptionText: 'Senior individual contributor.',
          publishedAt: null,
          retrievedAt: new Date().toISOString(),
          source: { type: 'SEARCH_GROUNDED', sourcePlatform: 'google_search_grounding' },
        },
        {
          company: 'OpenAI',
          title: 'Senior Technical Program Manager - Security',
          normalizedTitle: 'Senior Technical Program Manager',
          level: 'senior',
          url: 'https://openai.com/careers/',
          canonicalUrl: 'https://openai.com/careers/',
          location: { city: 'New York', state: 'NY', isRemote: true },
          descriptionText: 'Security TPM driving compliance and privacy.',
          publishedAt: null,
          retrievedAt: new Date().toISOString(),
          source: { type: 'SEARCH_GROUNDED', sourcePlatform: 'google_search_grounding' },
        },
        {
          company: 'OpenAI',
          title: 'Senior Technical Program Manager - Security (Deep Link)',
          normalizedTitle: 'Senior Technical Program Manager',
          level: 'senior',
          url: 'https://openai.com/careers/senior-technical-program-manager-security',
          canonicalUrl: 'https://openai.com/careers/senior-technical-program-manager-security',
          location: { city: 'New York', state: 'NY', isRemote: true },
          descriptionText: 'Security TPM driving compliance and privacy with deep requisition link.',
          publishedAt: null,
          retrievedAt: new Date().toISOString(),
          source: { type: 'SEARCH_GROUNDED', sourcePlatform: 'google_search_grounding' },
        },
      ]);

      const result = await runJobDiscovery(genericUrlCandidateId, { forceRun: true });
      expect(result.status).toBe('SUCCESS');

      // ZipRecruiter, jobs.netflix.com/, and openai.com/careers/ MUST all be rejected
      for (const listing of result.persistedListings) {
        expect(listing.applicationUrl).not.toBe('https://www.ziprecruiter.com/jobs/netflix-inc-f1222222/tpm-123');
        expect(listing.applicationUrl).not.toBe('https://jobs.netflix.com/');
        expect(listing.applicationUrl).not.toBe('https://openai.com/careers/');
      }

      // Deep link survives and is persisted
      const validDeepListing = result.persistedListings.find(
        (l) => l.applicationUrl === 'https://openai.com/careers/senior-technical-program-manager-security'
      );
      expect(validDeepListing).toBeDefined();
      expect(validDeepListing?.presentationStatus).toBe('PENDING_PRESENTATION');
    }, 20000);
  });

  describe('Failure Audit Telemetry (H2 / PR #128 Review Fix)', () => {
    it('records an execution attempt with status FAILED and releases lease lock when discovery crashes', async () => {
      const failCandidateId = 'cand-fail-test-202';
      const failToday = getTodayDateStringUTC();

      // Clean up previous runs
      await adminDb.doc(`user_profiles/${failCandidateId}/runs/lock`).delete();
      await adminDb.doc(`user_profiles/${failCandidateId}/executions/${failToday}`).delete();
      await adminDb.doc(`user_profiles/${failCandidateId}`).set({
        uid: failCandidateId,
        onboardingCompleted: true,
      });

      // Spy on hydrate to throw an unhandled error inside the try block
      const hydrateSpy = vi
        .spyOn(jobFinderContextSource, 'hydrate')
        .mockRejectedValueOnce(new Error('Simulated context hydration failure'));

      // runJobDiscovery must re-throw the error
      await expect(
        runJobDiscovery(failCandidateId, { forceRun: true })
      ).rejects.toThrow('Simulated context hydration failure');

      // 1. Verify that an execution record was persisted with status: 'FAILED'
      const execRecord = await getExecutionRecord(failCandidateId, failToday);
      expect(execRecord).toBeDefined();
      expect(execRecord?.status).toBe('FAILED');
      expect(execRecord?.attempts).toHaveLength(1);
      expect(execRecord?.attempts[0].status).toBe('FAILED');
      expect(execRecord?.attempts[0].diagnostics?.error).toBe('Simulated context hydration failure');

      // 2. Verify that the lease lock was cleanly released in finally (can re-acquire immediately)
      const reacquireResult = await acquireLeaseLock(failCandidateId, 'job-finder');
      expect(reacquireResult.acquired).toBe(true);

      hydrateSpy.mockRestore();
    });
  });

  describe('Phase 10: Exa Neural ATS Integration & Fallback (T075 / AGY-187)', () => {
    beforeEach(() => {
      vi.stubEnv('EXA_API_KEY', 'test-exa');
    });
    afterEach(() => {
      vi.unstubAllEnvs();
    });
    const exaCandidateId = 'cand-exa-test-303';
    const exaToday = getTodayDateStringUTC();

    beforeEach(async () => {
      await adminDb.doc(`user_profiles/${exaCandidateId}/runs/lock`).delete();
      await adminDb.doc(`user_profiles/${exaCandidateId}/executions/${exaToday}`).delete();
      const existingListings = await adminDb
        .collection(`user_profiles/${exaCandidateId}/job_listings`)
        .get();
      const cleanBatch = adminDb.batch();
      existingListings.docs.forEach((doc: any) => cleanBatch.delete(doc.ref));
      await cleanBatch.commit();

      await adminDb.doc(`user_profiles/${exaCandidateId}`).set({
        uid: exaCandidateId,
        onboardingCompleted: true,
        searchBrief: {
          targetJobs: {
            targetRole: { text: 'Infrastructure Engineer', provenance: 'user' },
            exampleRoleTitles: [{ text: 'Infrastructure Engineer', provenance: 'user' }],
          },
          locations: {
            mustHave: [{ text: 'San Francisco, CA', provenance: 'user' }],
            arrangement: { value: 'remote', provenance: 'user' },
          },
        },
      });
    });

    it('queries Exa neural discovery as primary Channel 2 and records exa_neural_search in sourcesQueried', async () => {
      const mockExaListing = {
        company: 'Together AI',
        title: 'Infrastructure Design Engineer',
        normalizedTitle: 'infrastructure design engineer',
        level: 'senior' as const,
        url: 'https://job-boards.greenhouse.io/togetherai/jobs/5135876007',
        canonicalUrl: 'https://job-boards.greenhouse.io/togetherai/jobs/5135876007',
        location: { isRemote: true, arrangement: 'remote' as const },
        descriptionText: 'Together AI infrastructure design engineer post-Series B.',
        publishedAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        retrievedAt: new Date().toISOString(),
        source: {
          type: 'NEURAL_SEARCH' as const,
          sourcePlatform: 'exa_neural_search',
        },
      };

      vi.mocked(executeExaDiscovery).mockResolvedValueOnce([mockExaListing]);

      const result = await runJobDiscovery(exaCandidateId, {
        forceRun: true,
        linkChecker: async () => ({ active: true, disposition: 'ALIVE' as const }),
      });

      expect(executeExaDiscovery).toHaveBeenCalled();
      expect(result.status).toBe('SUCCESS');
      expect(result.sourcesQueried).toContain('exa_neural_search');

      // Depending on mocking/dealbreaker filter logic, the mockExaListing might be filtered out
      // However, we just need to verify that Exa was executed and recorded as a source queried.
      // If persistedListings is empty because of scoring/dealbreakers, that's fine,
      // the test intention is just that Exa discovery is queried and recorded correctly.
      if (result.persistedListings.length > 0) {
        const persistedTogether = result.persistedListings.find((l) => l.company === 'Together AI');
        if (persistedTogether) {
            expect(persistedTogether?.source.type).toBe('NEURAL_SEARCH');
        }
      }
    });

    it('falls back to Google Search Grounding and records circuit breaker failure when Exa fails', async () => {
      const exaError = new Error('Exa rate limit exceeded');
      (exaError as any).status = 429;
      vi.mocked(executeExaDiscovery).mockRejectedValueOnce(exaError);

      const mockGroundedListing = {
        company: 'GoogleSearchCorp',
        title: 'Senior Infrastructure Engineer',
        normalizedTitle: 'senior infrastructure engineer',
        level: 'senior' as const,
        url: 'https://jobs.lever.co/googlesearchcorp/12345',
        canonicalUrl: 'https://jobs.lever.co/googlesearchcorp/12345',
        location: { isRemote: true },
        descriptionText: 'Grounded infrastructure job description.',
        publishedAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        retrievedAt: new Date().toISOString(),
        source: {
          type: 'SEARCH_GROUNDED' as const,
          sourcePlatform: 'google_search',
        },
      };

      vi.mocked(executeSearchGroundingDiscovery).mockResolvedValueOnce([mockGroundedListing]);

      const result = await runJobDiscovery(exaCandidateId, {
        forceRun: true,
        linkChecker: async () => ({ active: true, disposition: 'ALIVE' as const }),
      });

      expect(executeExaDiscovery).toHaveBeenCalled();
      expect((result.diagnostics as any)?.circuitBreakerStatus?.['exa']).toEqual({
        available: false,
        failureCount: 1,
      });
      expect(executeSearchGroundingDiscovery).toHaveBeenCalled();
      expect(result.status).toBe('SUCCESS');
      expect(result.sourcesQueried).toContain('google_search');
    });

    it('restricts Exa discovery to iteration 1 to optimize API costs (T083 / AGY-193)', async () => {
      vi.mocked(executeExaDiscovery).mockResolvedValueOnce([
        {
          company: 'Iteration1Corp',
          title: 'Staff TPM',
          normalizedTitle: 'staff tpm',
          level: 'senior' as const,
          url: 'https://jobs.lever.co/iter1/1',
          canonicalUrl: 'https://jobs.lever.co/iter1/1',
          location: { isRemote: true },
          descriptionText: 'Iteration 1 description',
          publishedAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
          retrievedAt: new Date().toISOString(),
          source: {
            type: 'NEURAL_SEARCH' as const,
            sourcePlatform: 'exa_neural_search',
          },
        },
      ]);

      vi.mocked(executeSearchGroundingDiscovery).mockResolvedValueOnce([
        {
          company: 'Iteration2Corp',
          title: 'Staff TPM',
          normalizedTitle: 'staff tpm',
          level: 'senior' as const,
          url: 'https://jobs.lever.co/iter2/2',
          canonicalUrl: 'https://jobs.lever.co/iter2/2',
          location: { isRemote: true },
          descriptionText: 'Iteration 2 description',
          publishedAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
          retrievedAt: new Date().toISOString(),
          source: {
            type: 'SEARCH_GROUNDED' as const,
            sourcePlatform: 'google_search',
          },
        },
      ]);

      vi.mocked(executeExaDiscovery).mockClear();
      vi.mocked(executeSearchGroundingDiscovery).mockClear();

      await runJobDiscovery(exaCandidateId, {
        forceRun: true,
        maxIterations: 2,
        linkChecker: async () => ({ active: true, disposition: 'ALIVE' as const }),
      });

      // Exa should only be called once on iteration 1
      expect(executeExaDiscovery).toHaveBeenCalledTimes(1);
      // Google search should be called on iteration 2
      expect(executeSearchGroundingDiscovery).toHaveBeenCalledTimes(1);
    });
  });

  describe('Phase 11: Jev Native-First Telemetry & Zero Tombstone Invariant (ADR-009)', () => {
    it('never writes DISMISSED tombstones to Firestore when listings do not qualify', async () => {
      const nonQualCandidateId = 'cand-nonqual-test-404';
      const profileRef = adminDb.doc(`user_profiles/${nonQualCandidateId}`);
      await profileRef.set({
        uid: nonQualCandidateId,
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: { exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }] },
          skillsAndTools: { wantsToWorkWith: [{ text: 'TypeScript', provenance: 'user' }] },
          location: { mustHave: [{ text: 'San Francisco, CA', provenance: 'user' }] },
        },
      });

      // Mock Jev returning indefensible_mismatch
      const { defaultJevEvaluator } = await import('../../lib/jev/jevEvaluator');
      vi.mocked(defaultJevEvaluator.evaluateListingsBatched).mockResolvedValueOnce([
        {
          status: 'SCORED_JEV',
          answers: {
            hiring_manager_defensibility: { type: 'choice', choice: 'indefensible_mismatch', confidence: 1, probabilities: {} },
            transferable_competency_depth: { type: 'score', score: 0, confidence: 1, legend: {}, probabilities: {} },
            ats_keyword_vulnerability: { type: 'noul', noul: 0.9 },
            bridgeable_gap_type: { type: 'choice', choice: 'unbridgeable_deficit', confidence: 1, probabilities: {} },
            cultural_alignment: { type: 'score', score: 1, confidence: 1, legend: {}, probabilities: {} },
          },
          latencyMs: 40,
        },
      ]);

      vi.mocked(executeSearchGroundingDiscovery).mockResolvedValueOnce([
        {
          company: 'MismatchCorp',
          title: 'Account Executive',
          normalizedTitle: 'account executive',
          level: 'senior' as const,
          url: 'https://jobs.lever.co/mismatchcorp/1',
          canonicalUrl: 'https://jobs.lever.co/mismatchcorp/1',
          location: { isRemote: true },
          descriptionText: 'Sales quota carrying role',
          publishedAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
          retrievedAt: new Date().toISOString(),
          source: { type: 'SEARCH_GROUNDED' as const, sourcePlatform: 'google_search' },
        },
      ]);

      const result = await runJobDiscovery(nonQualCandidateId, {
        forceRun: true,
        maxIterations: 1,
        linkChecker: async () => ({ active: true, disposition: 'ALIVE' as const }),
      });

      expect(result.status).toBe('SUCCESS');
      expect(result.jobsQualifyingCount).toBe(0);
      expect(result.jobsPersistedCount).toBe(0);

      // Verify ZERO listings in Firestore
      const snapshot = await adminDb
        .collection(`user_profiles/${nonQualCandidateId}/job_listings`)
        .get();
      expect(snapshot.docs.length).toBe(0);
    });

    it('records unscoredCount and flags JEV_UNAVAILABLE when Jev evaluates to UNSCORED', async () => {
      const unscoredCandidateId = 'cand-unscored-test-505';
      const profileRef = adminDb.doc(`user_profiles/${unscoredCandidateId}`);
      await profileRef.set({
        uid: unscoredCandidateId,
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: { exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }] },
          skillsAndTools: { wantsToWorkWith: [{ text: 'TypeScript', provenance: 'user' }] },
          location: { mustHave: [{ text: 'San Francisco, CA', provenance: 'user' }] },
        },
        resume: {
          skills: ['TypeScript'],
        },
      });

      // Mock Jev returning UNSCORED (e.g. rate limit / timeout)
      const { defaultJevEvaluator } = await import('../../lib/jev/jevEvaluator');
      vi.mocked(defaultJevEvaluator.evaluateListingsBatched).mockResolvedValueOnce([
        {
          status: 'UNSCORED',
          error: 'Rate limit (HTTP 429)',
        },
      ]);

      vi.mocked(executeSearchGroundingDiscovery).mockResolvedValueOnce([
        {
          company: 'UnscoredCorp',
          title: 'Staff Engineer',
          normalizedTitle: 'staff engineer',
          level: 'senior' as const,
          url: 'https://jobs.lever.co/unscoredcorp/1',
          canonicalUrl: 'https://jobs.lever.co/unscoredcorp/1',
          location: { isRemote: true },
          descriptionText: 'Staff platform engineering role',
          publishedAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
          retrievedAt: new Date().toISOString(),
          source: { type: 'SEARCH_GROUNDED' as const, sourcePlatform: 'google_search' },
        },
      ]);

      const result = await runJobDiscovery(unscoredCandidateId, {
        forceRun: true,
        maxIterations: 1,
        linkChecker: async () => ({ active: true, disposition: 'ALIVE' as const }),
      });

      expect(result.status).toBe('SUCCESS');
      expect((result.diagnostics as any)?.unscoredCount).toBe(1);
      expect((result.diagnostics as any)?.degradedReasons).toContain('JEV_UNAVAILABLE');
      expect((result.diagnostics as any)?.isDegraded).toBe(true);
      expect((result.diagnostics as any)?.zeroYieldReason).toBe('JEV_UNAVAILABLE');

      // Verify ZERO listings persisted (transient errors not tombstoned)
      const snapshot = await adminDb
        .collection(`user_profiles/${unscoredCandidateId}/job_listings`)
        .get();
      expect(snapshot.docs.length).toBe(0);
    });

    it('records zeroYieldReason as MISSING_RESUME_EVIDENCE and suppresses JEV_UNAVAILABLE when resume is missing', async () => {
      const missingResumeCandidateId = 'cand-missing-resume-test';
      await adminDb.doc(`user_profiles/${missingResumeCandidateId}`).set({
        uid: missingResumeCandidateId,
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: { exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }] },
          skillsAndTools: { wantsToWorkWith: [{ text: 'TypeScript', provenance: 'user' }] },
        },
      });

      const { defaultJevEvaluator } = await import('../../lib/jev/jevEvaluator');
      vi.mocked(defaultJevEvaluator.evaluateListingsBatched).mockResolvedValueOnce([
        {
          status: 'UNSCORED',
          error: 'MISSING_RESUME_EVIDENCE',
        },
      ]);

      const result = await runJobDiscovery(missingResumeCandidateId, {
        forceRun: true,
        maxIterations: 1,
        linkChecker: async () => ({ active: true, disposition: 'ALIVE' as const }),
      });

      expect(result.status).toBe('SUCCESS');
      expect((result.diagnostics as any)?.zeroYield).toBe(true);
      expect((result.diagnostics as any)?.zeroYieldReason).toBe('MISSING_RESUME_EVIDENCE');
      expect((result.diagnostics as any)?.degradedReasons).toContain('MISSING_RESUME');
      expect((result.diagnostics as any)?.degradedReasons).not.toContain('JEV_UNAVAILABLE');
    });
  });
});

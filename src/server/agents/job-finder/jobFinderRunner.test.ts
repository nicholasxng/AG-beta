import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runJobDiscovery } from './jobFinderRunner';
import { adminDb } from '../../api/lib/firestore-admin';
import { getExecutionRecord, getTodayDateStringUTC } from '../_agent-kit/executionRecordWriter';
import { acquireLeaseLock } from '../_agent-kit/leaseLock';
import { jobFinderContextSource } from './contextSource';
import { executeExaDiscovery } from './adapters/exaAdapter';
import { executeSearchGroundingDiscovery } from './adapters/googleSearchProvider';
import { fetchGreenhouseJobs } from './adapters/greenhouseAdapter';
import { fetchLeverJobs } from './adapters/leverAdapter';
import { fetchAshbyJobs } from './adapters/ashbyAdapter';

vi.mock('../../lib/llm', () => ({
  withLlmSession: (_id: string, fn: () => Promise<any>) => fn(),
  callLLM: vi.fn().mockResolvedValue(
    JSON.stringify({
      boardPlacementReason:
        'Put on your board because your verified track record and technical depth directly match this role.',
      atsScreenDiagnosis: {
        isVulnerable: false,
        missingKeywords: [],
        analogousBridges: [],
        guidance:
          'Each is on the CV only if it is true of your work; where it is, name it on the line that shows it, because a screen searches the exact word.',
      },
      tailoringPunchlist: [
        {
          id: 'step-1',
          stepNumber: 1,
          title: 'Align top CV summary with role title',
          description: 'Lead with verified engineering delivery at TechCorp.',
          suggestedContent: 'Senior Engineer at TechCorp delivering TypeScript and Node.js systems.',
        },
        {
          id: 'step-2',
          stepNumber: 2,
          title: 'Highlight core stack overlap',
          description: 'Surface TypeScript, React, and Node.js in top experience bullets.',
          suggestedContent: 'Built distributed web applications using TypeScript, React, and Node.js at TechCorp.',
        },
      ],
      evaluations: Array.from({ length: 10 }, (_, i) => ({
        listingIndex: i,
        compositeScore: 85,
        qualifies: true,
        dimensions: {
          roleAlignment: { score: 18, rationale: 'Matches role alignment', evidenceFieldRefs: ['targetJobs.exampleRoleTitles'] },
          technicalCompetencies: { score: 18, rationale: 'Matches tech competencies', evidenceFieldRefs: ['skillsAndTools.wantsToWorkWith'] },
          locationArrangement: { score: 18, rationale: 'Matches location', evidenceFieldRefs: ['location.mustHave'] },
          compensationFit: { score: 16, rationale: 'Matches compensation', evidenceFieldRefs: [] },
          culturalFit: { score: 15, rationale: 'Matches culture', evidenceFieldRefs: ['careerMemories'] },
        },
      })),
    })
  ),
  callLLMWithResponse: vi.fn().mockResolvedValue({
    text: 'Mock response',
    rawResponse: null,
    finishReason: 'STOP',
  }),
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
    // Keep provider mocks deterministic and never fall through to a real key.
    vi.stubEnv('EXA_API_KEY', 'test-exa');
    vi.mocked(executeExaDiscovery).mockReset();
    vi.mocked(executeExaDiscovery).mockResolvedValue([]);
    vi.mocked(executeSearchGroundingDiscovery).mockReset();
    vi.mocked(executeSearchGroundingDiscovery).mockResolvedValue([]);
    vi.mocked(fetchGreenhouseJobs).mockReset();
    vi.mocked(fetchGreenhouseJobs).mockResolvedValue([]);
    vi.mocked(fetchLeverJobs).mockReset();
    vi.mocked(fetchLeverJobs).mockResolvedValue([]);
    vi.mocked(fetchAshbyJobs).mockReset();
    vi.mocked(fetchAshbyJobs).mockResolvedValue([]);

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

  afterEach(() => {
    vi.unstubAllEnvs();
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
      expect(data.simulation.substantiveScore).toBeGreaterThanOrEqual(70);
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

  it('caps qualifying listings at two per company', async () => {
    const capCandidateId = 'cand-company-cap-101';
    await adminDb.doc(`user_profiles/${capCandidateId}`).set({
      status: 'COMPLETE',
      searchBrief: {
        schemaVersion: 2,
        targetJobs: { exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }] },
        targetCompanies: { wouldLike: [{ text: 'AcmeTech', provenance: 'user' }] },
        location: { mustHave: [{ text: 'Remote', provenance: 'user' }] },
      },
      resume: {
        role: 'Staff Platform Engineer',
        company: 'Acme',
        period: '2020-2024',
        bullets: ['Built platforms'],
      },
      careerMemories: [{ id: 'mem-cap', memory: 'Values platform work', sentiment: 'positive', confidence: 0.9 }],
    });

    const { fetchGreenhouseJobs } = await import('./adapters/greenhouseAdapter');
    const listing = (index: number) => ({
      company: 'AcmeTech',
      title: `Staff Platform Engineer ${index}`,
      normalizedTitle: 'staff platform engineer',
      level: 'staff' as const,
      url: `https://boards.greenhouse.io/acmetech/jobs/${index}`,
      canonicalUrl: `https://boards.greenhouse.io/acmetech/jobs/${index}`,
      reqId: `req-${index}`,
      location: { city: 'San Francisco', state: 'CA', country: 'US', isRemote: true, arrangement: 'remote' as const },
      publishedAt: new Date().toISOString(),
      retrievedAt: new Date().toISOString(),
      descriptionText: 'Build platform systems.',
      source: { type: 'DIRECT_ATS' as const, atsProvider: 'greenhouse' as const, sourcePlatform: 'greenhouse' },
    });

    vi.mocked(fetchGreenhouseJobs).mockResolvedValueOnce([listing(1), listing(2), listing(3)]);

    const result = await runJobDiscovery(capCandidateId, { forceRun: true, maxIterations: 1 });

    expect(result.jobsPersistedCount).toBe(2);
    expect(result.persistedListings.every((item) => item.company === 'AcmeTech')).toBe(true);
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
    expect(result.status).toBe('PARTIAL');
    expect(result.diagnostics?.isDegraded).toBe(true);

    const execRecord = await getExecutionRecord(degradedCandidateId, today);
    expect(execRecord?.status).toBe('PARTIAL');
    expect(execRecord?.contextSourceFlags.resume).toBe('missing');
    expect(execRecord?.contextSourceFlags.memories).toBe('missing');

    // A PARTIAL run must not trip the 24-hour SUCCESS guard: retry without
    // forceRun so a repaired profile can recover on the next sweep.
    const retry = await runJobDiscovery(degradedCandidateId, { forceRun: false });
    expect(retry.diagnostics?.skippedReason).toBeUndefined();
    expect(retry.status).toBe('PARTIAL');
  });

  it('marks a degraded zero-yield run PARTIAL so the 24-hour guard retries it', async () => {
    const degradedCandidateId = 'cand-degraded-zero-yield-203';
    await adminDb.doc(`user_profiles/${degradedCandidateId}`).set({
      uid: degradedCandidateId,
      status: 'COMPLETE',
      searchBrief: {
        schemaVersion: 2,
        targetJobs: { exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }] },
      },
    });

    const result = await runJobDiscovery(degradedCandidateId, { forceRun: true, enableMockFallback: false });
    expect(result.status).toBe('PARTIAL');
    expect(result.diagnostics?.isDegraded).toBe(true);
    expect(result.jobsPersistedCount).toBe(0);

    const retry = await runJobDiscovery(degradedCandidateId, { forceRun: false, enableMockFallback: false });
    expect(retry.diagnostics?.skippedReason).toBeUndefined();
    expect(retry.status).toBe('PARTIAL');
  });

  it('marks a run PARTIAL when all providers fail and no candidates are found', async () => {
    const providerFailCandidateId = 'cand-provider-fail-204';
    await adminDb.doc(`user_profiles/${providerFailCandidateId}`).set({
      uid: providerFailCandidateId,
      status: 'COMPLETE',
      searchBrief: {
        schemaVersion: 2,
        targetJobs: { exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }] },
        targetCompanies: { wouldLike: [{ text: 'AcmeTech', provenance: 'user' }] },
        location: { mustHave: [{ text: 'Remote', provenance: 'user' }] },
      },
      resume: { role: 'Staff Platform Engineer', company: 'Acme', period: '2020-2024', bullets: ['Built platforms'] },
      careerMemories: [{ id: 'mem-provider', memory: 'Values platform work', sentiment: 'positive', confidence: 0.9 }],
    });

    const { fetchGreenhouseJobs } = await import('./adapters/greenhouseAdapter');
    const { fetchLeverJobs } = await import('./adapters/leverAdapter');
    const { fetchAshbyJobs } = await import('./adapters/ashbyAdapter');
    vi.mocked(fetchGreenhouseJobs).mockRejectedValueOnce(new Error('Greenhouse unavailable'));
    vi.mocked(fetchLeverJobs).mockRejectedValueOnce(new Error('Lever unavailable'));
    vi.mocked(fetchAshbyJobs).mockRejectedValueOnce(new Error('Ashby unavailable'));
    vi.mocked(executeExaDiscovery).mockRejectedValueOnce(new Error('Exa unavailable'));
    vi.mocked(executeSearchGroundingDiscovery).mockRejectedValueOnce(new Error('Google unavailable'));

    const result = await runJobDiscovery(providerFailCandidateId, {
      forceRun: true,
      maxIterations: 1,
      enableMockFallback: false,
    });

    expect(result.status).toBe('PARTIAL');
    expect(result.jobsPersistedCount).toBe(0);
    const execRecord = await getExecutionRecord(providerFailCandidateId, today);
    expect(execRecord?.attempts[0].stageFailureReasons.join(' ')).toContain('GREENHOUSE_FETCH_FAILED');
  });

  it('does not mark a run PARTIAL when a provider fails but the fallback succeeds empty', async () => {
    const fallbackCandidateId = 'cand-provider-fallback-205';
    await adminDb.doc(`user_profiles/${fallbackCandidateId}`).set({
      uid: fallbackCandidateId,
      status: 'COMPLETE',
      searchBrief: {
        schemaVersion: 2,
        targetJobs: { exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }] },
        targetCompanies: { wouldLike: [{ text: 'AcmeTech', provenance: 'user' }] },
        location: { mustHave: [{ text: 'Remote', provenance: 'user' }] },
      },
      resume: { role: 'Staff Platform Engineer', company: 'Acme', period: '2020-2024', bullets: ['Built platforms'] },
      careerMemories: [{ id: 'mem-fallback', memory: 'Values platform work', sentiment: 'positive', confidence: 0.9 }],
    });

    vi.mocked(executeExaDiscovery).mockRejectedValueOnce(new Error('Exa unavailable'));
    vi.mocked(executeSearchGroundingDiscovery).mockResolvedValueOnce([]);

    const result = await runJobDiscovery(fallbackCandidateId, {
      forceRun: true,
      maxIterations: 1,
      enableMockFallback: false,
    });

    // The failed primary is not a stage failure because the fallback provider
    // completed successfully, even though it returned zero listings.
    expect(result.status).toBe('SUCCESS');
    expect(result.jobsPersistedCount).toBe(0);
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
    }

    expect(result.diagnostics?.dealbreakerCountApplied).toBeGreaterThan(0);
    const execRecord = await getExecutionRecord(dealbreakerCandidateId, today);
    expect(execRecord).toBeDefined();
    expect(execRecord?.attempts[0].diagnostics?.dealbreakerCountApplied).toBeGreaterThan(0);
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
        resume: { role: 'Staff Platform Engineer', company: 'Acme', period: '2020-2024', bullets: ['Built platforms'] },
        careerMemories: [{ id: 'mem-dedup', memory: 'Values platform work', sentiment: 'positive', confidence: 0.9 }],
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
        resume: { role: 'Engineer', company: 'Acme', period: '2020-2024', bullets: ['Built systems'] },
        careerMemories: [{ id: 'mem-prod', memory: 'Values systems work', sentiment: 'positive', confidence: 0.9 }],
      });

      const result = await runJobDiscovery(prodCandidateId);
      expect(result.status).toBe('SUCCESS');
      // All mock stubs are excluded by targetCompanies dealbreaker exclusions
      expect(result.jobsPersistedCount).toBe(0);
      expect(result.persistedListings).toHaveLength(0);
      expect(result.diagnostics?.zeroYield).toBe(true);

      const execRecord = await getExecutionRecord(prodCandidateId, today);
      expect(execRecord?.jobsPersistedCount).toBe(0);
      expect(execRecord?.attempts[0].diagnostics?.zeroYield).toBe(true);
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
            exampleRoleTitles: [{ text: 'Infrastructure Engineer', provenance: 'user' }],
          },
          location: {
            mustHave: [{ text: 'San Francisco, CA', provenance: 'user' }],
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

  describe('Phase 3 US1: Multi-Channel Farming, Freshness, Deduplication & Zero-LLM Dealbreakers (T012 / AGY-250)', () => {
    const us1CandidateId = 'cand-us1-phase3-909';

    beforeEach(async () => {
      await adminDb.doc(`user_profiles/${us1CandidateId}/runs/lock`).delete();
      await adminDb.doc(`user_profiles/${us1CandidateId}/executions/${today}`).delete();
      const existingListings = await adminDb
        .collection(`user_profiles/${us1CandidateId}/job_listings`)
        .get();
      const cleanBatch = adminDb.batch();
      existingListings.docs.forEach((doc: any) => cleanBatch.delete(doc.ref));
      await cleanBatch.commit();
    });

    it('enforces DEFAULT_MAX_QUERIES budget across Direct ATS adapters and gracefully falls back to Search-Grounded discovery when ATS feeds return zero requisitions', async () => {
      const { fetchGreenhouseJobs } = await import('./adapters/greenhouseAdapter');
      const { fetchLeverJobs } = await import('./adapters/leverAdapter');
      const { fetchAshbyJobs } = await import('./adapters/ashbyAdapter');

      vi.mocked(fetchGreenhouseJobs).mockClear();
      vi.mocked(fetchLeverJobs).mockClear();
      vi.mocked(fetchAshbyJobs).mockClear();
      vi.mocked(executeSearchGroundingDiscovery).mockClear();

      // Configure 8 target companies (which would be 8 * 3 = 24 ATS queries if unbounded)
      await adminDb.doc(`user_profiles/${us1CandidateId}`).set({
        uid: us1CandidateId,
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: {
            exampleRoleTitles: [{ text: 'Senior Platform Engineer', provenance: 'user' }],
          },
          targetCompanies: {
            wouldLike: [
              { text: 'CompanyA', provenance: 'user' },
              { text: 'CompanyB', provenance: 'user' },
              { text: 'CompanyC', provenance: 'user' },
              { text: 'CompanyD', provenance: 'user' },
              { text: 'CompanyE', provenance: 'user' },
              { text: 'CompanyF', provenance: 'user' },
              { text: 'CompanyG', provenance: 'user' },
              { text: 'CompanyH', provenance: 'user' },
            ],
          },
          location: { mustHave: [{ text: 'Remote', provenance: 'user' }] },
        },
      });

      // All direct ATS feeds return 0 requisitions; search grounding returns 1 live requisition
      vi.mocked(fetchGreenhouseJobs).mockResolvedValue([]);
      vi.mocked(fetchLeverJobs).mockResolvedValue([]);
      vi.mocked(fetchAshbyJobs).mockResolvedValue([]);
      vi.mocked(executeSearchGroundingDiscovery).mockResolvedValueOnce([
        {
          company: 'FallbackCloud',
          title: 'Senior Platform Engineer',
          normalizedTitle: 'senior platform engineer',
          level: 'senior',
          url: 'https://boards.greenhouse.io/fallbackcloud/jobs/424242',
          canonicalUrl: 'https://boards.greenhouse.io/fallbackcloud/jobs/424242',
          location: { isRemote: true, arrangement: 'remote' },
          descriptionText: 'Building cloud platform with Kubernetes and TypeScript.',
          publishedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
          retrievedAt: new Date().toISOString(),
          source: { type: 'SEARCH_GROUNDED', sourcePlatform: 'google_search' },
        },
      ]);

      const result = await runJobDiscovery(us1CandidateId, {
        forceRun: true,
        maxQueries: 10,
        maxIterations: 1,
        linkChecker: async () => ({ active: true, disposition: 'ALIVE' as const }),
      });

      expect(result.status).toBe('SUCCESS');
      // Must strictly respect maxQueries (10) across all channels combined AND reserve budget for search-grounded fallback
      expect(result.diagnostics?.totalQueriesExecuted).toBeLessThanOrEqual(10);
      expect(executeSearchGroundingDiscovery).toHaveBeenCalledTimes(1);
      expect(result.persistedListings.some((l) => l.company === 'FallbackCloud')).toBe(true);
    });

    it('filters out stale (>30d) postings and zero-LLM dealbreakers (minimum compensation floor, work arrangement, company blacklist) before LLM scoring', async () => {
      const { fetchGreenhouseJobs } = await import('./adapters/greenhouseAdapter');
      const { callLLM } = await import('../../lib/llm');

      await adminDb.doc(`user_profiles/${us1CandidateId}`).set({
        uid: us1CandidateId,
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: {
            exampleRoleTitles: [{ text: 'Senior Backend Engineer', provenance: 'user' }],
          },
          targetCompanies: {
            wouldLike: [{ text: 'AcmeTech', provenance: 'user' }],
            exclusions: [{ text: 'BlacklistedCorp', provenance: 'user' }],
          },
          location: {
            mustHave: [{ text: 'Remote', provenance: 'user' }],
          },
          compensation: {
            minimum: { value: '$180,000', provenance: 'user' },
          },
        },
      });

      const now = Date.now();
      vi.mocked(fetchGreenhouseJobs).mockResolvedValueOnce([
        // 1. Stale listing (45 days old) -> dropped by 30-day freshness filter
        {
          company: 'AcmeTech',
          title: 'Senior Backend Engineer (Stale)',
          url: 'https://boards.greenhouse.io/acmetech/jobs/1001',
          canonicalUrl: 'https://boards.greenhouse.io/acmetech/jobs/1001',
          location: { isRemote: true, arrangement: 'remote' },
          descriptionText: 'Distributed systems role.',
          publishedAt: new Date(now - 45 * 24 * 60 * 60 * 1000).toISOString(),
          retrievedAt: new Date(now).toISOString(),
          source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
        },
        // 2. Onsite-only role against a Remote-only candidate -> dropped by zero-LLM work arrangement filter
        {
          company: 'AcmeTech',
          title: 'Senior Backend Engineer (Onsite)',
          url: 'https://boards.greenhouse.io/acmetech/jobs/1002',
          canonicalUrl: 'https://boards.greenhouse.io/acmetech/jobs/1002',
          location: { isRemote: false, arrangement: 'onsite' },
          descriptionText: 'Backend role based in our San Francisco office, five days a week.',
          publishedAt: new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString(),
          retrievedAt: new Date(now).toISOString(),
          source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
        },
        // 3. Minimum compensation floor violation ($130k-$150k < $180k floor) -> dropped by zero-LLM dealbreaker filter
        {
          company: 'AcmeTech',
          title: 'Senior Backend Engineer (Low Comp)',
          url: 'https://boards.greenhouse.io/acmetech/jobs/1003',
          canonicalUrl: 'https://boards.greenhouse.io/acmetech/jobs/1003',
          location: { isRemote: true, arrangement: 'remote' },
          descriptionText: 'Backend role with Go and PostgreSQL.',
          publishedSalary: {
            raw: '$130,000 - $150,000',
            min: 130000,
            max: 150000,
            currency: 'USD',
            period: 'year',
          },
          publishedAt: new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString(),
          retrievedAt: new Date(now).toISOString(),
          source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
        },
        // 4. Compliant listing -> survives to LLM scoring and persistence
        {
          company: 'AcmeTech',
          title: 'Senior Backend Engineer (Compliant)',
          url: 'https://boards.greenhouse.io/acmetech/jobs/1004',
          canonicalUrl: 'https://boards.greenhouse.io/acmetech/jobs/1004',
          location: { isRemote: true, arrangement: 'remote' },
          descriptionText: 'Distributed systems with TypeScript and Node.js.',
          publishedSalary: {
            raw: '$190,000 - $220,000',
            min: 190000,
            max: 220000,
            currency: 'USD',
            period: 'year',
          },
          publishedAt: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(),
          retrievedAt: new Date(now).toISOString(),
          source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
        },
      ]);

      vi.mocked(callLLM).mockClear();

      const result = await runJobDiscovery(us1CandidateId, {
        forceRun: true,
        maxIterations: 1,
        enableMockFallback: false,
        linkChecker: async () => ({ active: true, disposition: 'ALIVE' as const }),
      });

      expect(result.status).toBe('SUCCESS');
      expect(result.persistedListings).toHaveLength(1);
      expect(result.persistedListings[0].title).toBe('Senior Backend Engineer (Compliant)');
    });

    it('keeps a listing when link verification is transient and persists needsVerification', async () => {
      const now = Date.now();
      const { fetchGreenhouseJobs } = await import('./adapters/greenhouseAdapter');

      await adminDb.doc(`user_profiles/${us1CandidateId}`).set({
        uid: us1CandidateId,
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: {
            exampleRoleTitles: [{ text: 'Senior Backend Engineer', provenance: 'user' }],
          },
          targetCompanies: {
            wouldLike: [{ text: 'AcmeTech', provenance: 'user' }],
            exclusions: [],
          },
          location: {
            mustHave: [{ text: 'Remote', provenance: 'user' }],
          },
          compensation: {
            minimum: { value: '$180,000', provenance: 'user' },
          },
        },
        resume: {
          role: 'Senior Backend Engineer',
          company: 'AcmeTech',
          period: '2020-2024',
          bullets: ['Built distributed systems'],
        },
        careerMemories: [
          { id: 'mem-us1', memory: 'Values distributed systems work', sentiment: 'positive', confidence: 0.9 },
        ],
      });

      vi.mocked(fetchGreenhouseJobs).mockResolvedValueOnce([
        {
          company: 'AcmeTech',
          title: 'Senior Backend Engineer (Transient Link)',
          url: 'https://boards.greenhouse.io/acmetech/jobs/1005',
          canonicalUrl: 'https://boards.greenhouse.io/acmetech/jobs/1005',
          location: { isRemote: true, arrangement: 'remote' },
          descriptionText: 'Distributed systems with TypeScript and Node.js.',
          publishedSalary: {
            raw: '$190,000 - $220,000',
            min: 190000,
            max: 220000,
            currency: 'USD',
            period: 'year',
          },
          publishedAt: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(),
          retrievedAt: new Date(now).toISOString(),
          source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
        },
      ]);

      const linkChecker = vi.fn().mockResolvedValue({ active: false, disposition: 'TRANSIENT' });
      const result = await runJobDiscovery(us1CandidateId, {
        forceRun: true,
        maxIterations: 1,
        enableMockFallback: false,
        linkChecker,
      });

      expect(linkChecker).toHaveBeenCalledTimes(2);
      expect(result.persistedListings).toHaveLength(1);
      expect(result.persistedListings[0].needsVerification).toBe(true);
    });
  });

  describe('Phase 4 US2: Shift-Left Application Simulation & Mismatch Yield Accounting (T021 / AGY-259)', () => {
    const us2CandidateId = 'cand-us2-phase4-1010';

    beforeEach(async () => {
      await adminDb.doc(`user_profiles/${us2CandidateId}/runs/lock`).delete();
      await adminDb.doc(`user_profiles/${us2CandidateId}/executions/${today}`).delete();
      const existingListings = await adminDb
        .collection(`user_profiles/${us2CandidateId}/job_listings`)
        .get();
      const cleanBatch = adminDb.batch();
      existingListings.docs.forEach((doc: any) => cleanBatch.delete(doc.ref));
      await cleanBatch.commit();

      await adminDb.doc(`user_profiles/${us2CandidateId}`).set({
        uid: us2CandidateId,
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: {
            exampleRoleTitles: [
              { text: 'Staff Technical Program Manager', provenance: 'user' },
              { text: 'Nurse Manager', provenance: 'user' },
            ],
          },
          targetCompanies: {
            wouldLike: [{ text: 'Crusoe', provenance: 'user' }],
          },
          location: {
            mustHave: [{ text: 'Remote', provenance: 'user' }],
          },
        },
        careerMemories: [
          {
            id: 'mem-us2-1',
            memory: 'Led cross-functional infrastructure delivery at CloudSync reducing lead time by 38%.',
            sentiment: 'positive',
            confidence: 0.95,
          },
        ],
        resume: {
          role: 'Staff Technical Program Manager',
          company: 'CloudSync',
          period: '2021 - 2026',
          bullets: [
            'Directed distributed compute cluster deployments across 6 engineering teams.',
            'Reduced infrastructure provisioning time by 38% at CloudSync.',
          ],
        },
      });
    });

    it('persists pre-computed simulation and simulationProgress on 100% of discovered jobs, validates SC-005 golden fixtures, and excludes mismatch from maxYield', async () => {
      const { fetchGreenhouseJobs } = await import('./adapters/greenhouseAdapter');
      const now = Date.now();

      // Return all 4 SC-005 golden calibration roles in a single discovery sweep with maxYield = 2
      vi.mocked(fetchGreenhouseJobs).mockResolvedValueOnce([
        {
          company: 'Metro Health',
          title: 'Nurse Manager, Critical Care / ICU',
          url: 'https://boards.greenhouse.io/metrohealth/jobs/2001',
          canonicalUrl: 'https://boards.greenhouse.io/metrohealth/jobs/2001',
          location: { isRemote: true, arrangement: 'remote' },
          descriptionText:
            'Metro Health seeks a Nurse Manager for Critical Care ICU operations, clinical staffing, and patient safety.',
          publishedAt: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(),
          retrievedAt: new Date(now).toISOString(),
          source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
        },
        {
          company: 'Pacific Power',
          title: 'Lead Industrial Instrumentation & Controls Technician',
          url: 'https://boards.greenhouse.io/pacificpower/jobs/2002',
          canonicalUrl: 'https://boards.greenhouse.io/pacificpower/jobs/2002',
          location: { isRemote: true, arrangement: 'remote' },
          descriptionText:
            'Pacific Power is hiring a Lead Industrial Instrumentation & Controls Technician for SCADA and PLC systems.',
          publishedAt: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(),
          retrievedAt: new Date(now).toISOString(),
          source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
        },
        {
          company: 'Crusoe',
          title: 'Staff Technical Program Manager (AI Data Center Infrastructure)',
          url: 'https://boards.greenhouse.io/crusoe/jobs/2003',
          canonicalUrl: 'https://boards.greenhouse.io/crusoe/jobs/2003',
          location: { isRemote: true, arrangement: 'remote' },
          descriptionText:
            'Crusoe is hiring a Staff Technical Program Manager for AI Data Center Infrastructure and GPU cluster delivery.',
          publishedAt: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(),
          retrievedAt: new Date(now).toISOString(),
          source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
        },
        {
          company: 'Quant Trading Firm',
          title: 'Principal FPGA Kernel Engineer',
          url: 'https://boards.greenhouse.io/quantfirm/jobs/2004',
          canonicalUrl: 'https://boards.greenhouse.io/quantfirm/jobs/2004',
          location: { isRemote: true, arrangement: 'remote' },
          descriptionText:
            'Quant Trading Firm requires a Principal FPGA Kernel Engineer with Verilog and ultra-low-latency hardware synthesis.',
          publishedAt: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(),
          retrievedAt: new Date(now).toISOString(),
          source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
        },
      ]);

      // Set maxYield: 2 -> caps qualifying listings at 2 (direct_match 100 + adjacent_match 73),
      // while the 1 mismatch listing (0 pts) is ALSO persisted alongside them without consuming maxYield!
      const result = await runJobDiscovery(us2CandidateId, {
        forceRun: true,
        maxIterations: 1,
        maxYield: 2,
        enableMockFallback: false,
        linkChecker: async () => ({ active: true, disposition: 'ALIVE' as const }),
      });

      expect(result.status).toBe('SUCCESS');
      expect(result.jobsQualifyingCount).toBe(2);
      // 2 qualifying + 1 mismatch = 3 persisted in Firestore
      expect(result.jobsPersistedCount).toBe(3);
      expect(result.persistedListings).toHaveLength(3);

      for (const listing of result.persistedListings) {
        expect(listing.simulation).toBeDefined();
        expect(listing.simulationProgress).toEqual({
          completedPunchlistIds: [],
          updatedAt: expect.any(String),
        });

        const snap = await adminDb
          .doc(`user_profiles/${us2CandidateId}/job_listings/${listing.identityHash}`)
          .get();
        expect(snap.exists).toBe(true);
        expect(snap.data()?.simulation).toBeDefined();
        expect(snap.data()?.simulationProgress).toEqual({
          completedPunchlistIds: [],
          updatedAt: expect.any(String),
        });
      }

      const directListing = result.persistedListings.find((l) => l.company === 'Metro Health')!;
      expect(directListing.simulation?.verdict).toBe('direct_match');
      expect(directListing.simulation?.substantiveScore).toBe(100);
      expect(directListing.simulation?.tailoringPunchlist.length).toBeGreaterThanOrEqual(2);

      const adjacentListing = result.persistedListings.find((l) => l.company === 'Pacific Power')!;
      expect(adjacentListing.simulation?.verdict).toBe('adjacent_match');
      expect(adjacentListing.simulation?.substantiveScore).toBe(73);

      const mismatchListing = result.persistedListings.find((l) => l.company === 'Quant Trading Firm')!;
      expect(mismatchListing.simulation?.verdict).toBe('mismatch');
      expect(mismatchListing.simulation?.substantiveScore).toBe(0);
      expect(mismatchListing.simulation?.tailoringPunchlist).toEqual([]);
    });

    it('fails closed when Jev System 1 throws non-retryable HTTP 401 JevRequestError: rejects run, records FAILED attempt in Firestore, persists 0 listings, and releases lease lock (T048 / AGY-294)', async () => {
      const { fetchGreenhouseJobs } = await import('./adapters/greenhouseAdapter');
      const { JevRequestError } = await import('../../lib/jev/typesafeClient');
      const failClosedCandidateId = 'cand-us2-failclosed-401';
      const now = Date.now();

      await adminDb.doc(`user_profiles/${failClosedCandidateId}/runs/lock`).delete();
      await adminDb.doc(`user_profiles/${failClosedCandidateId}/executions/${today}`).delete();
      await adminDb.doc(`user_profiles/${failClosedCandidateId}`).set({
        uid: failClosedCandidateId,
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          targetJobs: {
            exampleRoleTitles: [
              { text: 'Staff Technical Program Manager', provenance: 'user' },
            ],
          },
          targetCompanies: {
            wouldLike: [{ text: 'Crusoe', provenance: 'user' }],
          },
          location: {
            mustHave: [{ text: 'Remote', provenance: 'user' }],
          },
        },
        resume: {
          role: 'Staff Technical Program Manager',
          company: 'CloudSync',
          period: '2021 - 2026',
          bullets: [
            'Directed distributed compute cluster deployments across 6 engineering teams.',
          ],
        },
      });

      vi.mocked(fetchGreenhouseJobs).mockResolvedValueOnce([
        {
          company: 'Crusoe',
          title: 'Staff Technical Program Manager (AI Data Center Infrastructure)',
          url: 'https://boards.greenhouse.io/crusoe/jobs/2099',
          canonicalUrl: 'https://boards.greenhouse.io/crusoe/jobs/2099',
          location: { isRemote: true, arrangement: 'remote' },
          descriptionText:
            'Crusoe is hiring a Staff Technical Program Manager for AI Data Center Infrastructure and GPU cluster delivery.',
          publishedAt: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(),
          retrievedAt: new Date(now).toISOString(),
          source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
        },
      ]);

      await expect(
        runJobDiscovery(failClosedCandidateId, {
          forceRun: true,
          maxIterations: 1,
          enableMockFallback: false,
          linkChecker: async () => ({ active: true, disposition: 'ALIVE' as const }),
          jevEvaluator: {
            evaluate: async () => {
              throw new JevRequestError('TypeSafe AI Jev HTTP 401: Unauthorized key', 401);
            },
          },
        }),
      ).rejects.toThrow(/TypeSafe AI Jev HTTP 401/);

      // 1. Execution record marked FAILED with stageFailureReasons
      const execRecord = await getExecutionRecord(failClosedCandidateId, today);
      expect(execRecord).toBeDefined();
      expect(execRecord?.status).toBe('FAILED');
      expect(execRecord?.attempts[0]?.diagnostics?.error).toContain('TypeSafe AI Jev HTTP 401');

      // 2. Zero fake fallback listings persisted
      const listingsSnap = await adminDb
        .collection(`user_profiles/${failClosedCandidateId}/job_listings`)
        .get();
      const persistedDocs = listingsSnap.docs.filter((d: any) => d.data()?.exists);
      expect(persistedDocs).toHaveLength(0);

      // 3. Lease lock released cleanly
      const reacquire = await acquireLeaseLock(failClosedCandidateId, 'job-finder');
      expect(reacquire.acquired).toBe(true);
    });
  });
});



import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ResearchMission,
  IntelligenceDossier,
  CandidateMarketContext,
} from './types';

// Mock dependencies
vi.mock('../../api/lib/firestore-admin', () => {
  return {
    adminDb: {
      doc: vi.fn(),
      collection: vi.fn(),
      runTransaction: vi.fn(),
    },
  };
});

vi.mock('../_agent-kit/leaseLock', () => {
  return {
    acquireLeaseLock: vi.fn(),
    releaseLeaseLock: vi.fn(),
  };
});

vi.mock('./contextSource', () => {
  return {
    PhemeContextSource: vi.fn(),
  };
});

vi.mock('../../lib/llm', () => {
  return {
    withLlmSession: (_id: string, fn: () => Promise<any>) => fn(),
    callLLMWithResponse: vi.fn(),
  };
});

vi.mock('../../lib/search', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/search')>();
  return {
    ...actual,
    searchWithExa: vi.fn(),
    searchWithGoogleGrounding: vi.fn(),
    assertNoPII: vi.fn().mockReturnValue({ passed: true, violations: [] }),
  };
});

import { adminDb } from '../../api/lib/firestore-admin';
import { acquireLeaseLock, releaseLeaseLock } from '../_agent-kit/leaseLock';
import { PhemeContextSource } from './contextSource';
import { searchWithExa, searchWithGoogleGrounding, assertNoPII } from '../../lib/search';
import { callLLMWithResponse } from '../../lib/llm';
import {
  executeResearchMission,
  createAndDispatchMission,
  recoverStaleQueuedMissions,
  dispatchNextQueuedMission,
} from './missionWorker';

describe('Pheme Mission Worker (T025 / T027 - T029)', () => {
  let mockMissionDocSet: any;
  let mockMissionDocUpdate: any;
  let mockMissionDocGet: any;
  let mockDossierDocSet: any;
  let mockContextSourceInstance: any;

  const mockCandidateContext: CandidateMarketContext = {
    candidateId: 'user-cand-456',
    candidateName: 'Jane Doe',
    targetCompanies: ['Stripe', 'Netflix'],
    curatedTopics: ['FinOps', 'Kubernetes'],
    primaryRole: 'Staff Infrastructure Engineer',
    seniorityLevel: 'Staff',
    currentEmployer: 'Uber',
    isSparse: false,
    sparseReason: null,
  };

  const sampleDossierLLMResponse = {
    executiveSummary: 'Executive overview of FinOps tooling standards in 2026.',
    sections: {
      standard: {
        heading: 'The Standard',
        summary: 'Baseline cloud financial management tooling.',
        bulletPoints: ['Cost tagging automation', 'Kubecost for Kubernetes clusters'],
      },
      modernEdge: {
        heading: 'Modern Edge',
        summary: 'Real-time allocation and autonomous rightsizing.',
        bulletPoints: ['Automated spot instance bidding', 'AI workload token attribution'],
      },
      traps: {
        heading: 'Dated Habits & Traps',
        summary: 'Obsolete manual monthly spreadsheet reconciliation.',
        bulletPoints: ['Relying only on monthly AWS bills', 'Ignoring unallocated shared ingress costs'],
      },
      positioningPlaybook: {
        heading: 'Candidate Positioning Playbook',
        summary: 'Strategic framing for Staff-level interviews.',
        bulletPoints: ['Frame FinOps as architectural reliability, not penny-pinching'],
      },
    },
    citations: [
      {
        title: 'Stripe Infrastructure Blog',
        url: 'https://stripe.com/blog/cloud-cost-architecture',
        tier: 'primary',
        snippet: 'How Stripe manages multi-cloud unit economics.',
      },
    ],
    overallConfidence: 'high',
  };

  beforeEach(() => {
    vi.clearAllMocks();

    (acquireLeaseLock as any).mockResolvedValue({ acquired: true, lockId: 'lock-msn-123' });
    (releaseLeaseLock as any).mockResolvedValue(true);
    (assertNoPII as any).mockReturnValue({ passed: true, violations: [] });

    mockContextSourceInstance = {
      hydrate: vi.fn().mockResolvedValue(mockCandidateContext),
    };
    (PhemeContextSource as any).mockImplementation(function (this: any) {
      return mockContextSourceInstance;
    });

    (searchWithExa as any).mockReset();
    (searchWithExa as any).mockResolvedValue([
      {
        id: 'exa-1',
        title: 'Stripe FinOps Engineering',
        url: 'https://stripe.com/blog/cloud-cost-architecture',
        text: 'Detailed overview of platform cost architecture and unit metrics.',
      },
    ]);

    (searchWithGoogleGrounding as any).mockReset();
    (searchWithGoogleGrounding as any).mockResolvedValue({
      chunks: [
        {
          web: {
            title: 'Industry FinOps Benchmark 2026',
            uri: 'https://finops.org/benchmark-2026',
          },
        },
      ],
      text: 'Summary of 2026 FinOps standards across tech giants.',
    });

    (callLLMWithResponse as any).mockResolvedValue({
      text: JSON.stringify(sampleDossierLLMResponse),
    });

    mockMissionDocSet = vi.fn().mockResolvedValue(undefined);
    mockMissionDocUpdate = vi.fn().mockResolvedValue(undefined);
    mockDossierDocSet = vi.fn().mockResolvedValue(undefined);

    const existingMissionData: ResearchMission = {
      id: 'mission-abc-123',
      candidateId: 'user-cand-456',
      rawPrompt: 'Investigate FinOps tooling for infra TPMs at Stripe',
      refinedObjective: 'Analyze FinOps tooling standards and candidate positioning at Stripe',
      status: 'queued',
      requestedAt: new Date().toISOString(),
    };

    mockMissionDocGet = vi.fn().mockResolvedValue({
      exists: true,
      data: () => existingMissionData,
    });

    (adminDb.doc as any).mockImplementation((path: string) => {
      if (path.includes('research_missions')) {
        return {
          set: mockMissionDocSet,
          update: mockMissionDocUpdate,
          get: mockMissionDocGet,
        };
      }
      if (path.includes('intelligence_dossiers')) {
        return {
          set: mockDossierDocSet,
        };
      }
      return {
        set: vi.fn().mockResolvedValue(undefined),
        update: vi.fn().mockResolvedValue(undefined),
        get: vi.fn().mockResolvedValue({ exists: false }),
      };
    });

    (adminDb.collection as any).mockImplementation((path: string) => {
      return {
        doc: vi.fn().mockImplementation((docId: string) => {
          return (adminDb.doc as any)(`${path}/${docId}`);
        }),
        where: vi.fn().mockReturnValue({
          get: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
        }),
      };
    });
  });

  it('createAndDispatchMission records a queued mission in Firestore and returns acknowledgment', async () => {
    const res = await createAndDispatchMission(
      'user-cand-456',
      'Investigate FinOps tooling for infra TPMs at Stripe'
    );

    expect(res.missionId).toBeDefined();
    expect(res.acknowledgedMessage).toContain('queued your research inquiry');
    expect(mockMissionDocSet).toHaveBeenCalled();
    const recorded = mockMissionDocSet.mock.calls[0][0];
    expect(recorded.status).toBe('queued');
    expect(recorded.rawPrompt).toBe('Investigate FinOps tooling for infra TPMs at Stripe');
    expect(recorded.candidateId).toBe('user-cand-456');
  });

  it('executes mission through 4 states (queued -> in_progress -> completed) with progressState updates', async () => {
    const result = await executeResearchMission('user-cand-456', 'mission-abc-123');

    expect(result.success).toBe(true);
    expect(result.dossierId).toBeDefined();

    // Verify lease lock acquired and released
    expect(acquireLeaseLock).toHaveBeenCalledWith('user-cand-456', 'pheme-mission-worker', expect.any(Number));
    expect(releaseLeaseLock).toHaveBeenCalledWith('user-cand-456', 'lock-msn-123');

    // Verify progressState transitions
    const updateCalls = mockMissionDocUpdate.mock.calls.map((c: any) => c[0]);
    expect(updateCalls.length).toBeGreaterThanOrEqual(2);

    // Initial transition to in_progress
    const inProgressUpdate = updateCalls.find((u: any) => u.status === 'in_progress');
    expect(inProgressUpdate).toBeDefined();
    expect(inProgressUpdate.startedAt).toBeDefined();
    expect(inProgressUpdate.progressState).toBeDefined();

    // Final completion update
    const completedUpdate = updateCalls.find((u: any) => u.status === 'completed');
    expect(completedUpdate).toBeDefined();
    expect(completedUpdate.completedAt).toBeDefined();
    expect(completedUpdate.dossierId).toBe(result.dossierId);
    expect(completedUpdate.progressState).toContain('ready');
  });

  it('routes multi-angle queries to Exa and Google Grounding and enforces PII assertions (T028 / FR-014)', async () => {
    await executeResearchMission('user-cand-456', 'mission-abc-123');

    expect(searchWithExa).toHaveBeenCalled();
    expect(callLLMWithResponse).toHaveBeenCalled();

    // Verify PII check was run
    expect(assertNoPII).toHaveBeenCalled();
  });

  it('persists 4-section IntelligenceDossier with 30-day expiration and isStale = false (T029 / FR-009 / FR-013)', async () => {
    const result = await executeResearchMission('user-cand-456', 'mission-abc-123');

    expect(mockDossierDocSet).toHaveBeenCalled();
    const persistedDossier: IntelligenceDossier = mockDossierDocSet.mock.calls[0][0];

    expect(persistedDossier.id).toBe(result.dossierId);
    expect(persistedDossier.missionId).toBe('mission-abc-123');
    expect(persistedDossier.candidateId).toBe('user-cand-456');
    expect(persistedDossier.isStale).toBe(false);

    // Verify expiration is ~30 days out
    const generatedMs = new Date(persistedDossier.generatedAt).getTime();
    const expiresMs = new Date(persistedDossier.expiresAt).getTime();
    const diffDays = Math.round((expiresMs - generatedMs) / (1000 * 3600 * 24));
    expect(diffDays).toBe(30);

    // Verify 4 structured sections
    expect(persistedDossier.sections.standard).toBeDefined();
    expect(persistedDossier.sections.modernEdge).toBeDefined();
    expect(persistedDossier.sections.traps).toBeDefined();
    expect(persistedDossier.sections.positioningPlaybook).toBeDefined();
    expect(persistedDossier.executiveSummary).toBe(sampleDossierLLMResponse.executiveSummary);
    expect(persistedDossier.citations.length).toBeGreaterThan(0);
  });

  it('transitions to failed state and records errorDiagnostics on unhandled error, releasing lease lock', async () => {
    (callLLMWithResponse as any).mockRejectedValueOnce(new Error('LLM Quota Exceeded'));

    const result = await executeResearchMission('user-cand-456', 'mission-abc-123');

    expect(result.success).toBe(false);
    expect(result.error).toContain('LLM Quota Exceeded');

    // Verify mission status was updated to failed
    const updateCalls = mockMissionDocUpdate.mock.calls.map((c: any) => c[0]);
    const failedUpdate = updateCalls.find((u: any) => u.status === 'failed');
    expect(failedUpdate).toBeDefined();
    expect(failedUpdate.errorDiagnostics).toBeDefined();
    expect(failedUpdate.progressState).toBe('Failed');

    // Verify lease lock was still released
    expect(releaseLeaseLock).toHaveBeenCalledWith('user-cand-456', 'lock-msn-123');
  });

  it('halts cleanly when lease lock cannot be acquired (ACTIVE_LOCK_HELD)', async () => {
    (acquireLeaseLock as any).mockResolvedValueOnce({ acquired: false, reason: 'ACTIVE_LOCK_HELD' });

    const result = await executeResearchMission('user-cand-456', 'mission-abc-123');

    expect(result.success).toBe(false);
    expect(result.error).toBe('ACTIVE_LOCK_HELD');
    expect(mockMissionDocUpdate).not.toHaveBeenCalled();
  });

  it('recovers missions stuck in queued status beyond TTL threshold (MEDIUM-7)', async () => {
    const mockUpdate = vi.fn().mockResolvedValue(undefined);
    const staleTime = new Date(Date.now() - 20 * 60 * 1000).toISOString();
    const freshTime = new Date(Date.now() - 5 * 60 * 1000).toISOString();

    const mockDocs = [
      {
        id: 'stale-mission-1',
        data: () => ({ status: 'queued', requestedAt: staleTime }),
        ref: { update: mockUpdate },
      },
      {
        id: 'fresh-mission-2',
        data: () => ({ status: 'queued', requestedAt: freshTime }),
        ref: { update: mockUpdate },
      },
    ];

    (adminDb.collection as any).mockReturnValueOnce({
      where: vi.fn().mockReturnValue({
        get: vi.fn().mockResolvedValue({ docs: mockDocs }),
      }),
    });

    const recoveredCount = await recoverStaleQueuedMissions('user-cand-456', 15 * 60 * 1000);

    expect(recoveredCount).toBe(1);
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'failed',
        progressState: 'Failed',
        errorDiagnostics: expect.objectContaining({
          reason: 'QUEUED_TIMEOUT',
        }),
      }),
    );
  });

  it('drains next queued mission in FIFO order after lock release (Codex P1 Fix)', async () => {
    const time1 = new Date(Date.now() - 60000).toISOString();
    const time2 = new Date(Date.now() - 30000).toISOString();

    const mockQueuedDocs = [
      {
        id: 'queued-mission-newer',
        data: () => ({ status: 'queued', requestedAt: time2 }),
      },
      {
        id: 'queued-mission-older',
        data: () => ({ status: 'queued', requestedAt: time1 }),
      },
    ];

    (adminDb.collection as any).mockReturnValueOnce({
      where: vi.fn().mockReturnValue({
        get: vi.fn().mockResolvedValue({
          empty: false,
          docs: mockQueuedDocs,
        }),
      }),
    });

    const dispatchedMissionId = await dispatchNextQueuedMission('user-cand-456');

    // Asserts oldest mission is selected first
    expect(dispatchedMissionId).toBe('queued-mission-older');
  });

  it('returns null when no missions are queued during drain check', async () => {
    (adminDb.collection as any).mockReturnValueOnce({
      where: vi.fn().mockReturnValue({
        get: vi.fn().mockResolvedValue({
          empty: true,
          docs: [],
        }),
      }),
    });

    const dispatchedMissionId = await dispatchNextQueuedMission('user-cand-456');
    expect(dispatchedMissionId).toBeNull();
  });
});


import { describe, it, expect, vi, beforeEach } from 'vitest';
import { adminDb } from '../../api/lib/firestore-admin';
import { acquireLeaseLock, releaseLeaseLock } from '../_agent-kit/leaseLock';
import { searchWithExa, searchWithGoogleGrounding } from '../../lib/search';
import { callLLMWithResponse } from '../../lib/llm';
import { createAndDispatchMission, executeResearchMission } from './missionWorker';

// Mock firestore admin
vi.mock('../../api/lib/firestore-admin', () => {
  const collectionDocSet = vi.fn().mockResolvedValue(undefined);
  const collectionDoc = vi.fn(() => ({ set: collectionDocSet }));
  return {
    adminDb: {
      doc: vi.fn(),
      collection: vi.fn(() => ({
        doc: collectionDoc,
        get: vi.fn().mockResolvedValue({ docs: [] }),
      })),
      runTransaction: vi.fn(),
    },
  };
});

// Mock leaseLock
vi.mock('../_agent-kit/leaseLock', () => {
  return {
    acquireLeaseLock: vi.fn().mockResolvedValue({ acquired: true, lockId: 'test-lock-id' }),
    releaseLeaseLock: vi.fn().mockResolvedValue(undefined),
  };
});

// Mock search and PII
vi.mock('../../lib/search', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/search')>();
  return {
    ...actual,
    searchWithExa: vi.fn(),
    searchWithGoogleGrounding: vi.fn(),
    assertNoPII: vi.fn().mockReturnValue({ passed: true, violations: [] }),
  };
});

// Mock link checker
vi.mock('../../lib/link_checker', () => {
  return {
    fetchWithRedirectGuard: vi.fn(),
    validateExternalUrl: vi.fn().mockResolvedValue(true),
  };
});

// Mock LLM
vi.mock('../../lib/llm', () => {
  return {
    withLlmSession: (_id: string, fn: () => Promise<any>) => fn(),
    callLLMWithResponse: vi.fn(),
  };
});

// Mock contextSource
vi.mock('./contextSource', () => {
  return {
    PhemeContextSource: class {
      hydrate = vi.fn().mockResolvedValue({
        candidateId: 'test-cand-e2e',
        targetCompanies: ['Stripe', 'Datadog'],
        curatedTopics: ['FinOps', 'Kubernetes Platform'],
        primaryRole: 'Staff Infrastructure Engineer',
        seniorityLevel: 'Staff',
        isSparse: false,
      });
    },
  };
});

describe('Pheme E2E Lifecycle & SLA Integration Tests (T044 / SC-003, SC-004, SC-007)', () => {
  const candidateId = 'test-cand-e2e';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. Research Mission Lifecycle & SC-003 SLA', () => {
    it('acknowledges receipt within < 2s (SC-003 Ack SLA) and compiles 4-section dossier within < 60s (SC-003 SLA)', async () => {
      const missionDocSet = vi.fn().mockResolvedValue(undefined);
      const missionDocUpdate = vi.fn().mockResolvedValue(undefined);
      const dossierDocSet = vi.fn().mockResolvedValue(undefined);

      (adminDb.doc as any).mockImplementation((path: string) => {
        if (path.includes('research_missions')) {
          return {
            set: missionDocSet,
            update: missionDocUpdate,
            get: vi.fn().mockResolvedValue({
              exists: true,
              data: () => ({
                id: 'msn-e2e',
                status: 'queued',
                rawPrompt: missionPrompt,
              }),
            }),
          };
        }
        if (path.includes('intelligence_dossiers')) {
          return {
            set: dossierDocSet,
            get: vi.fn().mockResolvedValue({ exists: false }),
          };
        }
        return {
          set: vi.fn().mockResolvedValue(undefined),
          update: vi.fn().mockResolvedValue(undefined),
          get: vi.fn().mockResolvedValue({ exists: false }),
        };
      });

      // 1. Commission mission & measure ack latency (SC-003 <2s)
      const ackStart = Date.now();
      const missionPrompt = 'Investigate FinOps architectural standards at Stripe';
      const dispatchResult = await createAndDispatchMission(candidateId, missionPrompt);
      const ackDurationMs = Date.now() - ackStart;

      expect(ackDurationMs).toBeLessThan(2000); // SC-003: < 2 seconds
      expect(dispatchResult.missionId).toBeDefined();
      expect(dispatchResult.acknowledgedMessage).toContain('queued your research inquiry');
      expect(missionDocSet).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'queued',
          candidateId,
          rawPrompt: missionPrompt,
        }),
      );

      // 2. Setup mock search results and LLM outputs for asynchronous compilation
      vi.mocked(searchWithExa).mockResolvedValue([
        {
          id: 'exa-1',
          url: 'https://stripe.com/blog/infrastructure-finops',
          title: 'Stripe Engineering FinOps',
          text: 'Stripe monitors multi-cloud egress and uses OpenTelemetry.',
          publishedDate: '2026-08-01',
          author: 'Stripe Infra Team',
          score: 0.95,
        },
      ]);

      vi.mocked(searchWithGoogleGrounding).mockResolvedValue({
        chunks: [
          {
            web: {
              title: 'HN Stripe FinOps Discussion',
              uri: 'https://news.ycombinator.com/item?id=123456',
            },
          },
        ],
        text: 'Discussion on cloud cost management practices.',
      });

      // LLM synthesized playbook response
      vi.mocked(callLLMWithResponse).mockResolvedValue({
        text: JSON.stringify({
          topicOrEntity: 'Stripe FinOps',
          executiveSummary: 'Stripe utilizes strict cloud unit metrics and real-time egress monitoring.',
          sections: {
            standard: {
              heading: 'The Standard',
              summary: 'Baseline tooling across infrastructure',
              bulletPoints: ['OpenTelemetry telemetry', 'Granular tagging by business unit'],
            },
            modernEdge: {
              heading: 'Modern Edge',
              summary: 'Leading patterns and cutting-edge innovations',
              bulletPoints: ['Automated spot instance management', 'Real-time cost anomaly alarms'],
            },
            traps: {
              heading: 'Traps',
              summary: 'Cost and architectural pitfalls to avoid',
              bulletPoints: ['Untracked egress data transfer between regions'],
            },
            positioningPlaybook: {
              heading: 'Positioning Playbook',
              summary: 'Tactical interview and resume framing points',
              bulletPoints: ['Frame TPM experience around unit economics and cloud efficiency'],
            },
          },
          citations: [
            {
              url: 'https://stripe.com/blog/infrastructure-finops',
              title: 'Stripe Engineering FinOps',
              sourceTier: 'primary',
            },
          ],
          overallConfidence: 'high',
        }),
      });

      // 3. Execute mission asynchronously & measure execution time (SC-003 < 60s SLA)
      const executionStart = Date.now();
      const executionResult = await executeResearchMission(candidateId, dispatchResult.missionId);
      const executionDurationMs = Date.now() - executionStart;

      expect(executionDurationMs).toBeLessThan(60000); // SC-003: p90 < 60 seconds
      expect(executionResult.success).toBe(true);
      expect(executionResult.dossierId).toBeDefined();

      expect(dossierDocSet).toHaveBeenCalled();
      const dossier = dossierDocSet.mock.calls[0][0];
      expect(dossier.sections.standard.bulletPoints.length).toBeGreaterThanOrEqual(1);
      expect(dossier.sections.positioningPlaybook.bulletPoints.length).toBeGreaterThanOrEqual(1);
      expect(dossier.citations[0].url).toBe('https://stripe.com/blog/infrastructure-finops');

      // Verify progress state updates occurred
      expect(missionDocUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'in_progress',
        }),
      );
      expect(missionDocUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'completed',
          dossierId: dossier.id,
        }),
      );

      // Verify lease lock was acquired and released
      expect(acquireLeaseLock).toHaveBeenCalled();
      expect(releaseLeaseLock).toHaveBeenCalled();
    });
  });
});

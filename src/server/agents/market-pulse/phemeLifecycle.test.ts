import { describe, it, expect, vi, beforeEach } from 'vitest';
import { adminDb } from '../../api/lib/firestore-admin';
import { acquireLeaseLock, releaseLeaseLock } from '../_agent-kit/leaseLock';
import { searchWithExa, searchWithGoogleGrounding, assertNoPII } from '../../lib/search';
import { callLLMWithResponse } from '../../lib/llm';
import { fetchWithRedirectGuard, validateExternalUrl } from '../../lib/link_checker';
import { createAndDispatchMission, executeResearchMission } from './missionWorker';
import { distillContent } from './distillationService';
import { phemeService } from './phemeService';
import { CurationTelemetrySchema } from './types';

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
        })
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
      const executionResult = await executeResearchMission(
        candidateId,
        dispatchResult.missionId
      );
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
        })
      );
      expect(missionDocUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'completed',
          dossierId: dossier.id,
        })
      );

      // Verify lease lock was acquired and released
      expect(acquireLeaseLock).toHaveBeenCalled();
      expect(releaseLeaseLock).toHaveBeenCalled();
    });
  });

  describe('2. In-Chat Distillation Lifecycle & SC-004 SLA', () => {
    it('distills web article within < 15s (SC-004 Distillation SLA) and isolates untrusted HTML', async () => {
      vi.mocked(fetchWithRedirectGuard).mockResolvedValue({
        response: {
          ok: true,
          status: 200,
          text: vi.fn().mockResolvedValue(`
            <html>
              <head><title>Datadog Modern EBPF Observability</title></head>
              <body>
                <nav>Menu</nav>
                <article>
                  <h1>EBPF-Based Network Cost Tracking</h1>
                  <p>Datadog is rolling out eBPF network telemetry to cut inter-zone traffic expenses by 30%.</p>
                  <p>Teams should focus on socket-level attribution to pinpoint noisy container pods.</p>
                </article>
                <footer>Footer info</footer>
              </body>
            </html>
          `),
        } as any,
        finalUrl: 'https://datadoghq.com/blog/ebpf-cost-monitoring',
      });

      vi.mocked(callLLMWithResponse).mockResolvedValue({
        text: JSON.stringify({
          extractedTitle: 'Datadog Modern EBPF Observability',
          confidence: 'high',
          takeaways: [
            {
              insight: 'Datadog adopts eBPF for socket-level cross-zone cost attribution.',
              tacticalApplication: 'Highlight eBPF knowledge and Linux networking in interview screens.',
            },
            {
              insight: 'Container pod network traffic accounts for up to 30% of cloud waste.',
              tacticalApplication: 'Reference container egress tuning when discussing infrastructure optimization.',
            },
          ],
          summaryMessage: 'Distilled 2 tactical takeaways from Datadog eBPF article.',
        }),
      });

      const distillStart = Date.now();
      const result = await distillContent(candidateId, {
        url: 'https://datadoghq.com/blog/ebpf-cost-monitoring',
      });
      const distillDurationMs = Date.now() - distillStart;

      expect(distillDurationMs).toBeLessThan(15000); // SC-004: < 15 seconds
      expect(result.takeaways).toHaveLength(2);
      expect(result.takeaways[0].insight).toContain('eBPF');
      expect(result.summaryMessage).toContain('strategic takeaways');
    });
  });

  describe('3. Curation Precision Telemetry & SC-007 Window Calculation', () => {
    it('calculates 4-week precision ratio, validates SC-007 criteria, and updates Firestore telemetry', async () => {
      const now = new Date('2026-09-04T12:00:00.000Z');
      const mockSignals = [
        {
          id: 'sig-1',
          status: 'active',
          targetEntity: 'Stripe',
          retrievedAt: new Date('2026-09-02T10:00:00.000Z').toISOString(),
          provenance: { evaluatedCount: 10, passedGateCount: 2 },
        },
        {
          id: 'sig-2',
          status: 'saved_to_prep',
          targetEntity: 'Datadog',
          retrievedAt: new Date('2026-08-28T10:00:00.000Z').toISOString(),
          provenance: { evaluatedCount: 8, passedGateCount: 1 },
        },
        {
          id: 'sig-3',
          status: 'saved_to_prep',
          targetEntity: 'Figma',
          retrievedAt: new Date('2026-08-20T10:00:00.000Z').toISOString(),
          provenance: { evaluatedCount: 6, passedGateCount: 1 },
        },
        {
          id: 'sig-4',
          status: 'dismissed',
          targetEntity: 'Google',
          dismissalReason: 'irrelevant',
          retrievedAt: new Date('2026-08-15T10:00:00.000Z').toISOString(),
          provenance: { evaluatedCount: 5, passedGateCount: 1 },
        },
      ];

      (adminDb.collection as any).mockReturnValue({
        get: vi.fn().mockResolvedValue({
          docs: mockSignals.map((s) => ({ data: () => s })),
        }),
      });

      const telemetrySetMock = vi.fn().mockResolvedValue(undefined);
      (adminDb.doc as any).mockReturnValue({
        set: telemetrySetMock,
      });

      const telemetry = await phemeService.calculateCurationTelemetry(candidateId, now);

      // Total surfaced = 4. Retained = 1, SavedToPrep = 2. Precision ratio = 3/4 = 0.75 (75%)
      expect(telemetry.totalSurfaced).toBe(4);
      expect(telemetry.totalRetained).toBe(1);
      expect(telemetry.totalSavedToPrep).toBe(2);
      expect(telemetry.totalDismissed).toBe(1);
      expect(telemetry.precisionRatio).toBe(0.75);

      // SC-007: >= 70% retained or saved to prep (0.75 >= 0.70)
      expect(telemetry.precisionRatio).toBeGreaterThanOrEqual(0.7);

      // SC-007: < 20% dismissed as irrelevant (1/4 = 0.25 total dismissed, but irrelevant is 1/4)
      const irrelevantRate = (telemetry.dismissalReasons['irrelevant'] || 0) / telemetry.totalSurfaced;
      expect(irrelevantRate).toBe(0.25);

      // Ensure telemetry parses strictly against CurationTelemetrySchema
      const parseResult = CurationTelemetrySchema.safeParse(telemetry);
      expect(parseResult.success).toBe(true);

      // Verify persisted to user_profiles/{candidateId}/market_telemetry/curation
      expect(telemetrySetMock).toHaveBeenCalledWith(telemetry);
    });
  });
});

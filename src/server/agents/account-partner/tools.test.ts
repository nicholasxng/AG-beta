import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  commissionResearchMission,
  lookupDossier,
  triggerJobDiscovery,
  refreshDailyDigest,
} from './tools';
import { phemeService } from '../market-pulse/phemeService';
import * as runnerMod from '../job-finder/jobFinderRunner';

vi.mock('../market-pulse/phemeService', () => ({
  phemeService: {
    commissionMission: vi.fn(),
    getDossierForTopicOrEntity: vi.fn(),
    refreshDailyDigest: vi.fn(),
  },
}));

vi.mock('../job-finder/jobFinderRunner', () => ({
  runJobDiscovery: vi.fn().mockResolvedValue({ status: 'SUCCESS' }),
}));

describe('Atlas Tools Layer (tools.ts)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('commissionResearchMission', () => {
    it('dispatches research mission via phemeService with configurable thread_id', async () => {
      vi.mocked(phemeService.commissionMission).mockResolvedValueOnce({
        missionId: 'msn-12345',
        acknowledgedMessage: 'Pheme has queued your research inquiry: "Stripe".',
      });

      const result = await commissionResearchMission.invoke(
        { companyOrTopic: 'Stripe' },
        { configurable: { thread_id: 'user-cand-1' } }
      );

      expect(phemeService.commissionMission).toHaveBeenCalledWith('user-cand-1', 'Stripe');
      expect(result).toEqual({
        missionId: 'msn-12345',
        acknowledgedMessage: 'Pheme has queued your research inquiry: "Stripe".',
      });
    });

    it('enforces 60-second deduplication on duplicate prompts to prevent stream-to-batch retries', async () => {
      vi.mocked(phemeService.commissionMission).mockResolvedValueOnce({
        missionId: 'msn-dedupe-1',
        acknowledgedMessage: 'Pheme has queued: "OpenAI".',
      });

      // First call
      const res1 = await commissionResearchMission.invoke(
        { companyOrTopic: 'OpenAI' },
        { configurable: { thread_id: 'user-cand-dedupe' } }
      );
      expect(phemeService.commissionMission).toHaveBeenCalledTimes(1);

      // Immediate second call with same prompt
      const res2 = await commissionResearchMission.invoke(
        { companyOrTopic: 'OpenAI' },
        { configurable: { thread_id: 'user-cand-dedupe' } }
      );
      // phemeService.commissionMission should NOT be called a second time
      expect(phemeService.commissionMission).toHaveBeenCalledTimes(1);
      expect(res2).toEqual(res1);
    });
  });

  describe('lookupDossier', () => {
    it('formats active dossier with progressive disclosure instructions', async () => {
      vi.mocked(phemeService.getDossierForTopicOrEntity).mockResolvedValueOnce({
        topicOrEntity: 'Stripe',
        isStale: false,
        executiveSummary: 'Stripe is expanding infrastructure engineering.',
        sections: {
          standard: { summary: 'Strong systems background' },
          modernEdge: { summary: 'Experience with streaming topologies' },
          traps: { summary: 'Focusing on single-node performance' },
          positioningPlaybook: {
            summary: 'Position as a distributed systems generalist.',
            bulletPoints: ['Highlight Raft experience', 'Mention petabyte-scale streaming'],
          },
        },
      } as any);

      const result = await lookupDossier.invoke(
        { entityOrTopic: 'Stripe' },
        { configurable: { thread_id: 'user-cand-3' } }
      );

      expect(result).toContain('<ACTIVE_DOSSIER_PLAYBOOK>');
      expect(result).toContain('Target: "Stripe"');
      expect(result).toContain('PROGRESSIVE DISCLOSURE INSTRUCTION (FR-012)');
      expect(result).not.toContain('<STALE_DOSSIER_WARNING>');
    });

    it('injects <STALE_DOSSIER_WARNING> when dossier is older than 30 days (FR-013)', async () => {
      vi.mocked(phemeService.getDossierForTopicOrEntity).mockResolvedValueOnce({
        topicOrEntity: 'Temporal',
        isStale: true,
        executiveSummary: 'Temporal is scaling their workflow engine.',
        sections: {
          standard: { summary: 'Distributed workflows' },
          modernEdge: { summary: 'Event-driven architecture' },
          traps: { summary: 'Treating workflows as simple cron' },
          positioningPlaybook: {
            summary: 'Emphasize reliability.',
            bulletPoints: ['Idempotency focus'],
          },
        },
      } as any);

      const result = await lookupDossier.invoke(
        { entityOrTopic: 'Temporal' },
        { configurable: { thread_id: 'user-cand-3' } }
      );

      expect(result).toContain('<STALE_DOSSIER_WARNING>');
      expect(result).toContain('This dossier is older than 30 days');
      expect(result).toContain('<ACTIVE_DOSSIER_PLAYBOOK>');
    });

    it('returns informative not-found string when no dossier exists', async () => {
      vi.mocked(phemeService.getDossierForTopicOrEntity).mockResolvedValueOnce(null);

      const result = await lookupDossier.invoke(
        { entityOrTopic: 'UnknownStartup' },
        { configurable: { thread_id: 'user-cand-4' } }
      );

      expect(result).toContain('No research dossier currently exists for "UnknownStartup"');
    });
  });

  describe('triggerJobDiscovery', () => {
    it('dispatches Artemis discovery asynchronously without blocking', async () => {
      const result = await triggerJobDiscovery.invoke(
        { forceRun: true },
        { configurable: { thread_id: 'user-cand-5' } }
      );

      expect(runnerMod.runJobDiscovery).toHaveBeenCalledWith('user-cand-5', { forceRun: true });
      expect(result).toEqual({
        status: 'queued',
        message: expect.stringContaining('I have dispatched Artemis'),
      });
    });
  });

  describe('refreshDailyDigest (T023)', () => {
    it('resolves candidateId from configurable.userId ?? configurable.thread_id and calls phemeService.refreshDailyDigest', async () => {
      vi.mocked(phemeService.refreshDailyDigest).mockResolvedValueOnce({
        status: 'refreshed',
        editionId: 'dig-2026-11-01-1234',
        addedCount: 5,
        focusSummary: 'Tracking GPU FinOps and AI lab TPM roles.',
        headlines: ['Headline 1', 'Headline 2'],
      });

      const result = await refreshDailyDigest.invoke(
        { focusHint: 'Focus on GPU FinOps' },
        { configurable: { userId: 'uid-real-99', thread_id: 'thread-legacy-1' } }
      );

      expect(phemeService.refreshDailyDigest).toHaveBeenCalledWith({
        candidateId: 'uid-real-99',
        focusHint: 'Focus on GPU FinOps',
      });
      expect(result).toEqual({
        status: 'refreshed',
        editionId: 'dig-2026-11-01-1234',
        addedCount: 5,
        focusSummary: 'Tracking GPU FinOps and AI lab TPM roles.',
        headlines: ['Headline 1', 'Headline 2'],
      });
    });
  });
});

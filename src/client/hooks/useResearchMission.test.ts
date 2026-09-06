import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useResearchMission } from './useResearchMission';
import * as apiClient from '../lib/apiClient';

vi.mock('../lib/apiClient', () => {
  return {
    commissionResearchMissionApi: vi.fn(),
    fetchResearchMissionApi: vi.fn(),
    submitMissionFeedbackApi: vi.fn(),
  };
});

describe('useResearchMission Hook (T034)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('initializes with idle state', () => {
    const { result } = renderHook(() => useResearchMission());

    expect(result.current.mission).toBeNull();
    expect(result.current.dossier).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isPolling).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('commissions mission, sets queued state, and initiates polling', async () => {
    (apiClient.commissionResearchMissionApi as any).mockResolvedValueOnce({
      missionId: 'msn-new-1',
      status: 'queued',
      acknowledgedMessage: 'Pheme has queued your inquiry.',
    });

    (apiClient.fetchResearchMissionApi as any).mockResolvedValue({
      mission: {
        id: 'msn-new-1',
        candidateId: 'cand-1',
        rawPrompt: 'Investigate FinOps at Stripe',
        refinedObjective: 'Investigate FinOps at Stripe',
        status: 'in_progress',
        progressState: 'Searching sources (1/3)...',
        requestedAt: new Date().toISOString(),
      },
    });

    const { result } = renderHook(() => useResearchMission());

    await act(async () => {
      await result.current.commissionMission('Investigate FinOps at Stripe');
    });

    expect(apiClient.commissionResearchMissionApi).toHaveBeenCalledWith('Investigate FinOps at Stripe');
    expect(result.current.mission?.id).toBe('msn-new-1');
    expect(result.current.mission?.status).toBe('in_progress');
    expect(result.current.isPolling).toBe(true);

    // Advance timers for polling
    await act(async () => {
      vi.advanceTimersByTime(2500);
    });

    expect(apiClient.fetchResearchMissionApi).toHaveBeenCalledWith('msn-new-1');
  });

  it('stops polling and sets dossier when mission status completes', async () => {
    (apiClient.commissionResearchMissionApi as any).mockResolvedValueOnce({
      missionId: 'msn-completed',
      status: 'queued',
      acknowledgedMessage: 'Queued',
    });

    const completedDossier = {
      id: 'dos-123',
      missionId: 'msn-completed',
      candidateId: 'cand-1',
      topicOrEntity: 'Stripe FinOps',
      generatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
      isStale: false,
      executiveSummary: 'FinOps summary',
      sections: {
        standard: { heading: 'The Standard', summary: 'Std', bulletPoints: [] },
        modernEdge: { heading: 'Modern Edge', summary: 'Edge', bulletPoints: [] },
        traps: { heading: 'Traps', summary: 'Traps', bulletPoints: [] },
        positioningPlaybook: { heading: 'Positioning', summary: 'Playbook', bulletPoints: [] },
      },
      citations: [],
      overallConfidence: 'high',
    };

    (apiClient.fetchResearchMissionApi as any).mockResolvedValueOnce({
      mission: {
        id: 'msn-completed',
        status: 'completed',
        dossierId: 'dos-123',
        progressState: 'Dossier ready',
        requestedAt: new Date().toISOString(),
      },
      dossier: completedDossier,
    });

    const { result } = renderHook(() => useResearchMission());

    await act(async () => {
      await result.current.commissionMission('Investigate Stripe');
    });

    expect(result.current.isPolling).toBe(false);
    expect(result.current.mission?.status).toBe('completed');
    expect(result.current.dossier?.id).toBe('dos-123');
  });

  it('submits feedback for active dossier/mission', async () => {
    (apiClient.submitMissionFeedbackApi as any).mockResolvedValueOnce({ success: true });

    (apiClient.commissionResearchMissionApi as any).mockResolvedValueOnce({
      missionId: 'msn-feed',
      status: 'queued',
      acknowledgedMessage: 'Queued',
    });

    (apiClient.fetchResearchMissionApi as any).mockResolvedValueOnce({
      mission: { id: 'msn-feed', status: 'completed', dossierId: 'dos-feed' },
      dossier: { id: 'dos-feed', topicOrEntity: 'Stripe' },
    });

    const { result } = renderHook(() => useResearchMission());

    await act(async () => {
      await result.current.commissionMission('Test inquiry');
    });

    let success = false;
    await act(async () => {
      success = await result.current.submitFeedback(5, 'Excellent research', [
        { actionType: 'talking_point_used', description: 'Screening round' },
      ]);
    });

    expect(success).toBe(true);
    expect(apiClient.submitMissionFeedbackApi).toHaveBeenCalledWith('dos-feed', {
      usefulnessRating: 5,
      feedbackNotes: 'Excellent research',
      traceableActions: [{ actionType: 'talking_point_used', description: 'Screening round' }],
    });
  });

  it('submits feedback for explicit targetMissionOrDossierId over active mission/dossier', async () => {
    (apiClient.submitMissionFeedbackApi as any).mockResolvedValueOnce({ success: true });

    const { result } = renderHook(() => useResearchMission());

    let success = false;
    await act(async () => {
      success = await result.current.submitFeedback(
        4,
        'Direct dossier feedback',
        [],
        'custom-explicit-dossier-id'
      );
    });

    expect(success).toBe(true);
    expect(apiClient.submitMissionFeedbackApi).toHaveBeenCalledWith('custom-explicit-dossier-id', {
      usefulnessRating: 4,
      feedbackNotes: 'Direct dossier feedback',
      traceableActions: [],
    });
  });
});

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

  it('rejects empty and whitespace-only mission prompts without calling the API', async () => {
    const { result } = renderHook(() => useResearchMission());

    let emptyResult: string | null = 'sentinel';
    let blankResult: string | null = 'sentinel';
    await act(async () => {
      emptyResult = await result.current.commissionMission('');
      blankResult = await result.current.commissionMission('   ');
    });

    expect(emptyResult).toBeNull();
    expect(blankResult).toBeNull();
    expect(apiClient.commissionResearchMissionApi).not.toHaveBeenCalled();
    expect(result.current.error).toBe('Please provide a research inquiry');
  });

  it('sets error and returns null when commission fails', async () => {
    (apiClient.commissionResearchMissionApi as any).mockRejectedValueOnce(new Error('commission boom'));

    const { result } = renderHook(() => useResearchMission());

    let commissioned: string | null = 'sentinel';
    await act(async () => {
      commissioned = await result.current.commissionMission('Investigate Stripe');
    });

    expect(commissioned).toBeNull();
    expect(result.current.error).toBe('commission boom');
    expect(result.current.isLoading).toBe(false);
  });

  it('falls back to the default progress message when acknowledgedMessage is absent', async () => {
    (apiClient.commissionResearchMissionApi as any).mockResolvedValueOnce({ missionId: 'msn-nomsg' });
    (apiClient.fetchResearchMissionApi as any).mockResolvedValue({
      mission: { id: 'msn-nomsg', status: 'in_progress', progressState: 'Queued for investigation...' },
    });

    const { result } = renderHook(() => useResearchMission());

    await act(async () => {
      await result.current.commissionMission('Investigate Stripe');
    });

    expect(result.current.mission?.progressState).toBe('Queued for investigation...');
  });

  it('sets fallback message when a failed mission carries no diagnostics', async () => {
    (apiClient.commissionResearchMissionApi as any).mockResolvedValueOnce({ missionId: 'msn-fail' });
    (apiClient.fetchResearchMissionApi as any).mockResolvedValue({
      mission: { id: 'msn-fail', status: 'failed' },
    });

    const { result } = renderHook(() => useResearchMission());

    await act(async () => {
      await result.current.commissionMission('Investigate Stripe');
    });

    expect(result.current.error).toBe('Research mission failed');
    expect(result.current.isPolling).toBe(false);
  });

  it.each([
    { errorDiagnostics: { error: 'Gemini call failed' }, missionError: undefined, expected: 'Gemini call failed' },
    { errorDiagnostics: undefined, missionError: 'custom mission error', expected: 'custom mission error' },
  ])('surfaces the failure detail ($expected) from a failed mission', async ({ errorDiagnostics, missionError, expected }) => {
    (apiClient.commissionResearchMissionApi as any).mockResolvedValueOnce({ missionId: 'msn-fail' });
    (apiClient.fetchResearchMissionApi as any).mockResolvedValueOnce({
      mission: {
        id: 'msn-fail',
        status: 'failed',
        ...(errorDiagnostics ? { errorDiagnostics } : {}),
        ...(missionError ? { error: missionError } : {}),
      },
    });

    const { result } = renderHook(() => useResearchMission());

    await act(async () => {
      await result.current.commissionMission('Investigate Stripe');
    });

    expect(result.current.error).toBe(expected);
    expect(result.current.isPolling).toBe(false);
  });

  it('discards fetch responses for stale mission ids', async () => {
    (apiClient.commissionResearchMissionApi as any).mockResolvedValueOnce({ missionId: 'msn-a' });
    (apiClient.commissionResearchMissionApi as any).mockResolvedValueOnce({ missionId: 'msn-b' });
    (apiClient.fetchResearchMissionApi as any).mockResolvedValue({
      mission: { id: 'msn-b', status: 'in_progress' },
    });

    const { result } = renderHook(() => useResearchMission());

    await act(async () => {
      await result.current.commissionMission('Mission A');
    });
    await act(async () => {
      await result.current.commissionMission('Mission B');
    });

    (apiClient.fetchResearchMissionApi as any).mockResolvedValueOnce({
      mission: { id: 'msn-a', status: 'completed' },
    });
    await act(async () => {
      await result.current.pollMission('msn-a');
    });

    expect(result.current.mission?.id).toBe('msn-b');
    expect(result.current.mission?.status).toBe('in_progress');
  });

  it('ignores poll errors for stale mission ids', async () => {
    (apiClient.commissionResearchMissionApi as any).mockResolvedValueOnce({ missionId: 'msn-a' });
    (apiClient.commissionResearchMissionApi as any).mockResolvedValueOnce({ missionId: 'msn-b' });
    (apiClient.fetchResearchMissionApi as any).mockResolvedValue({
      mission: { id: 'msn-b', status: 'in_progress' },
    });

    const { result } = renderHook(() => useResearchMission());

    await act(async () => {
      await result.current.commissionMission('Mission A');
    });
    await act(async () => {
      await result.current.commissionMission('Mission B');
    });

    (apiClient.fetchResearchMissionApi as any).mockRejectedValueOnce(new Error('stale read failed'));
    await act(async () => {
      await result.current.pollMission('msn-a');
    });

    expect(result.current.error).toBeNull();
    expect(result.current.isPolling).toBe(true);
  });

  it('sets error and stops polling when the active mission fetch rejects', async () => {
    (apiClient.commissionResearchMissionApi as any).mockResolvedValueOnce({ missionId: 'msn-x' });
    (apiClient.fetchResearchMissionApi as any).mockRejectedValueOnce(new Error('fetch boom'));

    const { result } = renderHook(() => useResearchMission());

    await act(async () => {
      await result.current.commissionMission('Investigate Stripe');
      await result.current.pollMission('msn-x');
    });

    expect(result.current.error).toBe('fetch boom');
    expect(result.current.isPolling).toBe(false);
  });

  it('uses the default message when the active mission fetch rejects with an empty error', async () => {
    (apiClient.commissionResearchMissionApi as any).mockResolvedValueOnce({ missionId: 'msn-x' });
    (apiClient.fetchResearchMissionApi as any).mockRejectedValueOnce(new Error());

    const { result } = renderHook(() => useResearchMission());

    await act(async () => {
      await result.current.commissionMission('Investigate Stripe');
      await result.current.pollMission('msn-x');
    });

    expect(result.current.error).toBe('Failed to poll research mission');
    expect(result.current.isPolling).toBe(false);
  });

  it('returns false with an error when feedback has no active mission or dossier', async () => {
    const { result } = renderHook(() => useResearchMission());

    let success = true;
    await act(async () => {
      success = await result.current.submitFeedback(5);
    });

    expect(success).toBe(false);
    expect(result.current.error).toBe('No active research mission or dossier to submit feedback for');
    expect(apiClient.submitMissionFeedbackApi).not.toHaveBeenCalled();
  });

  it('falls back to mission.dossierId when only a mission is present', async () => {
    (apiClient.commissionResearchMissionApi as any).mockResolvedValueOnce({ missionId: 'msn-dossid' });
    (apiClient.fetchResearchMissionApi as any).mockResolvedValue({
      mission: { id: 'msn-dossid', status: 'in_progress', dossierId: 'dos-from-mission' },
    });
    (apiClient.submitMissionFeedbackApi as any).mockResolvedValueOnce({ success: true });

    const { result } = renderHook(() => useResearchMission());

    await act(async () => {
      await result.current.commissionMission('Investigate Stripe');
    });

    let success = false;
    await act(async () => {
      success = await result.current.submitFeedback(5);
    });

    expect(success).toBe(true);
    expect(apiClient.submitMissionFeedbackApi).toHaveBeenCalledWith('dos-from-mission', expect.anything());
  });

  it('falls back to mission.id when a mission has no dossierId', async () => {
    (apiClient.commissionResearchMissionApi as any).mockResolvedValueOnce({ missionId: 'msn-only' });
    (apiClient.fetchResearchMissionApi as any).mockResolvedValue({
      mission: { id: 'msn-only', status: 'in_progress' },
    });
    (apiClient.submitMissionFeedbackApi as any).mockResolvedValueOnce({ success: true });

    const { result } = renderHook(() => useResearchMission());

    await act(async () => {
      await result.current.commissionMission('Investigate Stripe');
    });

    let success = false;
    await act(async () => {
      success = await result.current.submitFeedback(5);
    });

    expect(success).toBe(true);
    expect(apiClient.submitMissionFeedbackApi).toHaveBeenCalledWith('msn-only', expect.anything());
  });

  it('returns false with an error when submitting feedback rejects', async () => {
    (apiClient.commissionResearchMissionApi as any).mockResolvedValueOnce({ missionId: 'msn-fb' });
    (apiClient.fetchResearchMissionApi as any).mockResolvedValue({
      mission: { id: 'msn-fb', status: 'in_progress', dossierId: 'dos-fb' },
    });
    (apiClient.submitMissionFeedbackApi as any).mockRejectedValueOnce(new Error('feedback boom'));

    const { result } = renderHook(() => useResearchMission());

    await act(async () => {
      await result.current.commissionMission('Investigate Stripe');
    });

    let success = true;
    await act(async () => {
      success = await result.current.submitFeedback(5);
    });

    expect(success).toBe(false);
    expect(result.current.error).toBe('feedback boom');
  });

  it('starts polling on mount when an initial mission id is provided, and reset clears state', async () => {
    (apiClient.fetchResearchMissionApi as any).mockResolvedValue({
      mission: { id: 'msn-init', status: 'in_progress' },
    });

    const { result } = renderHook(() => useResearchMission('msn-init'));

    await act(async () => {
      await result.current.pollMission('msn-init');
    });

    expect(result.current.isPolling).toBe(true);
    expect(result.current.mission?.id).toBe('msn-init');

    act(() => {
      result.current.clearError();
      result.current.reset();
    });

    expect(result.current.mission).toBeNull();
    expect(result.current.isPolling).toBe(false);
    expect(result.current.isLoading).toBe(false);
  });
});

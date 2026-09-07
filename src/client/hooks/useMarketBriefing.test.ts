/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useMarketBriefing } from './useMarketBriefing';
import * as apiClient from '../lib/apiClient';
import type { MarketSignal, BriefingApiResponse } from '../types/marketIntel';

vi.mock('../lib/apiClient');

describe('useMarketBriefing hook (T021)', () => {
  const mockSignal1: MarketSignal = {
    id: 'sig-1',
    candidateId: 'test-user',
    statement: 'Stripe expanding Payments orchestration engine.',
    strategicImplication: 'Highlight distributed idempotency patterns in interviews.',
    targetEntity: 'Stripe',
    entityType: 'company',
    sourceUrl: 'https://stripe.com/blog/payments',
    sourceTitle: 'Stripe Engineering Blog',
    sourceTier: 'primary',
    confidence: 'high',
    retrievedAt: new Date().toISOString(),
    provenance: { evaluatedCount: 4, passedGateCount: 1 },
    status: 'active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const mockSignal2: MarketSignal = {
    id: 'sig-2',
    candidateId: 'test-user',
    statement: 'Databricks launches new AI lakehouse governance module.',
    strategicImplication: 'Address data governance and compliance in staff TPM chats.',
    targetEntity: 'Databricks',
    entityType: 'company',
    sourceUrl: 'https://databricks.com/blog/governance',
    sourceTitle: 'Databricks Blog',
    sourceTier: 'primary',
    confidence: 'high',
    retrievedAt: new Date().toISOString(),
    provenance: { evaluatedCount: 4, passedGateCount: 1 },
    status: 'active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const mockBriefingResponse: BriefingApiResponse = {
    signals: [mockSignal1, mockSignal2],
    provenance: {
      lastSweepDate: new Date().toISOString(),
      evaluatedCount: 4,
      passedGateCount: 2,
      provenanceMessage: '4 candidate signals evaluated, 2 passed relevance gate',
    },
    isSparseProfile: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(apiClient.fetchMarketBriefingApi).mockResolvedValue(mockBriefingResponse);
  });

  it('loads briefing data on mount', async () => {
    const { result } = renderHook(() => useMarketBriefing());

    expect(result.current.isLoading).toBe(true);

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.signals).toHaveLength(2);
    expect(result.current.signals[0].id).toBe('sig-1');
    expect(result.current.isSparseProfile).toBe(false);
    expect(result.current.provenance?.evaluatedCount).toBe(4);
    expect(apiClient.fetchMarketBriefingApi).toHaveBeenCalledTimes(1);
  });

  it('handles sparse profile status properly', async () => {
    vi.mocked(apiClient.fetchMarketBriefingApi).mockResolvedValue({
      signals: [],
      provenance: {
        lastSweepDate: new Date().toISOString(),
        evaluatedCount: 0,
        passedGateCount: 0,
        provenanceMessage: 'No signals evaluated. Candidate search brief is sparse.',
      },
      isSparseProfile: true,
    });

    const { result } = renderHook(() => useMarketBriefing());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.signals).toHaveLength(0);
    expect(result.current.isSparseProfile).toBe(true);
  });

  it('optimistically removes dismissed signal and calls dismissMarketSignalApi', async () => {
    let resolveDismiss: (val: any) => void;
    const dismissPromise = new Promise((resolve) => {
      resolveDismiss = resolve;
    });
    vi.mocked(apiClient.dismissMarketSignalApi).mockReturnValue(dismissPromise as any);

    const { result } = renderHook(() => useMarketBriefing());

    await waitFor(() => {
      expect(result.current.signals).toHaveLength(2);
    });

    act(() => {
      result.current.dismissSignal('sig-1', 'irrelevant', 'Not in my target domain');
    });

    // Verify optimistic removal immediately
    expect(result.current.signals).toHaveLength(1);
    expect(result.current.signals[0].id).toBe('sig-2');

    // Resolve API call
    await act(async () => {
      resolveDismiss!({ success: true, signalId: 'sig-1', status: 'dismissed' });
      await dismissPromise;
    });

    expect(apiClient.dismissMarketSignalApi).toHaveBeenCalledWith('sig-1', {
      reason: 'irrelevant',
      notes: 'Not in my target domain',
    });
    expect(result.current.signals).toHaveLength(1);
  });

  it('rolls back optimistic dismiss if API call fails', async () => {
    vi.mocked(apiClient.dismissMarketSignalApi).mockRejectedValue(new Error('Network error'));

    const { result } = renderHook(() => useMarketBriefing());

    await waitFor(() => {
      expect(result.current.signals).toHaveLength(2);
    });

    await act(async () => {
      try {
        await result.current.dismissSignal('sig-1', 'outdated');
      } catch {
        // Handled in hook or rethrown
      }
    });

    // Rollback restores sig-1
    expect(result.current.signals).toHaveLength(2);
    expect(result.current.signals.some((s) => s.id === 'sig-1')).toBe(true);
    expect(result.current.error).toContain('Network error');
  });

  it('optimistically removes signal on save-to-prep and rolls back on failure', async () => {
    let resolveSave: (val: any) => void;
    const savePromise = new Promise((resolve) => {
      resolveSave = resolve;
    });
    vi.mocked(apiClient.saveMarketSignalToPrepApi).mockReturnValue(savePromise as any);

    const { result } = renderHook(() => useMarketBriefing());

    await waitFor(() => {
      expect(result.current.signals).toHaveLength(2);
    });

    act(() => {
      result.current.saveSignalToPrep('sig-2');
    });

    // Optimistic check
    expect(result.current.signals).toHaveLength(1);
    expect(result.current.signals[0].id).toBe('sig-1');

    await act(async () => {
      resolveSave!({ success: true, signalId: 'sig-2', status: 'saved_to_prep', savedToCompany: 'Databricks' });
      await savePromise;
    });

    expect(apiClient.saveMarketSignalToPrepApi).toHaveBeenCalledWith('sig-2');
    expect(result.current.signals).toHaveLength(1);
  });

  it('triggers manual sweep and refreshes briefing', async () => {
    vi.mocked(apiClient.triggerMarketSweepApi).mockResolvedValue({ success: true });

    const { result } = renderHook(() => useMarketBriefing());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      await result.current.triggerSweep('weekly');
    });

    expect(apiClient.triggerMarketSweepApi).toHaveBeenCalledWith('weekly');
    // Called once on mount, once after sweep
    expect(apiClient.fetchMarketBriefingApi).toHaveBeenCalledTimes(2);
  });

  it('sets error when briefing fetch fails', async () => {
    vi.mocked(apiClient.fetchMarketBriefingApi).mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => useMarketBriefing());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.error).toContain('boom');
  });

  it('falls back to default message when briefing fetch fails with empty message', async () => {
    vi.mocked(apiClient.fetchMarketBriefingApi).mockRejectedValue(new Error());

    const { result } = renderHook(() => useMarketBriefing());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.error).toBe('Failed to load market intelligence briefing');
  });

  it('handles a briefing response without signals or provenance keys', async () => {
    vi.mocked(apiClient.fetchMarketBriefingApi).mockResolvedValue({ isSparseProfile: true } as BriefingApiResponse);

    const { result } = renderHook(() => useMarketBriefing());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.signals).toEqual([]);
    expect(result.current.provenance).toBeNull();
    expect(result.current.isSparseProfile).toBe(true);
  });

  it('rolls back optimistic save-to-prep and surfaces message on failure', async () => {
    vi.mocked(apiClient.saveMarketSignalToPrepApi).mockRejectedValue(new Error('Network error'));

    const { result } = renderHook(() => useMarketBriefing());

    await waitFor(() => {
      expect(result.current.signals).toHaveLength(2);
    });

    await act(async () => {
      try {
        await result.current.saveSignalToPrep('sig-2');
      } catch {
        // Hook rethrows after rollback
      }
    });

    expect(result.current.signals).toHaveLength(2);
    expect(result.current.signals.some((s) => s.id === 'sig-2')).toBe(true);
    expect(result.current.error).toContain('Network error');
  });

  it('uses default message when save-to-prep fails with empty error message', async () => {
    vi.mocked(apiClient.saveMarketSignalToPrepApi).mockRejectedValue(new Error());

    const { result } = renderHook(() => useMarketBriefing());

    await waitFor(() => {
      expect(result.current.signals).toHaveLength(2);
    });

    await act(async () => {
      try {
        await result.current.saveSignalToPrep('sig-2');
      } catch {
        // Hook rethrows after rollback
      }
    });

    expect(result.current.error).toBe('Failed to save signal to prep');
    expect(result.current.signals).toHaveLength(2);
  });

  it('surfaces error and clears isSweeping when sweep fails', async () => {
    vi.mocked(apiClient.triggerMarketSweepApi).mockRejectedValue(new Error('Sweep failed'));

    const { result } = renderHook(() => useMarketBriefing());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      try {
        await result.current.triggerSweep('monthly');
      } catch {
        // Hook rethrows
      }
    });

    expect(apiClient.triggerMarketSweepApi).toHaveBeenCalledWith('monthly');
    expect(result.current.error).toContain('Sweep failed');
    expect(result.current.isSweeping).toBe(false);
  });

  it('uses default message when sweep fails with empty error message', async () => {
    vi.mocked(apiClient.triggerMarketSweepApi).mockRejectedValue(new Error());

    const { result } = renderHook(() => useMarketBriefing());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      try {
        await result.current.triggerSweep();
      } catch {
        // Hook rethrows
      }
    });

    expect(apiClient.triggerMarketSweepApi).toHaveBeenCalledWith('weekly');
    expect(result.current.error).toBe('Failed to trigger market sweep');
  });

  it('clears error state on clearError', async () => {
    vi.mocked(apiClient.triggerMarketSweepApi).mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => useMarketBriefing());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    await act(async () => {
      try {
        await result.current.triggerSweep();
      } catch {
        // Hook rethrows
      }
    });

    expect(result.current.error).not.toBeNull();

    act(() => {
      result.current.clearError();
    });

    expect(result.current.error).toBeNull();
  });
});

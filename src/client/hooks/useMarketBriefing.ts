import { useState, useEffect, useCallback, useRef } from 'react';
import type {
  MarketSignal,
  BriefingApiResponse,
  DismissReasonChip,
} from '../types/marketIntel';
import {
  fetchMarketBriefingApi,
  dismissMarketSignalApi,
  saveMarketSignalToPrepApi,
  triggerMarketSweepApi,
} from '../lib/apiClient';

export interface UseMarketBriefingReturn {
  signals: MarketSignal[];
  provenance: BriefingApiResponse['provenance'] | null;
  isSparseProfile: boolean;
  isLoading: boolean;
  isSweeping: boolean;
  error: string | null;
  dismissSignal: (signalId: string, reason: DismissReasonChip, notes?: string) => Promise<void>;
  saveSignalToPrep: (signalId: string) => Promise<void>;
  refetch: () => Promise<void>;
  triggerSweep: (cadence?: 'weekly' | 'monthly') => Promise<void>;
  clearError: () => void;
}

export function useMarketBriefing(): UseMarketBriefingReturn {
  const [signals, setSignals] = useState<MarketSignal[]>([]);
  const [provenance, setProvenance] = useState<BriefingApiResponse['provenance'] | null>(null);
  const [isSparseProfile, setIsSparseProfile] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSweeping, setIsSweeping] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const signalsRef = useRef<MarketSignal[]>([]);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    signalsRef.current = signals;
  }, [signals]);

  const fetchBriefing = useCallback(async () => {
    try {
      if (isMountedRef.current) {
        setIsLoading(true);
        setError(null);
      }
      const res = await fetchMarketBriefingApi();
      if (isMountedRef.current) {
        setSignals(res.signals || []);
        signalsRef.current = res.signals || [];
        setProvenance(res.provenance || null);
        setIsSparseProfile(Boolean(res.isSparseProfile));
      }
    } catch (err: any) {
      if (isMountedRef.current) {
        setError(err.message || 'Failed to load market intelligence briefing');
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchBriefing();
  }, [fetchBriefing]);

  const dismissSignal = useCallback(
    async (signalId: string, reason: DismissReasonChip, notes?: string) => {
      const previousSignals = [...signalsRef.current];
      // Optimistic update
      setSignals((prev) => prev.filter((s) => s.id !== signalId));

      try {
        await dismissMarketSignalApi(signalId, { reason, notes });
      } catch (err: any) {
        // Rollback
        setSignals(previousSignals);
        setError(err.message || 'Failed to dismiss signal');
        throw err;
      }
    },
    [],
  );

  const saveSignalToPrep = useCallback(async (signalId: string) => {
    const previousSignals = [...signalsRef.current];
    // Optimistic update
    setSignals((prev) => prev.filter((s) => s.id !== signalId));

    try {
      await saveMarketSignalToPrepApi(signalId);
    } catch (err: any) {
      // Rollback
      setSignals(previousSignals);
      setError(err.message || 'Failed to save signal to prep');
      throw err;
    }
  }, []);

  const triggerSweep = useCallback(
    async (cadence: 'weekly' | 'monthly' = 'weekly') => {
      try {
        setIsSweeping(true);
        setError(null);
        await triggerMarketSweepApi(cadence);
        await fetchBriefing();
      } catch (err: any) {
        setError(err.message || 'Failed to trigger market sweep');
        throw err;
      } finally {
        setIsSweeping(false);
      }
    },
    [fetchBriefing],
  );

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    signals,
    provenance,
    isSparseProfile,
    isLoading,
    isSweeping,
    error,
    dismissSignal,
    saveSignalToPrep,
    refetch: fetchBriefing,
    triggerSweep,
    clearError,
  };
}

import { useState, useEffect, useCallback, useRef } from 'react';
import type {
  ResearchMission,
  IntelligenceDossier,
  DownstreamAction,
} from '../types/marketIntel';
import {
  commissionResearchMissionApi,
  fetchResearchMissionApi,
  submitMissionFeedbackApi,
} from '../lib/apiClient';

export interface UseResearchMissionReturn {
  mission: ResearchMission | null;
  dossier: IntelligenceDossier | null;
  isLoading: boolean;
  isPolling: boolean;
  error: string | null;
  commissionMission: (prompt: string) => Promise<string | null>;
  pollMission: (missionId: string) => Promise<void>;
  submitFeedback: (
    rating: number,
    notes?: string,
    actions?: Array<{ actionType: DownstreamAction; description: string }>,
    targetMissionOrDossierId?: string
  ) => Promise<boolean>;
  clearError: () => void;
  reset: () => void;
}

export function useResearchMission(initialMissionId?: string): UseResearchMissionReturn {
  const [mission, setMission] = useState<ResearchMission | null>(null);
  const [dossier, setDossier] = useState<IntelligenceDossier | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isPolling, setIsPolling] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const activeMissionIdRef = useRef<string | null>(initialMissionId || null);

  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    setIsPolling(false);
  }, []);

  const pollMission = useCallback(async (missionId: string) => {
    try {
      const res = await fetchResearchMissionApi(missionId);
      // Sequence guard: discard responses for stale missions if a newer mission was initiated
      if (activeMissionIdRef.current !== missionId) {
        return;
      }
      setMission(res.mission);
      if (res.dossier) {
        setDossier(res.dossier);
      }

      if (res.mission.status === 'completed' || res.mission.status === 'failed') {
        stopPolling();
        if (res.mission.status === 'failed') {
          const errMsg =
            (res.mission.errorDiagnostics as Record<string, unknown> | undefined)?.error ||
            (res.mission as any).error ||
            'Research mission failed';
          setError(String(errMsg));
        }
      }
    } catch (err: any) {
      if (activeMissionIdRef.current !== missionId) {
        return;
      }
      setError(err.message || 'Failed to poll research mission');
      stopPolling();
    }
  }, [stopPolling]);

  const startPolling = useCallback((missionId: string) => {
    stopPolling();
    activeMissionIdRef.current = missionId;
    setIsPolling(true);

    // Initial fetch
    pollMission(missionId);

    // Poll every 2.5 seconds
    pollIntervalRef.current = setInterval(() => {
      pollMission(missionId);
    }, 2500);
  }, [pollMission, stopPolling]);

  const commissionMission = useCallback(async (prompt: string): Promise<string | null> => {
    if (!prompt || !prompt.trim()) {
      setError('Please provide a research inquiry');
      return null;
    }

    try {
      setIsLoading(true);
      setError(null);
      setDossier(null);

      const res = await commissionResearchMissionApi(prompt.trim());
      const newMissionId = res.missionId;

      setMission({
        id: newMissionId,
        candidateId: '',
        rawPrompt: prompt.trim(),
        refinedObjective: prompt.trim(),
        status: 'queued',
        progressState: res.acknowledgedMessage || 'Queued for investigation...',
        requestedAt: new Date().toISOString(),
      });

      startPolling(newMissionId);
      return newMissionId;
    } catch (err: any) {
      setError(err.message || 'Failed to commission research mission');
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [startPolling]);

  const submitFeedback = useCallback(
    async (
      rating: number,
      notes?: string,
      actions?: Array<{ actionType: DownstreamAction; description: string }>,
      targetMissionOrDossierId?: string
    ): Promise<boolean> => {
      const targetId = targetMissionOrDossierId || dossier?.id || mission?.dossierId || mission?.id;
      if (!targetId) {
        setError('No active research mission or dossier to submit feedback for');
        return false;
      }

      try {
        setError(null);
        await submitMissionFeedbackApi(targetId, {
          usefulnessRating: rating,
          feedbackNotes: notes,
          traceableActions: actions,
        });
        return true;
      } catch (err: any) {
        setError(err.message || 'Failed to submit feedback');
        return false;
      }
    },
    [dossier, mission]
  );

  const clearError = useCallback(() => setError(null), []);

  const reset = useCallback(() => {
    stopPolling();
    setMission(null);
    setDossier(null);
    setError(null);
    setIsLoading(false);
    activeMissionIdRef.current = null;
  }, [stopPolling]);

  // Clean up polling interval on unmount
  useEffect(() => {
    if (initialMissionId) {
      startPolling(initialMissionId);
    }
    return () => {
      stopPolling();
    };
  }, [initialMissionId, startPolling, stopPolling]);

  return {
    mission,
    dossier,
    isLoading,
    isPolling,
    error,
    commissionMission,
    pollMission,
    submitFeedback,
    clearError,
    reset,
  };
}

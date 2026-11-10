import { auth } from './auth';
import {
  TrackedJobApplication,
  TrackedJobApplicationPatch,
  ArchiveFeedback,
  JobContextPayload,
  ArticleContextPayload,
  DigestFeedResponse,
  ApplicationSimulation,
  SimulationProgress,
  SimulationVerdict,
} from '@/shared/types';

export function formatLocalCalendarDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
async function getAuthHeaders(): Promise<Record<string, string>> {
  if (import.meta.env.DEV && typeof window !== 'undefined' && window.localStorage?.getItem('E2E_MOCK_USER') === 'true') {
    return { Authorization: 'Bearer valid-mock-token' };
  }
  const token = auth.currentUser ? await auth.currentUser.getIdToken() : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export const fetchModelsApi = async () => {
  const res = await fetch('/api/models', {
    headers: { ...(await getAuthHeaders()) },
  });
  if (!res.ok) {
    throw new Error('Failed to fetch models');
  }
  const data = await res.json();
  return data;
};

async function readSSEStream(response: Response, onChunk: (chunk: string) => void): Promise<any> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('No reader found in stream');

  const decoder = new TextDecoder('utf-8');
  let result = null;
  let streamDone = false;
  let receivedDone = false;
  let buffer = '';

  while (!streamDone && !receivedDone) {
    const { value, done: readerDone } = await reader.read();
    streamDone = readerDone;

    if (value) {
      buffer += decoder.decode(value, { stream: true });
      let newlineIndex;

      while ((newlineIndex = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newlineIndex).trim();
        buffer = buffer.slice(newlineIndex + 1);

        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.substring(6));
            if (data.type === 'chunk') {
              onChunk(data.text);
            } else if (data.type === 'done') {
              receivedDone = true;
              result = data.result;
            } else if (data.type === 'error') {
              throw new Error(data.error);
            }
          } catch (e: any) {
            if (e.message !== 'Unexpected end of JSON input' && !e.message.includes('is not valid JSON')) {
              throw e;
            }
          }
        }
      }
    }
  }
  return result;
}

export const uploadResumeApi = async (
  params: { resumeId: string; fileName: string; resumeStorageUrl: string; mimeType: string },
  intent?: string,
  threadId?: string,
) => {
  const res = await fetch('/api/onboarding/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
    body: JSON.stringify({ ...params, intent, threadId }),
  });

  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
};

export const initOnboardingThreadApi = async (intent?: string, threadId?: string) => {
  const res = await fetch('/api/onboarding/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
    body: JSON.stringify({ intent, threadId }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
};

export const replaceResumeApi = async (
  threadId: string,
  params: { resumeId: string; fileName: string; resumeStorageUrl: string; mimeType: string },
) => {
  const res = await fetch('/api/onboarding/replace-resume', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
    body: JSON.stringify({ threadId, ...params }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
};

export const syncLangGraphProfileApi = async (threadId: string, profile: any) => {
  const res = await fetch(`/api/onboarding/profile-sync/${threadId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
    body: JSON.stringify({ profile }),
  });

  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
};

export const fetchChatHistoryApi = async (threadId: string) => {
  const res = await fetch(`/api/onboarding/history/${threadId}`, {
    headers: { ...(await getAuthHeaders()) },
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
};

export const postChatMessageApi = async (
  threadId: string | null,
  message: string,
  jobContext?: JobContextPayload,
  articleContext?: ArticleContextPayload,
) => {
  if (!threadId) throw new Error('No threadId provided');
  const res = await fetch(`/api/onboarding/message/${threadId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
    body: JSON.stringify({
      message,
      ...(jobContext ? { jobContext } : {}),
      ...(articleContext ? { articleContext } : {}),
    }),
  });
  if (!res.ok) {
    throw new Error('Failed to send message to graph');
  }
  return res; // We don't usually await json() here since ChatInterface didn't
};

export const sendOnboardingMessageApi = postChatMessageApi;

export const startChatStreamApi = async (
  threadId: string | null,
  signal?: AbortSignal,
  onChunk?: (chunk: string) => void,
) => {
  if (!threadId) throw new Error('No threadId provided');
  const response = await fetch(`/api/onboarding/stream/${threadId}`, {
    headers: { ...(await getAuthHeaders()) },
    signal,
  });
  if (!response.ok) {
    throw new Error(`Stream request failed with status ${response.status}`);
  }
  return readSSEStream(response, onChunk || (() => {}));
};

export const fetchOnboardingStateApi = async () => {
  const res = await fetch('/api/onboarding/state', {
    headers: { ...(await getAuthHeaders()) },
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
};

export const fetchTrackedJobsApi = async (params?: {
  stage?: string;
  includeArchived?: boolean;
  includeMismatches?: boolean;
  verdict?: SimulationVerdict | string;
}): Promise<{
  jobs: TrackedJobApplication[];
  total: number;
  totalCount?: number;
  qualifyingCount?: number;
  mismatchCount?: number;
  pendingResimulationCount?: number;
}> => {
  const query = new URLSearchParams();
  if (params?.stage) query.set('stage', params.stage);
  if (params?.includeArchived) query.set('includeArchived', 'true');
  if (params?.includeMismatches !== undefined) query.set('includeMismatches', String(params.includeMismatches));
  if (params?.verdict && params.verdict !== 'all') query.set('verdict', params.verdict);
  const qs = query.toString() ? `?${query.toString()}` : '';

  const res = await fetch(`/api/jobs${qs}`, {
    headers: { ...(await getAuthHeaders()) },
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error || 'Failed to fetch jobs');
  return data;
};

export const toggleJobPunchlistApi = async (
  identityHash: string,
  punchlistId: string,
  completed: boolean,
): Promise<{
  identityHash: string;
  simulationProgress: SimulationProgress;
}> => {
  const res = await fetch(`/api/jobs/${identityHash}/punchlist`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    },
    body: JSON.stringify({ punchlistId, completed }),
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error || 'Failed to toggle punchlist item');
  return data;
};

export const resimulateTrackedJobApi = async (
  identityHash: string,
): Promise<{
  identityHash: string;
  simulation: ApplicationSimulation;
  simulationProgress: SimulationProgress;
}> => {
  const res = await fetch(`/api/jobs/${identityHash}/resimulate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    },
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error || 'Failed to re-simulate job');
  return data;
};

export const updateTrackedJobApi = async (
  identityHash: string,
  patch: TrackedJobApplicationPatch,
): Promise<TrackedJobApplication> => {
  const res = await fetch(`/api/jobs/${identityHash}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    },
    body: JSON.stringify(patch),
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error || 'Failed to update job');
  return data;
};

export const archiveTrackedJobApi = async (
  identityHash: string,
  feedback?: ArchiveFeedback,
): Promise<{
  success: boolean;
  identityHash: string;
  memoryUpdated: boolean;
  exclusionsAppended?: string[];
}> => {

  const res = await fetch(`/api/jobs/${identityHash}/archive`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    },
    body: JSON.stringify(feedback || {}),
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error || 'Failed to archive job');
  return data;
};

export const triggerJobDiscoveryApi = async (params?: {
  forceRun?: boolean;
}): Promise<{ success: boolean; executionRecord: any }> => {
  const res = await fetch('/api/jobs/discover', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    },
    body: JSON.stringify({ forceRun: params?.forceRun ?? true }),
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error || 'Failed to trigger job discovery');
  return data;
};

export const fetchDailyDigestApi = async (params?: {
  localDate?: string;
  cursor?: string;
  limit?: number;
}): Promise<DigestFeedResponse> => {
  const query = new URLSearchParams();
  query.set('localDate', params?.localDate || formatLocalCalendarDate());
  if (params?.cursor) query.set('cursor', params.cursor);
  if (params?.limit !== undefined) query.set('limit', String(params.limit));
  const qs = query.toString() ? `?${query.toString()}` : '';

  const res = await fetch(`/api/market-intel/digest${qs}`, {
    headers: { ...(await getAuthHeaders()) },
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(data.error || 'Failed to fetch daily digest');
  return data;
};

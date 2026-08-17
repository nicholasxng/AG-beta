import { auth } from './auth';

async function getAuthHeaders(): Promise<Record<string, string>> {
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

export const fetchJobsApi = async (sheetId: string, accessToken: string) => {
  const jobsRes = await fetch('/api/sheets/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
    body: JSON.stringify({ sheetId, accessToken }),
  });
  const data = await jobsRes.json();
  if (data.error) throw new Error(data.error);
  return data;
};

export const readGoogleDocApi = async (documentId: string, accessToken: string) => {
  const res = await fetch('/api/docs/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ documentId, accessToken }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
};

export const createGoogleDocApi = async (title: string, content: string, accessToken: string) => {
  const res = await fetch('/api/docs/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, content, accessToken }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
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

export const startWorkflowStreamingApi = async (
  payload: any,
  signal: AbortSignal,
  onChunk: (chunk: string) => void,
) => {
  const response = await fetch('/api/workflow/start?stream=true', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify(payload),
  });
  return readSSEStream(response, onChunk);
};

export const resumeWorkflowStreamingApi = async (payload: any, onChunk: (chunk: string) => void) => {
  const response = await fetch('/api/workflow/resume?stream=true', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readSSEStream(response, onChunk);
};

export const resumeWorkflowJsonApi = async (payload: any) => {
  const res = await fetch('/api/workflow/resume', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const result = await res.json();
  if (result.error) throw new Error(result.error);
  return result;
};

export const uploadResumeApi = async (
  resumeStorageUrl: string,
  mimeType: string,
  intent?: string,
  threadId?: string,
) => {
  const res = await fetch('/api/onboarding/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
    body: JSON.stringify({ resumeStorageUrl, mimeType, intent, threadId }),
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

export const replaceResumeApi = async (threadId: string, resumeStorageUrl: string, mimeType: string) => {
  const res = await fetch('/api/onboarding/replace-resume', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
    body: JSON.stringify({ threadId, resumeStorageUrl, mimeType }),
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

export const postChatMessageApi = async (threadId: string | null, message: string) => {
  if (!threadId) throw new Error('No threadId provided');
  const res = await fetch(`/api/onboarding/message/${threadId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
    body: JSON.stringify({ message }),
  });
  if (!res.ok) {
    throw new Error('Failed to send message to graph');
  }
  return res; // We don't usually await json() here since ChatInterface didn't
};

export const startChatStreamApi = async (
  threadId: string | null,
  onMessage: (event: MessageEvent) => void,
  onError: (event: Event) => void,
) => {
  if (!threadId) throw new Error('No threadId provided');
  const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
  const url = token ? `/api/onboarding/stream/${threadId}?token=${token}` : `/api/onboarding/stream/${threadId}`;
  const eventSource = new EventSource(url);
  eventSource.onmessage = onMessage;
  eventSource.onerror = onError;
  return eventSource;
};

export const fetchOnboardingStateApi = async () => {
  const res = await fetch('/api/onboarding/state', {
    headers: { ...(await getAuthHeaders()) },
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
};


/**
 * Extracted profile sync logic.
 * Refactoring rationale: AppShell contained a large useEffect that handled
 * initializing LangGraph thread IDs, syncing profile data, and fetching chat history.
 * Extracting this side-effect logic into a custom hook decouples the UI layout component
 * from complex network and backend initialization state.
 */
import { useState, useEffect, useRef } from 'react';
import { INITIAL_PROFILE } from '../mockData';
import { syncLangGraphProfileApi, fetchChatHistoryApi } from '../lib/apiClient';
import { getChatHistory } from '../lib/firestore';
import { chatStore } from '../lib/ChatStore';
import { Profile } from '../types';

interface UseProfileSyncParams {
  user: any;
  fetchedProfile: Profile | null;
  profile: Profile;
  setProfile: (p: Profile) => void;
  workflowThreadId: string | null;
  setWorkflowThreadId?: (id: string) => void;
  isResetting?: boolean;
}

export function useProfileSync({
  user,
  fetchedProfile,
  profile,
  setProfile,
  workflowThreadId,
  setWorkflowThreadId,
  isResetting = false,
}: UseProfileSyncParams) {
  const [isHistoryLoading, setIsHistoryLoading] = useState<boolean>(false);
  const syncedUidRef = useRef<string | null>(null);

  useEffect(() => {
    if (isResetting) return;
    if (fetchedProfile && profile === INITIAL_PROFILE) {
      const currentUidKey = user?.uid || 'anonymous';
      if (syncedUidRef.current === currentUidKey) return;
      syncedUidRef.current = currentUidKey;

      setProfile(fetchedProfile);
      if (!workflowThreadId && setWorkflowThreadId) {
        const newThreadId = user?.uid || crypto.randomUUID();
        setIsHistoryLoading(true);
        // Must await sync BEFORE setting thread ID so the backend doesn't start the FTUE
        syncLangGraphProfileApi(newThreadId, { ...fetchedProfile, status: fetchedProfile.status || 'VERIFYING' })
          .then(async () => {
            try {
              // Direct client-side Firestore fetch (authenticated via Firebase Auth context)
              const firestoreMsgs = await getChatHistory(newThreadId);
              if (firestoreMsgs && firestoreMsgs.length > 0) {
                const formatted = firestoreMsgs.map((m: any, idx: number) => ({
                  id: m.id || `hist-${Date.now()}-${idx}`,
                  sender: m.sender,
                  text: m.text,
                  timestamp: (m.timestamp as any)?.toDate?.()?.toISOString() || new Date().toISOString(),
                  ...(m.jobContext ? { jobContext: m.jobContext } : {}),
                }));
                chatStore.setState({ messages: formatted });
              } else {
                const history = await fetchChatHistoryApi(newThreadId);
                if (history.messages && history.messages.length > 0) {
                  chatStore.setState({ messages: history.messages });
                }
              }
            } catch (e) {
              console.error('Failed to fetch history:', e);
            } finally {
              setWorkflowThreadId(newThreadId);
              setIsHistoryLoading(false);
            }
          })
          .catch((err) => {
            console.error('Failed to sync returning user profile:', err);
            setWorkflowThreadId(newThreadId);
            setIsHistoryLoading(false);
          });
      }
    }
  }, [fetchedProfile, profile, workflowThreadId, setWorkflowThreadId, user?.uid, setProfile, isResetting]);

  return { isHistoryLoading };
}

import { useCallback } from 'react';
import { User } from 'firebase/auth';
import { Profile } from '../types';
import { chatStore } from '../lib/ChatStore';
import { INITIAL_PROFILE, MOCK_USER_ID } from '../mockData';

interface UseProfileResetProps {
  user: User | null;
  handleLogout?: () => Promise<void>;
  setProfile: (profile: Profile) => void;
  workflowState?: {
    clearWorkflowState?: () => void;
  };
  clearFetchedProfile?: () => void;
  setIsResetting?: (val: boolean) => void;
}

export const useProfileReset = ({
  user,
  handleLogout,
  setProfile,
  workflowState,
  clearFetchedProfile,
  setIsResetting,
}: UseProfileResetProps) => {
  const handleResetProfile = useCallback(async () => {
    if (user && user.uid !== MOCK_USER_ID) {
      const confirmed = window.confirm("Are you sure you want to reset your profile? All data will be lost.");
      if (!confirmed) return;

      setIsResetting?.(true);

      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/onboarding/reset', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ threadId: user.uid }),
        });

        if (!res.ok) {
          setIsResetting?.(false);
          throw new Error('Failed to reset profile on backend');
        }

        // Clear per-UID local storage keys
        localStorage.removeItem(`recruiter_seen_jobs_${user.uid}`);

        // Reset in-memory states
        clearFetchedProfile?.();
        chatStore.reset();
        setProfile(INITIAL_PROFILE);
        if (workflowState?.clearWorkflowState) {
          workflowState.clearWorkflowState();
        }

        // Hard reload to re-fetch useOnboarding and show onboarding flow
        window.location.reload();
        return;
      } catch (err) {
        setIsResetting?.(false);
        console.error('Failed to reset profile:', err);
        alert('Failed to reset profile. Please try again.');
        return;
      }
    }

    // Fallback for mock user
    if (handleLogout) {
      setIsResetting?.(true);
      clearFetchedProfile?.();
      await handleLogout();
      setProfile(INITIAL_PROFILE);
      chatStore.reset();
      if (workflowState?.clearWorkflowState) {
        workflowState.clearWorkflowState();
      }
      setIsResetting?.(false);
    }
  }, [user, handleLogout, setProfile, workflowState, clearFetchedProfile, setIsResetting]);

  return { handleResetProfile };
};

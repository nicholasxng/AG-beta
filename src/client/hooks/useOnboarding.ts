import { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/auth';
import { MOCK_USER_ID } from '../mockData';
import type { User } from 'firebase/auth';
import { Profile } from '../types';
import { fetchOnboardingStateApi } from '../lib/apiClient';

export function useOnboarding(
  user: User | null,
  workflowThreadId: string | null,
  onRestoreSession?: (threadId: string, profile: Profile | null, messages?: any[]) => void,
) {
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [fetchedProfile, setFetchedProfile] = useState<Profile | null>(null);

  useEffect(() => {
    async function checkResume() {
      if (!user) {
        setShowOnboarding(false);
        return;
      }
      if (workflowThreadId) {
        setShowOnboarding(false);
        return;
      }

      if (typeof localStorage !== 'undefined' && localStorage.getItem('E2E_SKIP_ONBOARDING')) {
        setShowOnboarding(false);
        return;
      }

      if (user.uid === MOCK_USER_ID) {
        setShowOnboarding(true);
        return;
      }

      setIsChecking(true);
      try {
        // 1. Check backend onboarding state (checks user_profiles, LangGraph checkpointer, and Storage)
        const state = await fetchOnboardingStateApi().catch((e) => {
          console.warn('Failed to fetch backend onboarding state, falling back to Firestore client SDK:', e);
          return null;
        });

        if (state && state.hasActiveSession) {
          if (state.profile) {
            setFetchedProfile(state.profile as Profile);
          }
          setShowOnboarding(false);
          if (onRestoreSession) {
            onRestoreSession(state.threadId || user.uid, state.profile as Profile | null, state.messages);
          }
          return;
        }

        // 2. Client-side Firestore fallback
        const profileRef = doc(db, 'user_profiles', user.uid);
        const profileDoc = await Promise.race([
          getDoc(profileRef),
          new Promise<any>((_, reject) => setTimeout(() => reject(new Error('Firestore fetch timed out')), 10000)),
        ]);

        if (!profileDoc.exists()) {
          setShowOnboarding(true);
        } else {
          const data = profileDoc.data();
          setFetchedProfile(data as Profile);
          if (!data.experience || data.experience.length === 0) {
            setShowOnboarding(true);
          } else {
            setShowOnboarding(false);
          }
        }
      } catch (err) {
        console.error('Failed to check user profile:', err);
        setShowOnboarding(true);
      } finally {
        setIsChecking(false);
      }
    }

    checkResume();
  }, [user, workflowThreadId, onRestoreSession]);

  const clearFetchedProfile = () => {
    setFetchedProfile(null);
  };

  return {
    showOnboarding,
    setShowOnboarding,
    isChecking,
    fetchedProfile,
    clearFetchedProfile,
  };
}



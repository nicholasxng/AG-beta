import { adminDb } from '../../api/lib/firestore-admin';
import { readProfileFromCheckpoint, extractProfileFromCheckpointData } from '../../api/lib/profileCheckpoint';
import { healProfileSnapshot, type ProfileRepairPatch } from '../../api/lib/profilePersistence';
import { ContextSource } from '../_agent-kit/types';
import { CandidateContextSnapshot } from './types';
import { createEmptySearchBrief } from '../../../shared/lib/mergeSearchBrief';
import { SearchBrief, ResumeData } from '../../../shared/types';
import logger from '../../lib/logger';
import { MemoryService } from '../../api/memoryService';
import { buildResumeDataFromText, normalizeSearchBriefForDiscovery } from './briefNormalization';

export class JobFinderContextSource implements ContextSource<CandidateContextSnapshot> {
  /**
   * Hydrates the CandidateContextSnapshot for a candidate from Firestore & Mem0.
   */
  async hydrate(candidateId: string): Promise<CandidateContextSnapshot> {
    const timestamp = new Date().toISOString();
    let searchBrief: SearchBrief = createEmptySearchBrief();
    let resume: ResumeData | null = null;
    let careerMemories: CandidateContextSnapshot['careerMemories'] = [];

    const statusFlags: CandidateContextSnapshot['statusFlags'] = {
      searchBrief: 'missing',
      memories: 'missing',
      resume: 'missing',
    };

    const degradedReasons: string[] = [];

    let data: any = {};
    let profileDocExists = false;
    let checkpointSnapshot: Awaited<ReturnType<typeof readProfileFromCheckpoint>> = null;
    const repairPatch: ProfileRepairPatch = {};

    try {
      const profileRef = adminDb.doc(`user_profiles/${candidateId}`);
      const snap = await profileRef.get();
      if (snap && snap.exists) {
        profileDocExists = true;
        data = snap.data() || {};
      }
    } catch (err: any) {
      logger.error('[JobFinderContextSource] Error hydrating candidate context', {
        candidateId,
        error: err?.message,
      });
      statusFlags.searchBrief = 'failed';
      statusFlags.memories = 'failed';
      statusFlags.resume = 'failed';
      degradedReasons.push('HYDRATION_FAILED');

      return {
        candidateId,
        snapshotTimestamp: timestamp,
        searchBrief,
        careerMemories,
        resume,
        statusFlags,
        isDegraded: true,
        degradedReasons,
      };
    }

    const hasBrief = Boolean(data.searchBrief && typeof data.searchBrief === 'object');
    const hasResume = Boolean(data.resume || data.parsedResume || data.resumeData || data.resumeText);
    const hasCompleteStatus = data.status === 'COMPLETE';

    // The completed onboarding profile can live only in the LangGraph
    // checkpoint until the next persistence write. Recover it read-side so a
    // scan never runs with a blank brief after onboarding. A stale VERIFYING
    // status also triggers the fallback so the read model can be healed even
    // when the brief and resume were already copied by an earlier run.
    if (!hasBrief || !hasResume || !hasCompleteStatus) {
      checkpointSnapshot = await readProfileFromCheckpoint(candidateId);
      if (checkpointSnapshot?.profile?.status === 'COMPLETE') {
        const checkpointProfile = checkpointSnapshot.profile;
        const checkpointBrief =
          checkpointProfile.searchBrief && typeof checkpointProfile.searchBrief === 'object'
            ? checkpointProfile.searchBrief
            : null;

        if (!hasBrief && checkpointBrief) {
          data = { ...data, searchBrief: checkpointBrief };
          repairPatch.searchBrief = checkpointBrief;
        }

        if (!data.nextRole && checkpointProfile.nextRole) {
          data.nextRole = checkpointProfile.nextRole;
          repairPatch.nextRole = checkpointProfile.nextRole;
        }
        if (!data.experience && checkpointProfile.experience) {
          data.experience = checkpointProfile.experience;
          repairPatch.experience = checkpointProfile.experience;
        }
        if (
          (!Array.isArray(data.skills) || data.skills.length === 0) &&
          Array.isArray(checkpointProfile.skills) &&
          checkpointProfile.skills.length > 0
        ) {
          data.skills = checkpointProfile.skills;
          repairPatch.skills = checkpointProfile.skills;
        }
        if (!hasResume && checkpointSnapshot.resumeText) data.resumeText = checkpointSnapshot.resumeText;

        // The checkpoint is the completed source of truth. Advance the read
        // model, but never write a COMPLETE checkpoint backwards.
        if (!hasCompleteStatus) repairPatch.status = 'COMPLETE';
      }
    }

    if (!profileDocExists && !checkpointSnapshot) {
      degradedReasons.push('MISSING_USER_PROFILE');
    }

    // 1. SearchBrief hydration
    if (data.searchBrief && typeof data.searchBrief === 'object') {
      searchBrief = { ...data.searchBrief } as SearchBrief;
      statusFlags.searchBrief = 'present';
    } else {
      statusFlags.searchBrief = 'missing';
      degradedReasons.push('MISSING_SEARCH_BRIEF');
    }

    // Normalize once before resume hydration so role titles from nextRole /
    // levelFloor can seed the resume fallback.
    searchBrief = normalizeSearchBriefForDiscovery(searchBrief, { ...data, resume });

    // 2. Resume hydration
    if (data.resume || data.parsedResume || data.resumeData) {
      resume = (data.resume || data.parsedResume || data.resumeData) as ResumeData;
      statusFlags.resume = 'present';
    } else if (typeof data.resumeText === 'string' && data.resumeText.trim().length > 0) {
      resume = buildResumeDataFromText(
        data.resumeText,
        searchBrief.targetJobs?.exampleRoleTitles?.[0]?.text,
      );
      statusFlags.resume = 'present';
    } else {
      statusFlags.resume = 'missing';
      degradedReasons.push('MISSING_RESUME');
    }

    // Re-normalize with the resume in scope so a resume-only profile still
    // gets a concrete role title for discovery.
    searchBrief = normalizeSearchBriefForDiscovery(searchBrief, { ...data, resume });

    // Repair only missing fields plus a stale status. The raw brief is stored;
    // the normalized title/location view below is for discovery only.
    if (!hasResume && resume) {
      repairPatch.resume = resume;
    }
    if (Object.keys(repairPatch).length > 0) {
      await healProfileSnapshot(candidateId, repairPatch);
    }

    // 3. Career Memories hydration
    if (Array.isArray(data.careerMemories) && data.careerMemories.length > 0) {
      careerMemories = data.careerMemories;
      statusFlags.memories = 'present';
    } else if (Array.isArray(data.memories) && data.memories.length > 0) {
      careerMemories = data.memories.map((m: any, idx: number) => ({
        id: m.id || `mem-${idx}`,
        memory: typeof m === 'string' ? m : m.memory || m.text || '',
        category: m.category,
        sentiment: m.sentiment || 'neutral',
        confidence: typeof m.confidence === 'number' ? m.confidence : 1.0,
      }));
      statusFlags.memories = 'present';
    } else if (process.env.MEM0_ATLAS_API_KEY) {
      // Fallback to real Mem0 SaaS API (Decision A8 / PR #128 Fix H1)
      try {
        const mem0Memories = await MemoryService.getCareerMemories(candidateId);
        if (mem0Memories.length > 0) {
          careerMemories = mem0Memories;
          statusFlags.memories = 'present';
        } else {
          statusFlags.memories = 'missing';
          degradedReasons.push('MISSING_MEMORIES');
        }
      } catch (memErr: any) {
        logger.warn('[JobFinderContextSource] Failed to query Mem0 memories, failing open', {
          candidateId,
          error: memErr?.message,
        });
        statusFlags.memories = 'missing';
        degradedReasons.push('MISSING_MEMORIES');
      }
    } else {
      statusFlags.memories = 'missing';
      degradedReasons.push('MISSING_MEMORIES');
    }

    const isDegraded =
      statusFlags.searchBrief !== 'present' ||
      statusFlags.memories !== 'present' ||
      statusFlags.resume !== 'present';

    return {
      candidateId,
      snapshotTimestamp: timestamp,
      searchBrief,
      careerMemories,
      resume,
      statusFlags,
      isDegraded,
      degradedReasons,
    };
  }
}

export const jobFinderContextSource = new JobFinderContextSource();

/**
 * Queries Firestore for all candidate user IDs possessing an active Search Brief.
 * Unions the read model with completed checkpoint profiles so a candidate whose
 * best-effort mirror failed is still discovered by scheduled sweeps.
 */
export async function findActiveCandidatesWithBriefs(): Promise<string[]> {
  const candidateIds = new Set<string>();

  try {
    const profileSnap = await adminDb.collection('user_profiles').get();
    if (profileSnap?.docs) {
      for (const doc of profileSnap.docs) {
        const data = doc.data() || {};
        if (data.searchBrief && typeof data.searchBrief === 'object') {
          candidateIds.add(doc.id);
        }
      }
    }
  } catch (err: any) {
    logger.error('[JobFinderContextSource] Error scanning user_profiles for briefs', {
      error: err?.message,
    });
  }

  try {
    const checkpointSnap = await adminDb.collection('checkpoints').get();
    if (checkpointSnap?.docs) {
      for (const doc of checkpointSnap.docs) {
        const snapshot = extractProfileFromCheckpointData(doc.data()?.checkpointData);
        if (
          snapshot?.profile?.status === 'COMPLETE' &&
          snapshot.profile.searchBrief &&
          typeof snapshot.profile.searchBrief === 'object'
        ) {
          candidateIds.add(doc.id);
        }
      }
    }
  } catch (err: any) {
    // A checkpoint read failure must not discard candidates already found in
    // the read model.
    logger.warn('[JobFinderContextSource] Error scanning checkpoints for briefs', {
      error: err?.message,
    });
  }

  return Array.from(candidateIds);
}

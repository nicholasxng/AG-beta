import { adminDb } from '../../api/lib/firestore-admin.js';
import { ContextSource } from '../_agent-kit/types.js';
import { CandidateContextSnapshot } from './types.js';
import { createEmptySearchBrief } from '../../../shared/lib/mergeSearchBrief.js';
import { SearchBrief, ResumeData } from '../../../shared/types.js';
import logger from '../../lib/logger.js';
import { MemoryService } from '../../api/memoryService.js';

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

    try {
      const profileRef = adminDb.doc(`user_profiles/${candidateId}`);
      const snap = await profileRef.get();

      if (snap && snap.exists) {
        const data = snap.data() || {};

        // 1. SearchBrief Hydration
        if (data.searchBrief && typeof data.searchBrief === 'object') {
          searchBrief = { ...data.searchBrief } as SearchBrief;
          statusFlags.searchBrief = 'present';
        } else {
          statusFlags.searchBrief = 'missing';
          degradedReasons.push('MISSING_SEARCH_BRIEF');
        }

        // 2. Resume Hydration
        if (data.resume || data.parsedResume || data.resumeData) {
          resume = (data.resume || data.parsedResume || data.resumeData) as ResumeData;
          statusFlags.resume = 'present';
        } else {
          statusFlags.resume = 'missing';
          degradedReasons.push('MISSING_RESUME');
        }

        // Fallback: If searchBrief target role titles are empty, extract from profile, levelFloor, narrative, or experience
        const existingRoles = searchBrief.targetJobs?.exampleRoleTitles || [];
        if (existingRoles.length === 0) {
          let fallbackRole: string | undefined =
            (typeof data.nextRole === 'string' && data.nextRole.trim() ? data.nextRole.trim() : undefined) ||
            (typeof data.profile?.nextRole === 'string' && data.profile.nextRole.trim() ? data.profile.nextRole.trim() : undefined) ||
            (resume as any)?.role ||
            (resume as any)?.experience?.[0]?.role ||
            (resume as any)?.title;

          if (!fallbackRole && searchBrief.targetJobs?.levelFloor?.value) {
            const floor = searchBrief.targetJobs.levelFloor.value;
            fallbackRole = floor.includes('TPM')
              ? floor.replace(/TPM/i, 'Technical Program Manager')
              : floor;
          }

          if (!fallbackRole && searchBrief.targetJobs?.narrative?.text) {
            const match = searchBrief.targetJobs.narrative.text.match(
              /(?:Senior|Principal|Staff|Lead)?\s*(?:Technical Program Manager|TPM|Program Manager|Engineering Manager)/i
            );
            if (match) {
              fallbackRole = match[0];
            }
          }

          if (!fallbackRole && typeof data.experience === 'string') {
            const match = data.experience.match(
              /(?:Senior|Principal|Staff|Lead)?\s*(?:Technical Program Manager|TPM|Program Manager|Engineering Manager)/i
            );
            if (match) {
              fallbackRole = match[0];
            }
          }

          if (fallbackRole && typeof fallbackRole === 'string') {
            if (!searchBrief.targetJobs) {
              searchBrief.targetJobs = { exampleRoleTitles: [], exclusions: [] };
            }
            searchBrief.targetJobs.exampleRoleTitles = [
              { text: fallbackRole.trim(), provenance: 'user' as const },
            ];
          }
        }

        // 3. Career Memories Hydration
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
      } else {
        degradedReasons.push('MISSING_USER_PROFILE');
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
 * Used for automated multi-candidate background discovery sweeps.
 */
export async function findActiveCandidatesWithBriefs(): Promise<string[]> {
  try {
    const snap = await adminDb.collection('user_profiles').get();
    if (!snap || snap.empty) {
      return [];
    }

    const candidateIds: string[] = [];
    for (const doc of snap.docs) {
      const data = doc.data() || {};
      if (data.searchBrief && typeof data.searchBrief === 'object') {
        candidateIds.push(doc.id);
      }
    }

    return candidateIds;
  } catch (err: any) {
    logger.error('[JobFinderContextSource] Error fetching active candidates with briefs', {
      error: err?.message,
    });
    return [];
  }
}

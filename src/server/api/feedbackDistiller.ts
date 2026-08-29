import { adminDb } from './lib/firestore-admin';
import { MemoryService } from './memoryService';
import logger from '../lib/logger';
import {
  TrackedJobApplication,
  ArchiveFeedback,
  SearchBrief,
  SearchBriefSignal,
} from '../../shared/types';
import { createEmptySearchBrief } from '../../shared/lib/mergeSearchBrief';

export interface DistillFeedbackResult {
  memoryUpdated: boolean;
  exclusionsAppended: string[];
}

function isAlreadyExcluded(exclusions: (SearchBriefSignal | string)[], term: string): boolean {
  const norm = term.trim().toLowerCase();
  return exclusions.some((item) => {
    const text = typeof item === 'string' ? item : item?.text;
    return Boolean(text && text.trim().toLowerCase() === norm);
  });
}


/**
 * Distills candidate job dismissal feedback into deterministic SearchBrief exclusions
 * and subjective career dealbreaker memories in Mem0 with zero unnecessary LLM cost.
 */
export async function distillFeedback(
  userId: string,
  job: TrackedJobApplication,
  feedback?: ArchiveFeedback,
): Promise<DistillFeedbackResult> {
  if (!userId || !job || !feedback) {
    return { memoryUpdated: false, exclusionsAppended: [] };
  }

  // 1. If permanent delete or memory updates disabled by user, skip distillation
  if (feedback.permanentDelete || !feedback.updateMemory) {
    logger.info(
      `[feedbackDistiller] Skipping memory distillation for job ${job.identityHash} (permanentDelete=${feedback.permanentDelete}, updateMemory=${feedback.updateMemory})`,
    );
    return { memoryUpdated: false, exclusionsAppended: [] };
  }

  const chips = feedback.reasonChips || [];
  const exclusionsAppended: string[] = [];
  const memories: string[] = [];

  // 2. Fetch user's current SearchBrief
  const userDocRef = adminDb.collection('user_profiles').doc(userId);
  const snap = await userDocRef.get();
  const userData = snap.exists ? snap.data() : {};
  const searchBrief: SearchBrief = userData?.searchBrief
    ? { ...userData.searchBrief }
    : createEmptySearchBrief();

  // Ensure arrays exist
  if (!searchBrief.targetCompanies) {
    searchBrief.targetCompanies = { similarTo: [], wouldLike: [], exclusions: [] };
  }
  if (!searchBrief.targetCompanies.exclusions) {
    searchBrief.targetCompanies.exclusions = [];
  }
  if (!searchBrief.location) {
    searchBrief.location = { mustHave: [], wouldLike: [], exclusions: [] };
  }
  if (!searchBrief.location.exclusions) {
    searchBrief.location.exclusions = [];
  }
  if (!searchBrief.skillsAndTools) {
    searchBrief.skillsAndTools = { wantsToWorkWith: [], exclusions: [] };
  }
  if (!searchBrief.skillsAndTools.exclusions) {
    searchBrief.skillsAndTools.exclusions = [];
  }
  if (!searchBrief.targetJobs) {
    searchBrief.targetJobs = { exampleRoleTitles: [], exclusions: [] };
  }
  if (!searchBrief.targetJobs.exclusions) {
    searchBrief.targetJobs.exclusions = [];
  }

  const nowIso = new Date().toISOString();

  // 3. Deterministic Mapping: Company Exclusion
  if (chips.includes('company') && job.company && job.company.trim()) {
    const company = job.company.trim();
    if (!isAlreadyExcluded(searchBrief.targetCompanies.exclusions, company)) {
      searchBrief.targetCompanies.exclusions.push({
        text: company,
        provenance: 'user',
        evidence: `Dismissed role at ${company}: Company / Industry exclusion`,
      });
      exclusionsAppended.push(company);
    }
  }

  // 4. Deterministic Mapping: Location Exclusion
  if (chips.includes('location') && job.location) {
    const loc = job.location as
      | { city?: string; state?: string; country?: string; isRemote?: boolean; arrangement?: string }
      | string;
    if (typeof loc === 'string' && loc.trim()) {
      const locStr = loc.trim();
      if (!isAlreadyExcluded(searchBrief.location.exclusions, locStr)) {
        searchBrief.location.exclusions.push({
          text: locStr,
          provenance: 'user',
          evidence: `Dismissed ${job.title} at ${job.company}: Location / In-Office Requirement`,
        });
        exclusionsAppended.push(locStr);
      }
    } else if (typeof loc === 'object' && loc !== null) {
      if (loc.city) {
        const city = loc.city.trim();
        if (!isAlreadyExcluded(searchBrief.location.exclusions, city)) {
          searchBrief.location.exclusions.push({
            text: city,
            provenance: 'user',
            evidence: `Dismissed ${job.title} at ${job.company}: Location / In-Office Requirement`,
          });
          exclusionsAppended.push(city);
        }
        if (loc.state) {
          const cityState = `${loc.city}, ${loc.state}`.trim();
          if (!isAlreadyExcluded(searchBrief.location.exclusions, cityState)) {
            searchBrief.location.exclusions.push({
              text: cityState,
              provenance: 'user',
              evidence: `Dismissed ${job.title} at ${job.company}: Location / In-Office Requirement`,
            });
            exclusionsAppended.push(cityState);
          }
        }
      }
      if (!loc.isRemote && (loc.arrangement === 'onsite' || loc.arrangement === 'hybrid')) {
        if (!isAlreadyExcluded(searchBrief.location.exclusions, 'Onsite')) {
          searchBrief.location.exclusions.push({
            text: 'Onsite',
            provenance: 'user',
            evidence: `Dismissed ${job.title} at ${job.company}: Requires onsite presence`,
          });
          exclusionsAppended.push('Onsite');
        }
      }
    }

  }

  // 5. Deterministic Mapping: Tech Stack Exclusion
  if (chips.includes('tech')) {
    const gaps =
      job.scoringDetails?.backgroundFit?.gaps ||
      (job as any).backgroundFit?.gaps ||
      [];
    if (gaps.length > 0) {
      for (const gap of gaps) {
        const trimmed = gap.trim();
        if (trimmed && !isAlreadyExcluded(searchBrief.skillsAndTools.exclusions, trimmed)) {
          searchBrief.skillsAndTools.exclusions.push({
            text: trimmed,
            provenance: 'user',
            evidence: `Dismissed ${job.title} at ${job.company}: Tech Stack Mismatch (${trimmed})`,
          });
          exclusionsAppended.push(trimmed);
        }
      }
    } else if ((job as any).keyRequirements && (job as any).keyRequirements.length > 0) {
      for (const req of (job as any).keyRequirements.slice(0, 3)) {
        const trimmed = req.trim();
        if (trimmed && !isAlreadyExcluded(searchBrief.skillsAndTools.exclusions, trimmed)) {
          searchBrief.skillsAndTools.exclusions.push({
            text: trimmed,
            provenance: 'user',
            evidence: `Dismissed ${job.title} at ${job.company}: Tech Stack Mismatch (${trimmed})`,
          });
          exclusionsAppended.push(trimmed);
        }
      }
    }
  }

  // 6. Subjective Nuance: Compensation Nuance
  if (chips.includes('comp')) {
    const salStr =
      job.publishedSalary?.raw ||
      (job as any).targetSalary ||
      (job as any).salaryBand;
    memories.push(
      `Candidate dismissed ${job.title} at ${job.company} due to compensation below expectations${
        salStr ? ` (${salStr})` : ''
      }.`,
    );
  }

  // 7. Subjective Nuance: Role Level
  if (chips.includes('level')) {
    memories.push(`Candidate dismissed ${job.title} at ${job.company}: role level / wrong scope.`);
  }

  // 8. Subjective Nuance: Culture
  if (chips.includes('culture')) {
    memories.push(
      `Candidate dismissed ${job.company}: not interested in company culture or domain.`,
    );
  }

  // 9. Freeform Note Nuance
  if (feedback.note && feedback.note.trim()) {
    memories.push(
      `Candidate dismissal feedback on ${job.title} at ${job.company}: "${feedback.note.trim()}"`,
    );
  }

  // 10. Persist SearchBrief Exclusions if any changed
  if (exclusionsAppended.length > 0) {
    await userDocRef.set(
      {
        searchBrief,
        updatedAt: nowIso,
      },
      { merge: true },
    );
    logger.info(
      `[feedbackDistiller] Appended ${exclusionsAppended.length} exclusions to SearchBrief for user ${userId}: ${exclusionsAppended.join(', ')}`,
    );
  }

  // 11. Dispatch Mem0 Semantic Memories if any nuance was captured (fail-open)
  let mem0Dispatched = false;
  if (memories.length > 0) {
    try {
      await MemoryService.add(
        userId,
        memories.map((content) => ({ role: 'user', content })),
        {
          metadata: {
            category: 'Dealbreaker',
            sentiment: 'negative',
            source: 'job_archive_feedback',
            identityHash: job.identityHash,
          },
        },
      );
      mem0Dispatched = true;
      logger.info(
        `[feedbackDistiller] Dispatched ${memories.length} dealbreaker memories to Mem0 for user ${userId}`,
      );
    } catch (memErr: any) {
      logger.warn(
        `[feedbackDistiller] Failed to dispatch memories to Mem0 for user ${userId} (failing open): ${memErr.message}`,
        { userId, identityHash: job.identityHash },
      );
    }
  }

  const memoryUpdated = exclusionsAppended.length > 0 || mem0Dispatched;
  return {
    memoryUpdated,
    exclusionsAppended,
  };
}


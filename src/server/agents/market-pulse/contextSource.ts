import { adminDb } from '../../api/lib/firestore-admin';
import type { CandidateMarketContext } from './types';
import type { PhemeQueryContext } from './piiAssertion';
import logger from '../../lib/logger';

/**
 * Normalizes an item that may be a plain string or an object with a text field
 */
function extractText(item: unknown): string | null {
  if (typeof item === 'string' && item.trim().length > 0) {
    return item.trim();
  }
  if (typeof item === 'object' && item !== null && 'text' in item) {
    const textVal = (item as { text: unknown }).text;
    if (typeof textVal === 'string' && textVal.trim().length > 0) {
      return textVal.trim();
    }
  }
  return null;
}

export class PhemeContextSource {
  /**
   * Hydrates the CandidateMarketContext snapshot from Firestore user_profiles/{candidateId}
   * Evaluates sparse profile conditions per FR-015.
   */
  async hydrate(candidateId: string): Promise<CandidateMarketContext & { candidateName?: string }> {
    try {
      const profileRef = adminDb.doc(`user_profiles/${candidateId}`);
      const snap = await profileRef.get();

      if (!snap || !snap.exists) {
        return {
          candidateId,
          targetCompanies: [],
          curatedTopics: [],
          primaryRole: '',
          seniorityLevel: 'Mid-Senior',
          currentEmployer: null,
          isSparse: true,
          sparseReason: 'Candidate profile not found.',
        };
      }

      const data = snap.data() || {};
      const searchBrief = data.searchBrief || {};
      const resume = data.resume || data.parsedResume || data.resumeData || {};

      // 1. Target Companies extraction
      const rawExclusionItems: unknown[] = Array.isArray(searchBrief.targetCompanies?.exclusions)
        ? searchBrief.targetCompanies.exclusions
        : [];
      const rawExclusions: string[] = rawExclusionItems
        .map((item: unknown) => extractText(item))
        .filter((t: string | null): t is string => Boolean(t));
      const exclusionSet = new Set<string>(rawExclusions.map((e: string) => e.toLowerCase()));

      const rawTargetItems: unknown[] = [
        ...(Array.isArray(searchBrief.targetCompanies?.similarTo) ? searchBrief.targetCompanies.similarTo : []),
        ...(Array.isArray(searchBrief.targetCompanies?.wouldLike) ? searchBrief.targetCompanies.wouldLike : []),
      ];
      const rawTargets: string[] = rawTargetItems
        .map((item: unknown) => extractText(item))
        .filter((t: string | null): t is string => Boolean(t));

      const targetCompanies: string[] = [];
      const seenTargets = new Set<string>();

      for (const comp of rawTargets) {
        const lower = comp.toLowerCase();
        if (!exclusionSet.has(lower) && !seenTargets.has(lower)) {
          seenTargets.add(lower);
          targetCompanies.push(comp);
        }
      }

      // 2. Curated Topics extraction
      const rawTopicItems: unknown[] = [
        ...(Array.isArray(searchBrief.targetSectors?.ideal) ? searchBrief.targetSectors.ideal : []),
        ...(Array.isArray(searchBrief.fitCalibration?.excellent) ? searchBrief.fitCalibration.excellent : []),
        ...(Array.isArray(searchBrief.fitCalibration?.good) ? searchBrief.fitCalibration.good : []),
        ...(Array.isArray(data.curatedTopics) ? data.curatedTopics : []),
      ];
      const rawTopics: string[] = rawTopicItems
        .map((item: unknown) => extractText(item))
        .filter((t: string | null): t is string => Boolean(t));

      const curatedTopics: string[] = [];
      const seenTopics = new Set<string>();

      for (const topic of rawTopics) {
        const lower = topic.toLowerCase();
        if (!seenTopics.has(lower)) {
          seenTopics.add(lower);
          curatedTopics.push(topic);
        }
      }

      // 3. Primary Role extraction
      const roleFromBrief = searchBrief.targetJobs?.exampleRoleTitles?.[0]
        ? extractText(searchBrief.targetJobs.exampleRoleTitles[0])
        : null;

      const primaryRole =
        roleFromBrief ||
        (typeof data.nextRole === 'string' && data.nextRole.trim()) ||
        (typeof data.profile?.nextRole === 'string' && data.profile.nextRole.trim()) ||
        (resume as any)?.role ||
        (resume as any)?.experience?.[0]?.role ||
        (resume as any)?.title ||
        '';

      // 4. Seniority Level
      const seniorityLevel =
        searchBrief.targetJobs?.levelFloor?.value ||
        (typeof data.seniorityLevel === 'string' && data.seniorityLevel.trim()) ||
        'Mid-Senior';

      // 5. Current Employer & Candidate Name for PII assertion
      let currentEmployer: string | null = null;
      if (typeof data.currentEmployer === 'string' && data.currentEmployer.trim()) {
        currentEmployer = data.currentEmployer.trim();
      } else if (Array.isArray(data.experience) && data.experience.length > 0) {
        const activeExp = data.experience.find(
          (item: any) =>
            item &&
            (item.active === true ||
              (typeof item.period === 'string' && /present|current/i.test(item.period)))
        );
        if (activeExp && typeof activeExp.company === 'string' && activeExp.company.trim()) {
          currentEmployer = activeExp.company.trim();
        } else if (typeof data.experience[0]?.company === 'string' && data.experience[0].company.trim()) {
          currentEmployer = data.experience[0].company.trim();
        }
      }

      if (!currentEmployer) {
        const resumeExp =
          resume.experience ||
          resume.workExperience ||
          (data.parsedResume as any)?.experience ||
          (data.parsedResume as any)?.workExperience;
        if (Array.isArray(resumeExp) && resumeExp.length > 0) {
          const activeExp = resumeExp.find(
            (item: any) =>
              item &&
              (item.active === true ||
                (typeof item.period === 'string' && /present|current/i.test(item.period)))
          );
          if (activeExp && typeof activeExp.company === 'string' && activeExp.company.trim()) {
            currentEmployer = activeExp.company.trim();
          } else if (typeof resumeExp[0]?.company === 'string' && resumeExp[0].company.trim()) {
            currentEmployer = resumeExp[0].company.trim();
          }
        }
      }

      if (!currentEmployer) {
        currentEmployer =
          (typeof searchBrief.currentEmployer === 'string' && searchBrief.currentEmployer.trim()) ||
          (typeof resume.company === 'string' && resume.company.trim()) ||
          null;
      }

      const candidateName =
        (typeof data.name === 'string' && data.name.trim()) ||
        (typeof data.displayName === 'string' && data.displayName.trim()) ||
        (typeof data.profile?.name === 'string' && data.profile.name.trim()) ||
        (typeof resume.name === 'string' && resume.name.trim()) ||
        (typeof resume.candidateName === 'string' && resume.candidateName.trim()) ||
        (typeof searchBrief.candidateName === 'string' && searchBrief.candidateName.trim()) ||
        undefined;

      // 6. Sparse Profile Evaluation (FR-015)
      let isSparse = false;
      let sparseReason: string | null = null;

      if (targetCompanies.length === 0) {
        isSparse = true;
        sparseReason = 'No target companies configured in search brief. Please add companies to track.';
      } else if (!primaryRole || primaryRole.trim().length === 0) {
        isSparse = true;
        sparseReason = 'No target role configured in search brief. Please define target role.';
      }

      return {
        candidateId,
        targetCompanies,
        curatedTopics,
        primaryRole,
        seniorityLevel,
        currentEmployer,
        candidateName,
        isSparse,
        sparseReason,
      };
    } catch (err) {
      logger.error('Error hydrating candidate market context', { candidateId, err });
      return {
        candidateId,
        targetCompanies: [],
        curatedTopics: [],
        primaryRole: '',
        seniorityLevel: 'Mid-Senior',
        currentEmployer: null,
        isSparse: true,
        sparseReason: 'Failed to hydrate profile due to an internal error.',
      };
    }
  }

  /**
   * Helper to format PII query context for assertPhemeQueryNoPII
   */
  toPiiContext(context: CandidateMarketContext & { candidateName?: string }): PhemeQueryContext {
    return {
      candidateId: context.candidateId,
      candidateName: context.candidateName,
      currentEmployer: context.currentEmployer,
      targetCompanies: context.targetCompanies,
      curatedTopics: context.curatedTopics,
      primaryRole: context.primaryRole,
      seniorityLevel: context.seniorityLevel,
      isSparse: context.isSparse,
      sparseReason: context.sparseReason,
    };
  }
}

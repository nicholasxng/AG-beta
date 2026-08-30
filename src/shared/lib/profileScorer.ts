import { Profile } from '../types';

const DEFAULT_BIO_PLACEHOLDER = 'Awaiting resume ingestion to build your strategic narrative.';

/**
 * Calculates a profile readiness score from 0 to 100 based on completeness
 * across bio narrative, work experience, skills, target jobs, location, and comp.
 */
export function calculateProfileReadiness(profile?: Partial<Profile> | null): number {
  if (!profile) return 0;

  let score = 0;

  // 1. Bio / Executive Narrative (up to 20 pts)
  const hasValidExtractedSummary =
    typeof profile.extractedSummary === 'string' &&
    profile.extractedSummary.trim().length > 0 &&
    profile.extractedSummary.trim() !== DEFAULT_BIO_PLACEHOLDER;

  const hasValidSearchBriefOverview =
    typeof profile.searchBrief?.overview?.text === 'string' &&
    profile.searchBrief.overview.text.trim().length > 0;

  if (hasValidExtractedSummary || hasValidSearchBriefOverview) {
    score += 20;
  }

  // 2. Work Experience (up to 25 pts)
  if (Array.isArray(profile.experience)) {
    if (profile.experience.length >= 2) {
      score += 25;
    } else if (profile.experience.length === 1) {
      score += 15;
    }
  } else if (typeof (profile.experience as unknown) === 'string' && (profile.experience as unknown as string).trim().length > 0) {
    score += 15;
  }

  // 3. Core Skills (up to 20 pts)
  if (Array.isArray(profile.skills)) {
    if (profile.skills.length >= 5) {
      score += 20;
    } else if (profile.skills.length >= 3) {
      score += 15;
    } else if (profile.skills.length >= 1) {
      score += 10;
    }
  }

  // 4. Target Roles & Alignment (up to 15 pts)
  const hasTargetRoles =
    (profile.searchBrief?.targetJobs?.exampleRoleTitles &&
      profile.searchBrief.targetJobs.exampleRoleTitles.length > 0) ||
    Boolean(profile.nextRole && profile.nextRole.trim().length > 0);

  if (hasTargetRoles) {
    score += 15;
  }

  // 5. Location Boundaries (up to 10 pts)
  const hasLocation =
    (profile.searchBrief?.location?.mustHave && profile.searchBrief.location.mustHave.length > 0) ||
    (profile.searchBrief?.location?.wouldLike && profile.searchBrief.location.wouldLike.length > 0) ||
    Boolean(profile.searchBrief?.location?.narrative?.text?.trim());

  if (hasLocation) {
    score += 10;
  }

  // 6. Compensation Calibration (up to 10 pts)
  const hasComp =
    Boolean(profile.searchBrief?.compensation?.minimum?.value?.trim()) ||
    (profile.searchBrief?.compensation?.expected && profile.searchBrief.compensation.expected.length > 0);

  if (hasComp) {
    score += 10;
  }

  return Math.min(100, Math.max(0, score));
}

/**
 * Returns a human-friendly strength label matching the score.
 */
export function getProfileStrengthLabel(score: number): 'Building' | 'Good' | 'Strong' | 'Exceptional' {
  if (score >= 85) return 'Exceptional';
  if (score >= 70) return 'Strong';
  if (score >= 40) return 'Good';
  return 'Building';
}

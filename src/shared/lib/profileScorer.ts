import { Profile } from '../types';

const DEFAULT_BIO_PLACEHOLDER = 'Awaiting resume ingestion to build your strategic narrative.';

export interface ScoreDimension {
  id: string;
  name: string;
  score: number;
  maxScore: number;
  tip?: string;
}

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

/**
 * Returns a detailed dimensional breakdown of the readiness score.
 */
export function getProfileScoreBreakdown(profile?: Partial<Profile> | null): ScoreDimension[] {
  if (!profile) {
    return [
      { id: 'bio', name: 'Bio & Executive Narrative', score: 0, maxScore: 20, tip: 'Add an executive summary or synthesize your resume narrative.' },
      { id: 'skills', name: 'Core Skills', score: 0, maxScore: 20, tip: 'Add at least 5 core technical and leadership skills.' },
      { id: 'roles', name: 'Target Roles & Alignment', score: 0, maxScore: 15, tip: 'Define desired role titles in the Search Brief.' },
      { id: 'experience', name: 'Work Experience Milestones', score: 0, maxScore: 25, tip: 'Add 2 or more verified career milestones in your profile.' },
      { id: 'location', name: 'Location Preferences', score: 0, maxScore: 10, tip: 'Set location must-haves or remote preferences in the Search Brief.' },
      { id: 'compensation', name: 'Compensation Calibration', score: 0, maxScore: 10, tip: 'Specify minimum base compensation in the Search Brief.' },
    ];
  }

  // 1. Bio / Narrative (20 pts)
  const hasValidExtractedSummary =
    typeof profile.extractedSummary === 'string' &&
    profile.extractedSummary.trim().length > 0 &&
    profile.extractedSummary.trim() !== DEFAULT_BIO_PLACEHOLDER;
  const hasValidSearchBriefOverview =
    typeof profile.searchBrief?.overview?.text === 'string' &&
    profile.searchBrief.overview.text.trim().length > 0;
  const bioScore = (hasValidExtractedSummary || hasValidSearchBriefOverview) ? 20 : 0;

  // 2. Experience (25 pts)
  let expScore = 0;
  if (Array.isArray(profile.experience)) {
    if (profile.experience.length >= 2) {
      expScore = 25;
    } else if (profile.experience.length === 1) {
      expScore = 15;
    }
  } else if (typeof (profile.experience as unknown) === 'string' && (profile.experience as unknown as string).trim().length > 0) {
    expScore = 15;
  }

  // 3. Skills (20 pts)
  let skillsScore = 0;
  if (Array.isArray(profile.skills)) {
    if (profile.skills.length >= 5) skillsScore = 20;
    else if (profile.skills.length >= 3) skillsScore = 15;
    else if (profile.skills.length >= 1) skillsScore = 10;
  }

  // 4. Target Roles (15 pts)
  const hasTargetRoles =
    (profile.searchBrief?.targetJobs?.exampleRoleTitles &&
      profile.searchBrief.targetJobs.exampleRoleTitles.length > 0) ||
    Boolean(profile.nextRole && profile.nextRole.trim().length > 0);
  const rolesScore = hasTargetRoles ? 15 : 0;

  // 5. Location (10 pts)
  const hasLocation =
    (profile.searchBrief?.location?.mustHave && profile.searchBrief.location.mustHave.length > 0) ||
    (profile.searchBrief?.location?.wouldLike && profile.searchBrief.location.wouldLike.length > 0) ||
    Boolean(profile.searchBrief?.location?.narrative?.text?.trim());
  const locScore = hasLocation ? 10 : 0;

  // 6. Comp (10 pts)
  const hasComp =
    Boolean(profile.searchBrief?.compensation?.minimum?.value?.trim()) ||
    (profile.searchBrief?.compensation?.expected && profile.searchBrief.compensation.expected.length > 0);
  const compScore = hasComp ? 10 : 0;

  return [
    {
      id: 'bio',
      name: 'Bio & Executive Narrative',
      score: bioScore,
      maxScore: 20,
      tip: bioScore === 20 ? undefined : 'Add an executive summary or synthesize your resume narrative.',
    },
    {
      id: 'skills',
      name: 'Core Skills',
      score: skillsScore,
      maxScore: 20,
      tip: skillsScore === 20 ? undefined : 'Add at least 5 core technical and leadership skills.',
    },
    {
      id: 'roles',
      name: 'Target Roles & Alignment',
      score: rolesScore,
      maxScore: 15,
      tip: rolesScore === 15 ? undefined : 'Define desired role titles in the Search Brief.',
    },
    {
      id: 'experience',
      name: 'Work Experience Milestones',
      score: expScore,
      maxScore: 25,
      tip: expScore === 25 ? undefined : 'Add 2 or more verified career milestones in your profile.',
    },
    {
      id: 'location',
      name: 'Location Preferences',
      score: locScore,
      maxScore: 10,
      tip: locScore === 10 ? undefined : 'Set location must-haves or remote preferences in the Search Brief.',
    },
    {
      id: 'compensation',
      name: 'Compensation Calibration',
      score: compScore,
      maxScore: 10,
      tip: compScore === 10 ? undefined : 'Specify minimum base compensation in the Search Brief.',
    },
  ];
}

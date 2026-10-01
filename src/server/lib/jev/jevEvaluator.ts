import { TypeSafeClient } from '@typesafe-ai/sdk';
import { CandidateContextSnapshot, ListingCandidate } from '../../agents/job-finder/types';
import { UNIVERSAL_JOB_UNDERWRITING_QUESTIONS } from './rubrics';
import { defaultTypeSafeClient } from './typesafeClient';

export interface JevEvaluationAnswers {
  hiring_manager_defensibility?: {
    type: 'choice';
    choice:
      | 'exceptional_direct_hire'
      | 'defensible_adjacent_hire'
      | 'moderate_stretch_hire'
      | 'indefensible_mismatch';
    confidence: number;
    probabilities: Record<string, number>;
  };
  transferable_competency_depth?: {
    type: 'score';
    score: number;
    confidence: number;
    legend: Record<string, string>;
    probabilities: Record<string, number>;
  };
  ats_keyword_vulnerability?: {
    type: 'noul';
    noul: number;
  };
  bridgeable_gap_type?: {
    type: 'choice';
    choice:
      | 'direct_fit_minimal_gap'
      | 'terminology_or_tooling_only'
      | 'domain_or_context_adaptation'
      | 'seniority_or_scope_stretch'
      | 'unbridgeable_deficit';
    confidence: number;
    probabilities: Record<string, number>;
  };
  cultural_alignment?: {
    type: 'score';
    score: number;
    confidence: number;
    legend: Record<string, string>;
    probabilities: Record<string, number>;
  };
}

export interface JevEvaluationResult {
  status: 'SCORED_JEV' | 'UNSCORED';
  answers?: JevEvaluationAnswers;
  error?: string;
  latencyMs?: number;
}

export interface JevEvaluator {
  evaluateListing(
    context: CandidateContextSnapshot,
    candidate: ListingCandidate
  ): Promise<JevEvaluationResult>;
  evaluateListingsBatched(
    context: CandidateContextSnapshot,
    candidates: ListingCandidate[],
    concurrency?: number
  ): Promise<JevEvaluationResult[]>;
}

export const MAX_DESCRIPTION_CHARS = 2500;
export const MAX_RESUME_CHARS = 2500;
export const MAX_MEMORIES_COUNT = 5;

export function truncateDescriptionPreservingSections(raw: string, maxChars: number = MAX_DESCRIPTION_CHARS): string {
  if (!raw || raw.length <= maxChars) {
    return raw || '';
  }
  const headLength = 1500;
  const tailLength = 1000;
  const head = raw.slice(0, headLength).trimEnd();
  const tail = raw.slice(raw.length - tailLength).trimStart();
  return `${head}\n\n... [middle content truncated] ...\n\n${tail}`;
}

export function truncateResumePreservingRecent(raw: string, maxChars: number = MAX_RESUME_CHARS): string {
  if (!raw || raw.length <= maxChars) {
    return raw || '';
  }
  const sliced = raw.slice(0, maxChars);
  const lastNewline = sliced.lastIndexOf('\n');
  const cleanCut = lastNewline > 1500 ? sliced.slice(0, lastNewline) : sliced;
  return `${cleanCut}\n... [older history truncated]`;
}

export function buildJevEvaluationState(
  context: CandidateContextSnapshot,
  candidate: ListingCandidate
): Record<string, any> {
  const rawResumeText = context.resume
    ? `Role: ${context.resume.role}\nCompany: ${context.resume.company}\nPeriod: ${context.resume.period}\nExperience:\n${(context.resume.bullets || []).map((b) => `- ${b}`).join('\n')}`
    : 'No verified resume on file';

  const resumeText = truncateResumePreservingRecent(rawResumeText, MAX_RESUME_CHARS);
  const descriptionText = truncateDescriptionPreservingSections(candidate.descriptionText || '', MAX_DESCRIPTION_CHARS);

  const careerMemories = [...(context.careerMemories || [])]
    .sort((a, b) => (b.confidence ?? 0.5) - (a.confidence ?? 0.5))
    .slice(0, MAX_MEMORIES_COUNT);

  return {
    candidate: {
      targetDiscipline:
        context.resume?.role ||
        context.searchBrief?.targetJobs?.exampleRoleTitles?.[0]?.text ||
        'Professional',
      location: context.searchBrief?.location,
      compensationExpectations: context.searchBrief?.compensation,
      resumeText,
      careerMemories,
    },
    job: {
      title: candidate.title,
      company: candidate.company,
      level: candidate.level || 'unspecified',
      location: candidate.location,
      publishedSalary: candidate.publishedSalary?.raw,
      descriptionText,
    },
  };
}

export class DefaultJevEvaluator implements JevEvaluator {
  constructor(private client: TypeSafeClient = defaultTypeSafeClient) {}

  async evaluateListing(
    context: CandidateContextSnapshot,
    candidate: ListingCandidate
  ): Promise<JevEvaluationResult> {
    const startTime = Date.now();
    // Input-Side Degradation Guard: Refuse to underwrite candidate fit against an empty resume state
    if (!context.resume || (context.resume.bullets || []).length === 0) {
      return {
        status: 'UNSCORED',
        error: 'MISSING_RESUME_EVIDENCE: Cannot evaluate candidate fit without verified or synthesized resume experience.',
        latencyMs: 0,
      };
    }

    try {
      const state = buildJevEvaluationState(context, candidate);
      const res = await this.client.systemOne({
        state,
        questions: UNIVERSAL_JOB_UNDERWRITING_QUESTIONS,
      });

      const answers: JevEvaluationAnswers = res.answers;
      if (!answers?.hiring_manager_defensibility?.choice) {
        return {
          status: 'UNSCORED',
          error: 'INVALID_JEV_RESPONSE: Missing hiring_manager_defensibility in answers',
          latencyMs: Date.now() - startTime,
        };
      }

      if (answers.ats_keyword_vulnerability?.noul !== undefined) {
        answers.ats_keyword_vulnerability.noul = Math.max(
          0,
          Math.min(1, answers.ats_keyword_vulnerability.noul)
        );
      }

      const latencyMs = Date.now() - startTime;
      return {
        status: 'SCORED_JEV',
        answers,
        latencyMs,
      };
    } catch (err: any) {
      const latencyMs = Date.now() - startTime;
      console.warn(`[JevEvaluator] Failed to evaluate listing "${candidate.title}" at "${candidate.company}": ${err?.message || err}`);
      return {
        status: 'UNSCORED',
        error: err?.message || String(err),
        latencyMs,
      };
    }
  }

  async evaluateListingsBatched(
    context: CandidateContextSnapshot,
    candidates: ListingCandidate[],
    concurrency: number = 4
  ): Promise<JevEvaluationResult[]> {
    if (candidates.length === 0) {
      return [];
    }

    const results: JevEvaluationResult[] = [];
    const poolSize = Math.max(1, concurrency);

    for (let i = 0; i < candidates.length; i += poolSize) {
      const chunk = candidates.slice(i, i + poolSize);
      const chunkResults = await Promise.all(
        chunk.map((c) => this.evaluateListing(context, c))
      );
      results.push(...chunkResults);
    }

    return results;
  }
}

export const defaultJevEvaluator: JevEvaluator = new DefaultJevEvaluator();

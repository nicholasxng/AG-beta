import { describe, it, expect, vi } from 'vitest';
import {
  DefaultJevEvaluator,
  buildJevEvaluationState,
  JevEvaluationAnswers,
} from './jevEvaluator';
import { CandidateContextSnapshot, ListingCandidate } from '../../agents/job-finder/types';
import { SearchBrief } from '../../../shared/types';

describe('JevEvaluator (ADR-009 / Component 2)', () => {
  const mockContext: CandidateContextSnapshot = {
    candidateId: 'cand-123',
    snapshotTimestamp: new Date().toISOString(),
    searchBrief: {
      location: { mustHave: ['San Francisco, CA'] },
      compensation: { minimum: 150000, target: 180000 },
      targetJobs: { exampleRoleTitles: [{ text: 'Software Engineer', provenance: 'user' }] },
    } as unknown as SearchBrief,
    careerMemories: [
      { id: 'mem-1', memory: 'Prefers high-trust, asynchronous culture' },
    ],
    resume: {
      role: 'Staff Engineer',
      company: 'TechCorp',
      period: '2020 - Present',
      bullets: ['Built distributed data pipeline', 'Mentored 5 engineers'],
    },
    statusFlags: { searchBrief: 'present', memories: 'present', resume: 'present' },
  };

  const mockCandidate: ListingCandidate = {
    title: 'Staff Distributed Systems Engineer',
    company: 'CloudScale',
    url: 'https://example.com/job/1',
    location: { isRemote: true },
    publishedAt: new Date().toISOString(),
    retrievedAt: new Date().toISOString(),
    descriptionText: 'Designing scalable distributed storage systems in Go.',
    source: { type: 'DIRECT_ATS', sourcePlatform: 'greenhouse' },
  };

  describe('buildJevEvaluationState', () => {
    it('structures candidate resume and job posting into Jev input state', () => {
      const state = buildJevEvaluationState(mockContext, mockCandidate);
      expect(state.candidate.targetDiscipline).toBe('Staff Engineer');
      expect(state.candidate.resumeText).toContain('Built distributed data pipeline');
      expect(state.candidate.careerMemories).toHaveLength(1);
      expect(state.job.title).toBe('Staff Distributed Systems Engineer');
      expect(state.job.company).toBe('CloudScale');
      expect(state.job.descriptionText).toContain('distributed storage systems');
    });

    it('handles candidate with null resume gracefully', () => {
      const emptyContext: CandidateContextSnapshot = {
        ...mockContext,
        resume: null,
      };
      const state = buildJevEvaluationState(emptyContext, mockCandidate);
      expect(state.candidate.targetDiscipline).toBe('Software Engineer');
      expect(state.candidate.resumeText).toBe('No verified resume on file');
    });
  });

  describe('evaluateListing', () => {
    it('returns SCORED_JEV with parsed answers on successful call', async () => {
      const mockAnswers: JevEvaluationAnswers = {
        hiring_manager_defensibility: {
          type: 'choice',
          choice: 'exceptional_direct_hire',
          confidence: 0.95,
          probabilities: { exceptional_direct_hire: 0.95 },
        },
        transferable_competency_depth: {
          type: 'score',
          score: 3.5,
          confidence: 0.9,
          legend: {},
          probabilities: {},
        },
        ats_keyword_vulnerability: {
          type: 'noul',
          noul: 0.15,
        },
      };

      const mockClient = {
        systemOne: vi.fn().mockResolvedValue({
          model: 'jev-1.13.0',
          answers: mockAnswers,
        }),
      } as any;

      const evaluator = new DefaultJevEvaluator(mockClient);
      const result = await evaluator.evaluateListing(mockContext, mockCandidate);

      expect(result.status).toBe('SCORED_JEV');
      expect(result.answers?.hiring_manager_defensibility?.choice).toBe('exceptional_direct_hire');
      expect(result.answers?.transferable_competency_depth?.score).toBe(3.5);
      expect(result.answers?.ats_keyword_vulnerability?.noul).toBe(0.15);
      expect(result.latencyMs).toBeTypeOf('number');
    });

    it('catches errors and isolates failure by returning UNSCORED', async () => {
      const mockClient = {
        systemOne: vi.fn().mockRejectedValue(new Error('Rate limit exceeded (HTTP 429)')),
      } as any;

      const evaluator = new DefaultJevEvaluator(mockClient);
      const result = await evaluator.evaluateListing(mockContext, mockCandidate);

      expect(result.status).toBe('UNSCORED');
      expect(result.error).toContain('Rate limit exceeded');
      expect(result.answers).toBeUndefined();
    });

    it('returns UNSCORED when candidate context has no resume evidence (input-side guard)', async () => {
      const mockClient = { systemOne: vi.fn() } as any;
      const evaluator = new DefaultJevEvaluator(mockClient);
      const result = await evaluator.evaluateListing({ ...mockContext, resume: null }, mockCandidate);

      expect(result.status).toBe('UNSCORED');
      expect(result.error).toContain('MISSING_RESUME_EVIDENCE');
      expect(mockClient.systemOne).not.toHaveBeenCalled();
    });

    it('returns UNSCORED when candidate context has empty bullets array', async () => {
      const mockClient = { systemOne: vi.fn() } as any;
      const evaluator = new DefaultJevEvaluator(mockClient);
      const result = await evaluator.evaluateListing(
        { ...mockContext, resume: { role: 'Dev', company: 'Acme', period: '2020', bullets: [] } },
        mockCandidate
      );

      expect(result.status).toBe('UNSCORED');
      expect(result.error).toContain('MISSING_RESUME_EVIDENCE');
      expect(mockClient.systemOne).not.toHaveBeenCalled();
    });

    it('returns UNSCORED when Jev answers omit hiring_manager_defensibility', async () => {
      const mockClient = {
        systemOne: vi.fn().mockResolvedValue({
          model: 'jev-1.13.0',
          answers: {},
        }),
      } as any;
      const evaluator = new DefaultJevEvaluator(mockClient);
      const result = await evaluator.evaluateListing(mockContext, mockCandidate);

      expect(result.status).toBe('UNSCORED');
      expect(result.error).toContain('INVALID_JEV_RESPONSE');
    });
  });

  describe('evaluateListingsBatched', () => {
    it('returns empty array when given empty candidate list', async () => {
      const evaluator = new DefaultJevEvaluator({} as any);
      const results = await evaluator.evaluateListingsBatched(mockContext, []);
      expect(results).toEqual([]);
    });

    it('evaluates listings in chunks of 4 and isolates individual failures', async () => {
      const candidates: ListingCandidate[] = Array.from({ length: 6 }, (_, i) => ({
        ...mockCandidate,
        title: `Job ${i + 1}`,
      }));

      // Candidate 2 (index 1) fails, others succeed
      const mockClient = {
        systemOne: vi.fn().mockImplementation(async ({ state }: { state: any }) => {
          if (state.job.title === 'Job 2') {
            throw new Error('Connection timeout on Job 2');
          }
          return {
            model: 'jev-1.13.0',
            answers: {
              hiring_manager_defensibility: {
                type: 'choice',
                choice: 'defensible_adjacent_hire',
                confidence: 0.9,
                probabilities: {},
              },
            },
          };
        }),
      } as any;

      const evaluator = new DefaultJevEvaluator(mockClient);
      const results = await evaluator.evaluateListingsBatched(mockContext, candidates, 4);

      expect(results).toHaveLength(6);
      expect(results[0].status).toBe('SCORED_JEV');
      expect(results[1].status).toBe('UNSCORED');
      expect(results[1].error).toContain('Connection timeout on Job 2');
      expect(results[2].status).toBe('SCORED_JEV');
      expect(results[3].status).toBe('SCORED_JEV');
      expect(results[4].status).toBe('SCORED_JEV');
      expect(results[5].status).toBe('SCORED_JEV');
      expect(mockClient.systemOne).toHaveBeenCalledTimes(6);
    });
  });
});

import { describe, it, expect } from 'vitest';
import { buildBatchedScoringPrompt } from './prompts';
import { CandidateContextSnapshot, ListingCandidate } from './types';
import { SearchBrief } from '../../../shared/types';

describe('Job Finder Prompts', () => {
  describe('buildBatchedScoringPrompt', () => {
    // Tests: buildBatchedScoringPrompt parses completely populated context without crashing
    it('handles fully populated context gracefully', () => {
      const context: CandidateContextSnapshot = {
        candidateId: '123',
        snapshotTimestamp: '2025-01-01',
        statusFlags: { searchBrief: 'present', memories: 'present', resume: 'present' } as any,
        careerMemories: [
          { id: '1', memory: 'Worked at Google', category: 'experience', sentiment: 'positive' }
        ],
        resume: {
          role: 'SWE',
          company: 'Google',
          period: '2020-2023',
          bullets: ['Did stuff']
        },
        searchBrief: {
          schemaVersion: 2,
          targetSectors: [],
          targetCompanies: [],
          companySize: [],
          dealbreakers: [],
          targetJobs: {
            exampleRoleTitles: [{ text: 'SWE' }, { text: 'Dev' }],
            levelFloor: { value: 'Senior' },
            exclusions: [{ text: 'Junior' }, { text: 'Intern' }]
          },
          skillsAndTools: {
            wantsToWorkWith: [{ text: 'React' }, { text: 'Node' }],
            exclusions: [{ text: 'Java' }, { text: 'C++' }]
          },
          location: {
            mustHave: [{ text: 'LOC_MUST_HAVE_REMOTE' }, { text: 'LOC_MUST_HAVE_NY' }],
            wouldLike: [{ text: 'LOC_WOULD_LIKE_LA' }, { text: 'LOC_WOULD_LIKE_SF' }],
            exclusions: [{ text: 'LOC_EXCLUSION_TEXAS' }, { text: 'LOC_EXCLUSION_FLORIDA' }]
          },
          compensation: {
            minimum: { value: '100k' },
            expected: [{ text: '120k' }, { text: '130k' }]
          },
          fitCalibration: {
            excellent: [{ text: 'CALIB_EXCELLENT_1' }, { text: 'CALIB_EXCELLENT_2' }],
            good: [{ text: 'CALIB_GOOD_1' }, { text: 'CALIB_GOOD_2' }],
            borderline: [{ text: 'CALIB_BORDERLINE_1' }, { text: 'CALIB_BORDERLINE_2' }],
            notAFit: [{ text: 'CALIB_NOTAFIT_1' }, { text: 'CALIB_NOTAFIT_2' }]
          }
        } as unknown as SearchBrief
      };

      const candidates: ListingCandidate[] = [
        {
          url: 'https://example.com',
          title: 'SWE',
          normalizedTitle: 'swe',
          company: 'Google',
          descriptionText: 'Description',
          publishedSalary: { raw: '100k', min: 100000, max: 200000, currency: 'USD' },
          location: { isRemote: true },
          publishedAt: '2025-01-01',
          retrievedAt: '2025-01-01',
          source: { type: 'DIRECT_ATS', sourcePlatform: 'greenhouse' }
        }
      ];

      const prompt = buildBatchedScoringPrompt(context, candidates);

      // Verify the generated JSON block is well-formed and can be parsed
      const match = prompt.match(/### CANDIDATE CONTEXT SNAPSHOT\n```json\n([\s\S]*?)\n```/);
      expect(match).toBeTruthy();
      const parsedContext = JSON.parse(match![1]);

      expect(parsedContext.searchBrief.fitCalibration).toEqual({
        excellent: ['CALIB_EXCELLENT_1', 'CALIB_EXCELLENT_2'],
        good: ['CALIB_GOOD_1', 'CALIB_GOOD_2'],
        borderline: ['CALIB_BORDERLINE_1', 'CALIB_BORDERLINE_2'],
        notAFit: ['CALIB_NOTAFIT_1', 'CALIB_NOTAFIT_2']
      });
      expect(parsedContext.searchBrief.location.mustHave).toEqual(['LOC_MUST_HAVE_REMOTE', 'LOC_MUST_HAVE_NY']);

      expect(prompt).toContain('100k');
      expect(prompt).toContain('130k');
      expect(prompt).toContain('LOC_MUST_HAVE_REMOTE');
      expect(prompt).toContain('LOC_WOULD_LIKE_SF');
      expect(prompt).toContain('Node');
      expect(prompt).toContain('Intern');
      expect(prompt).toContain('Junior');
      expect(prompt).toContain('CALIB_EXCELLENT_1');
      expect(prompt).toContain('CALIB_EXCELLENT_2');
      expect(prompt).toContain('CALIB_GOOD_1');
      expect(prompt).toContain('CALIB_GOOD_2');
      expect(prompt).toContain('CALIB_BORDERLINE_1');
      expect(prompt).toContain('CALIB_BORDERLINE_2');
      expect(prompt).toContain('CALIB_NOTAFIT_1');
      expect(prompt).toContain('CALIB_NOTAFIT_2');
      expect(prompt).toContain('100000');
    });

    // Tests: buildBatchedScoringPrompt parses empty context safely without throwing
    it('handles empty/undefined context objects correctly', () => {
      const context: CandidateContextSnapshot = {
        candidateId: '123',
        snapshotTimestamp: '2025-01-01',
        statusFlags: { searchBrief: 'missing', memories: 'missing', resume: 'missing' } as any,
        careerMemories: [],
        resume: null,
        searchBrief: {} as unknown as SearchBrief
      };

      const candidates: ListingCandidate[] = [
        {
          url: 'https://example.com',
          title: 'SWE',
          normalizedTitle: 'swe',
          company: 'Google',
          descriptionText: 'Description',
          location: { isRemote: true },
          publishedAt: '2025-01-01',
          retrievedAt: '2025-01-01',
          source: { type: 'DIRECT_ATS', sourcePlatform: 'greenhouse' }
        }
      ];

      const prompt = buildBatchedScoringPrompt(context, candidates);
      expect(prompt).toContain('"exampleRoleTitles": []');
      expect(prompt).toContain('"hasPublishedSalary": false');
      expect(prompt).toContain('"publishedSalary": null');
    });

    // Tests: buildBatchedScoringPrompt calculates hasPublishedSalary properly based on raw field
    it('sets hasPublishedSalary true if only raw salary is provided', () => {
      const context: CandidateContextSnapshot = {
        candidateId: '123',
        snapshotTimestamp: '2025-01-01',
        statusFlags: { searchBrief: 'missing', memories: 'missing', resume: 'missing' } as any,
        careerMemories: [],
        resume: null,
        searchBrief: {} as unknown as SearchBrief
      };
      const candidates: ListingCandidate[] = [
        {
          url: 'https://example.com',
          title: 'SWE',
          normalizedTitle: 'swe',
          company: 'Google',
          descriptionText: 'Description',
          location: { isRemote: true },
          publishedAt: '2025-01-01',
          retrievedAt: '2025-01-01',
          source: { type: 'DIRECT_ATS', sourcePlatform: 'greenhouse' },
          publishedSalary: { raw: '100k' }
        }
      ];

      const prompt = buildBatchedScoringPrompt(context, candidates);
      expect(prompt).toContain('"hasPublishedSalary": true');
    });

    // Tests: buildBatchedScoringPrompt calculates hasPublishedSalary as false if raw is just whitespace
    it('sets hasPublishedSalary false if raw salary is empty whitespace', () => {
      const context: CandidateContextSnapshot = {
        candidateId: '123',
        snapshotTimestamp: '2025-01-01',
        statusFlags: { searchBrief: 'missing', memories: 'missing', resume: 'missing' } as any,
        careerMemories: [],
        resume: null,
        searchBrief: {} as unknown as SearchBrief
      };
      const candidates: ListingCandidate[] = [
        {
          url: 'https://example.com',
          title: 'SWE',
          normalizedTitle: 'swe',
          company: 'Google',
          descriptionText: 'Description',
          location: { isRemote: true },
          publishedAt: '2025-01-01',
          retrievedAt: '2025-01-01',
          source: { type: 'DIRECT_ATS', sourcePlatform: 'greenhouse' },
          publishedSalary: { raw: '   ' }
        }
      ];

      const prompt = buildBatchedScoringPrompt(context, candidates);
      expect(prompt).toContain('"hasPublishedSalary": false');
      expect(prompt).toContain('"publishedSalary": null');
    });

    // Tests: buildBatchedScoringPrompt slices very long descriptions to 1000 chars
    it('slices long job descriptions to 1000 chars', () => {
      const context: CandidateContextSnapshot = {
        candidateId: '123',
        snapshotTimestamp: '2025-01-01',
        statusFlags: { searchBrief: 'missing', memories: 'missing', resume: 'missing' } as any,
        careerMemories: [],
        resume: null,
        searchBrief: {} as unknown as SearchBrief
      };
      const longDesc = 'a'.repeat(2000);
      const candidates: ListingCandidate[] = [
        {
          url: 'https://example.com',
          title: 'SWE',
          normalizedTitle: 'swe',
          company: 'Google',
          descriptionText: longDesc,
          location: { isRemote: true },
          publishedAt: '2025-01-01',
          retrievedAt: '2025-01-01',
          source: { type: 'DIRECT_ATS', sourcePlatform: 'greenhouse' },
        }
      ];

      const prompt = buildBatchedScoringPrompt(context, candidates);
      const expectedSnippet = 'a'.repeat(1000);
      expect(prompt).toContain(`"descriptionSnippet": "${expectedSnippet}"`);
      expect(prompt).not.toContain(`"descriptionSnippet": "${expectedSnippet}a"`);
    });

    // Tests: buildBatchedScoringPrompt contains narrative market intelligence instructions and no legacy numeric score dimensions
    it('contains narrative market intelligence and advisor take instructions', () => {
      const context: CandidateContextSnapshot = {
        candidateId: '123',
        snapshotTimestamp: '2025-01-01',
        statusFlags: { searchBrief: 'missing', memories: 'missing', resume: 'missing' } as any,
        careerMemories: [],
        resume: null,
        searchBrief: {} as unknown as SearchBrief,
      };
      const candidates: ListingCandidate[] = [
        {
          url: 'https://example.com',
          title: 'Staff Platform Engineer',
          normalizedTitle: 'staff platform engineer',
          company: 'Acme',
          location: { isRemote: true },
          publishedAt: '2025-01-01',
          retrievedAt: '2025-01-01',
          source: { type: 'DIRECT_ATS', sourcePlatform: 'greenhouse' },
          descriptionText: 'Staff platform engineering role focused on Kubernetes infrastructure.',
        },
      ];

      const prompt = buildBatchedScoringPrompt(context, candidates);

      // Regression guard: Numeric dimension scoring must NOT be asked of Gemini
      expect(prompt).not.toContain('"roleAlignment": {');
      expect(prompt).not.toContain('"technicalCompetencies": {');

      // Narrative instructions and exemplar structure must be present
      expect(prompt).toContain('companyMarketContext');
      expect(prompt).toContain('advisorTake');
      expect(prompt).toContain('AI Cloud / GPU Compute');
      expect(prompt).toContain('Scaling out compute cluster engineering post-round');
    });
  });
});

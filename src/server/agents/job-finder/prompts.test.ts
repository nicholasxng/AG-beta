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
            mustHave: [{ text: 'Remote' }, { text: 'NY' }],
            wouldLike: [{ text: 'LA' }, { text: 'SF' }],
            exclusions: [{ text: 'Texas' }, { text: 'Florida' }]
          },
          compensation: {
            minimum: { value: '100k' },
            expected: [{ text: '120k' }, { text: '130k' }]
          },
          fitCalibration: {
            excellent: [{ text: 'A' }, { text: 'B' }],
            good: [{ text: 'C' }, { text: 'D' }],
            borderline: [{ text: 'E' }, { text: 'F' }],
            notAFit: [{ text: 'G' }, { text: 'H' }]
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
      expect(prompt).toContain('100k');
      expect(prompt).toContain('130k');
      expect(prompt).toContain('Remote');
      expect(prompt).toContain('SF');
      expect(prompt).toContain('Node');
      expect(prompt).toContain('Intern');
      expect(prompt).toContain('Junior');
      expect(prompt).toContain('A');
      expect(prompt).toContain('B');
      expect(prompt).toContain('C');
      expect(prompt).toContain('D');
      expect(prompt).toContain('E');
      expect(prompt).toContain('F');
      expect(prompt).toContain('G');
      expect(prompt).toContain('H');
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
  });
});

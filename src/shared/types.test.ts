import { describe, it, expect } from 'vitest';
import {
  SearchBriefSignalZodSchema,
  SearchBriefScalarZodSchema,
  SearchBriefOverviewZodSchema,
  JobContextPayloadSchema,
  CompanyMarketContextSchema,
  DiscoveredJobListingSchema,
} from './types';

// Tests: Coverage for types.ts Zod schemas and transformations
describe('types.ts schemas', () => {
  describe('SearchBriefSignalZodSchema', () => {
    it('transforms string input into object with text and user provenance', () => {
      const result = SearchBriefSignalZodSchema.parse('A great signal');
      expect(result).toEqual({ text: 'A great signal', provenance: 'user' });
    });

    it('passes object input through', () => {
      const input = { text: 'Another signal', provenance: 'ai' as const, evidence: 'some text' };
      const result = SearchBriefSignalZodSchema.parse(input);
      expect(result).toEqual(input);
    });
  });

  describe('SearchBriefScalarZodSchema', () => {
    it('transforms string input into object with value and user provenance', () => {
      const result = SearchBriefScalarZodSchema.parse('A great scalar');
      expect(result).toEqual({ value: 'A great scalar', provenance: 'user' });
    });

    it('passes object input through', () => {
      const input = { value: 'Another scalar', provenance: 'ai' as const };
      const result = SearchBriefScalarZodSchema.parse(input);
      expect(result).toEqual(input);
    });
  });

  describe('SearchBriefOverviewZodSchema', () => {
    it('transforms string input into object with text and user provenance', () => {
      const result = SearchBriefOverviewZodSchema.parse('A great overview');
      expect(result).toEqual({ text: 'A great overview', provenance: 'user' });
    });

    it('passes object input through', () => {
      const input = { text: 'Another overview', provenance: 'ai' as const };
      const result = SearchBriefOverviewZodSchema.parse(input);
      expect(result).toEqual(input);
    });
  });

  describe('JobContextPayloadSchema', () => {
    const basePayload = {
      identityHash: 'hash123',
      title: 'Software Engineer',
      company: 'Tech Corp'
    };

    it('transforms location object into formatted string based on components', () => {
      const result = JobContextPayloadSchema.parse({
        ...basePayload,
        location: { city: 'San Francisco', state: 'CA', country: 'USA' },
      });
      expect(result.location).toBe('San Francisco, CA, USA');
    });

    it('appends (Remote) when isRemote is true', () => {
      const result = JobContextPayloadSchema.parse({
        ...basePayload,
        location: { city: 'Seattle', isRemote: true },
      });
      expect(result.location).toBe('Seattle (Remote)');
    });

    it('appends (arrangement) when arrangement is provided and isRemote is undefined', () => {
      const result = JobContextPayloadSchema.parse({
        ...basePayload,
        location: { city: 'Austin', arrangement: 'hybrid' },
      });
      expect(result.location).toBe('Austin (hybrid)');
    });

    it('returns just arrangement or remote if city/state/country are missing', () => {
      const result1 = JobContextPayloadSchema.parse({
        ...basePayload,
        location: { isRemote: true },
      });
      expect(result1.location).toBe('Remote');

      const result2 = JobContextPayloadSchema.parse({
        ...basePayload,
        location: { arrangement: 'hybrid' },
      });
      expect(result2.location).toBe('hybrid');
    });

    it('returns undefined if location object is empty', () => {
       const result = JobContextPayloadSchema.parse({
        ...basePayload,
        location: {},
      });
      expect(result.location).toBeUndefined();
    });
  });

  describe('CompanyMarketContextSchema & DiscoveredJobListingSchema', () => {
    it('validates CompanyMarketContextSchema with optional fields', () => {
      const parsed = CompanyMarketContextSchema.parse({
        category: 'AI Cloud / GPU Compute',
        fundingContext: 'Raised $305M Series B ($3.3B valuation)',
        hiringSignal: 'Scaling cluster design team post-round',
      });
      expect(parsed.category).toBe('AI Cloud / GPU Compute');
      expect(parsed.fundingContext).toBe('Raised $305M Series B ($3.3B valuation)');
      expect(parsed.hiringSignal).toBe('Scaling cluster design team post-round');
    });

    it('allows DiscoveredJobListing to accept optional companyMarketContext and advisorTake', () => {
      const minimalListing = {
        identityHash: 'hash-abc',
        candidateId: 'cand-123',
        title: 'Senior TPM',
        normalizedTitle: 'Senior Technical Program Manager',
        company: 'Anthropic',
        location: { isRemote: true, arrangement: 'remote' as const },
        level: 'senior' as const,
        applicationUrl: 'https://jobs.lever.co/anthropic/123',
        canonicalUrl: 'https://jobs.lever.co/anthropic/123',
        source: {
          type: 'NEURAL_SEARCH' as const,
          sourcePlatform: 'exa',
        },
        publishedAt: '2026-09-01T00:00:00Z',
        retrievedAt: '2026-09-02T00:00:00Z',
        verifiedAt: '2026-09-02T00:00:00Z',
        descriptionText: 'Design large-scale systems.',
        companyMarketContext: {
          category: 'Frontier AI Research',
          fundingContext: 'Series D $4B',
          hiringSignal: 'Expanding systems safety engineering',
        },
        advisorTake: [
          'Direct alignment with your compute cluster experience.',
          'Strong Series D funding provides stable runway.',
          'Focus on distributed systems in the technical round.',
        ],
        scoringDetails: {
          compositeScore: 92,
          rawSumScore: 92,
          rawSumWeight: 100,
          dimensions: {
            roleAlignment: { score: 19, weightUsed: 20, rationale: 'Great fit', evidenceFieldRefs: [] },
            technicalCompetencies: { score: 18, weightUsed: 20, rationale: 'Deep tech skills', evidenceFieldRefs: [] },
            locationArrangement: { score: 20, weightUsed: 20, rationale: 'Remote', evidenceFieldRefs: [] },
            compensationFit: { score: 17, weightUsed: 20, rationale: 'Competitive', evidenceFieldRefs: [] },
            culturalFit: { score: 18, weightUsed: 20, rationale: 'Strong alignment', evidenceFieldRefs: [] },
          },
          dealbreakerVectorApplied: [],
          isQualified: true,
          renormalizationLog: [],
        },
        presentationStatus: 'PENDING_PRESENTATION' as const,
      };

      const result = DiscoveredJobListingSchema.parse(minimalListing);
      expect(result.companyMarketContext?.category).toBe('Frontier AI Research');
      expect(result.advisorTake?.length).toBe(3);
      expect(result.source.type).toBe('NEURAL_SEARCH');
    });
  });
});


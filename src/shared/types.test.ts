import { describe, it, expect } from 'vitest';
import {
  SearchBriefSignalZodSchema,
  SearchBriefScalarZodSchema,
  SearchBriefOverviewZodSchema,
  JobContextPayloadSchema,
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
});

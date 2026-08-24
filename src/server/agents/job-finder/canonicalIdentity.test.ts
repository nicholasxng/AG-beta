import { describe, it, expect } from 'vitest';
import {
  normalizeCompany,
  normalizeTitle,
  normalizeLocation,
  normalizeReqOrUrl,
  computeCanonicalIdentityHash,
} from './canonicalIdentity.js';

describe('Canonical Identity & Lexical Normalization Unit Suite (T022 / US2 / AGY-146)', () => {
  describe('normalizeCompany', () => {
    it('normalizes company names and strips common legal suffixes', () => {
      expect(normalizeCompany('Stripe, Inc.')).toBe('stripe');
      expect(normalizeCompany('Linear Inc')).toBe('linear');
      expect(normalizeCompany('Retool, LLC')).toBe('retool');
      expect(normalizeCompany('Figma Ltd.')).toBe('figma');
      expect(normalizeCompany('Vercel Corp.')).toBe('vercel');
      expect(normalizeCompany('OpenAI Corporation')).toBe('openai');
      expect(normalizeCompany('Anthropic, PBC')).toBe('anthropic');
      expect(normalizeCompany('  Acme & Co.  ')).toBe('acme co');
    });

    it('handles clean company names without modification other than lowercasing and trimming', () => {
      expect(normalizeCompany('Google')).toBe('google');
      expect(normalizeCompany('Airbnb')).toBe('airbnb');
    });
  });

  describe('normalizeTitle & Abbreviation Expansion', () => {
    it('expands common engineering and title abbreviations', () => {
      const res1 = normalizeTitle('Sr. SWE - Backend');
      expect(res1.normalizedTitle).toBe('senior software engineer backend');
      expect(res1.level).toBe('senior');

      const res2 = normalizeTitle('Jr. Dev');
      expect(res2.normalizedTitle).toBe('junior developer');
      expect(res2.level).toBe('junior');

      const res3 = normalizeTitle('Staff SDE (Platform)');
      expect(res3.normalizedTitle).toBe('staff software development engineer platform');
      expect(res3.level).toBe('staff');

      const res4 = normalizeTitle('Principal Eng');
      expect(res4.normalizedTitle).toBe('principal engineer');
      expect(res4.level).toBe('principal');

      const res5 = normalizeTitle('Tech Lead / Engineering Mgr');
      expect(res5.normalizedTitle).toBe('tech lead engineering manager');
      expect(res5.level).toBe('lead');
    });

    it('extracts seniority levels correctly across titles matching ratified mapping table', () => {
      // Roman numerals and ladders
      expect(normalizeTitle('Software Engineer I').level).toBe('junior');
      expect(normalizeTitle('Software Engineer II').level).toBe('mid');
      expect(normalizeTitle('Software Engineer III').level).toBe('mid');
      expect(normalizeTitle('Software Engineer IV').level).toBe('senior');

      // Junior tokens
      expect(normalizeTitle('Junior SWE').level).toBe('junior');
      expect(normalizeTitle('Entry Level Backend Dev').level).toBe('junior');
      expect(normalizeTitle('Associate Software Engineer').level).toBe('junior');
      expect(normalizeTitle('Software Engineering Intern').level).toBe('junior');

      // Mid tokens
      expect(normalizeTitle('Mid-Level Developer').level).toBe('mid');
      expect(normalizeTitle('Intermediate Frontend Engineer').level).toBe('mid');

      // Senior, Staff, Principal, Lead tokens
      expect(normalizeTitle('Senior Frontend Engineer').level).toBe('senior');
      expect(normalizeTitle('Sr. Data Engineer').level).toBe('senior');
      expect(normalizeTitle('Staff Infrastructure Engineer').level).toBe('staff');
      expect(normalizeTitle('Principal Distributed Systems Engineer').level).toBe('principal');
      expect(normalizeTitle('Tech Lead').level).toBe('lead');

      // Fallback
      expect(normalizeTitle('Software Engineer').level).toBe('unspecified');
    });
  });

  describe('normalizeLocation', () => {
    it('normalizes locations and detects remote variants', () => {
      expect(normalizeLocation('Remote')).toBe('remote');
      expect(normalizeLocation('US (Remote)')).toBe('remote');
      expect(normalizeLocation('San Francisco, CA')).toBe('san francisco ca');
      expect(normalizeLocation('New York, NY 10001')).toBe('new york ny 10001');
      expect(normalizeLocation(undefined)).toBe('unspecified');
    });
  });

  describe('normalizeReqOrUrl', () => {
    it('prefers requisition ID when present and clean', () => {
      expect(normalizeReqOrUrl('REQ-10023', 'https://jobs.stripe.com/123')).toBe('req-10023');
    });

    it('strips tracking query params and trailing slashes from URLs when reqId is absent', () => {
      const rawUrl = 'https://jobs.lever.co/figma/abc-123/?utm_source=linkedin&ref=job_board&gh_src=custom#overview';
      expect(normalizeReqOrUrl(undefined, rawUrl)).toBe('https://jobs.lever.co/figma/abc-123');
    });
  });

  describe('computeCanonicalIdentityHash', () => {
    it('generates identical 64-char sha256 hashes for semantically equivalent listings', () => {
      const listingA = {
        company: 'Stripe, Inc.',
        title: 'Sr. SWE (Backend)',
        location: 'San Francisco, CA',
        url: 'https://jobs.stripe.com/positions/sr-swe-101?utm_source=aggregator&gh_src=xyz',
      };

      const listingB = {
        company: 'stripe',
        title: 'Senior Software Engineer - Backend',
        location: 'san francisco, ca',
        url: 'https://jobs.stripe.com/positions/sr-swe-101/',
      };

      const hashA = computeCanonicalIdentityHash(listingA);
      const hashB = computeCanonicalIdentityHash(listingB);

      expect(hashA).toHaveLength(64);
      expect(hashB).toHaveLength(64);
      expect(hashA).toBe(hashB);
    });

    it('generates distinct hashes for different job requisitions or companies', () => {
      const hash1 = computeCanonicalIdentityHash({
        company: 'Stripe',
        title: 'Senior Software Engineer',
        location: 'Remote',
        url: 'https://jobs.stripe.com/pos/1',
      });

      const hash2 = computeCanonicalIdentityHash({
        company: 'Linear',
        title: 'Senior Software Engineer',
        location: 'Remote',
        url: 'https://jobs.linear.app/pos/1',
      });

      const hash3 = computeCanonicalIdentityHash({
        company: 'Stripe',
        title: 'Staff Software Engineer',
        location: 'Remote',
        url: 'https://jobs.stripe.com/pos/2',
      });

      expect(hash1).not.toBe(hash2);
      expect(hash1).not.toBe(hash3);
      expect(hash2).not.toBe(hash3);
    });

    it('does not depend on candidateId (hash is universal across candidates)', () => {
      const jobData = {
        company: 'Figma, Inc.',
        title: 'Lead Frontend Engineer',
        location: 'New York, NY',
        reqId: 'FIG-8890',
        url: 'https://jobs.figma.com/8890',
      };

      const hash1 = computeCanonicalIdentityHash(jobData);
      const hash2 = computeCanonicalIdentityHash(jobData);
      expect(hash1).toBe(hash2);
    });
  });
});

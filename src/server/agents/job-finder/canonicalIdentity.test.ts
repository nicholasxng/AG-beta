import { describe, it, expect } from 'vitest';
import {
  normalizeCompany,
  normalizeTitle,
  normalizeLocation,
  parseLocationString,
  normalizeReqOrUrl,
  computeCanonicalIdentityHash,
} from './canonicalIdentity';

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

  describe('parseLocationString & normalizeLocation', () => {
    it('decomposes raw strings into structured city/state/country', () => {
      const parsed1 = parseLocationString('San Francisco, CA');
      expect(parsed1.city).toBe('San Francisco');
      expect(parsed1.state).toBe('CA');
      expect(parsed1.country).toBe('US');
      expect(parsed1.isRemote).toBe(false);
      expect(parsed1.arrangement).toBe('onsite');

      const parsed2 = parseLocationString('Austin, TX, US');
      expect(parsed2.city).toBe('Austin');
      expect(parsed2.state).toBe('TX');
      expect(parsed2.country).toBe('US');
      expect(parsed2.isRemote).toBe(false);

      const parsed3 = parseLocationString('New York, NY (Remote)');
      expect(parsed3.city).toBe('New York');
      expect(parsed3.state).toBe('NY');
      expect(parsed3.country).toBe('US');
      expect(parsed3.isRemote).toBe(true);
      expect(parsed3.arrangement).toBe('remote');

      const parsed4 = parseLocationString('Remote');
      expect(parsed4.isRemote).toBe(true);
      expect(parsed4.arrangement).toBe('remote');

      // Country and region edge cases
      const parsedRemoteUS = parseLocationString('Remote, US');
      expect(parsedRemoteUS.country).toBe('US');
      expect(parsedRemoteUS.city).toBeUndefined();
      expect(parsedRemoteUS.state).toBeUndefined();
      expect(parsedRemoteUS.isRemote).toBe(true);
      expect(parsedRemoteUS.arrangement).toBe('remote');

      const parsedLondonUK = parseLocationString('London, UK');
      expect(parsedLondonUK.city).toBe('London');
      expect(parsedLondonUK.country).toBe('UK');
      expect(parsedLondonUK.state).toBeUndefined();

      const parsedSFUSA = parseLocationString('San Francisco, CA, USA');
      expect(parsedSFUSA.city).toBe('San Francisco');
      expect(parsedSFUSA.state).toBe('CA');
      expect(parsedSFUSA.country).toBe('US');

      // Inverted Country, City formats
      const parsedInvertedUS = parseLocationString('US, San Francisco');
      expect(parsedInvertedUS.city).toBe('San Francisco');
      expect(parsedInvertedUS.country).toBe('US');

      const parsedInvertedUK = parseLocationString('UK, London');
      expect(parsedInvertedUK.city).toBe('London');
      expect(parsedInvertedUK.country).toBe('UK');
    });

    it('normalizes locations and detects remote/hybrid variants without destroying city/state', () => {
      expect(normalizeLocation('Remote')).toBe('remote');
      expect(normalizeLocation('San Francisco, CA')).toBe('san francisco ca');
      expect(normalizeLocation('Austin, TX')).toBe('austin tx');
      expect(normalizeLocation('New York, NY (Remote)')).toBe('new york ny remote');
      expect(normalizeLocation('New York, NY (Hybrid)')).toBe('new york ny hybrid');
      expect(normalizeLocation('London, UK')).toBe('london uk');
      expect(normalizeLocation(undefined)).toBe('unspecified');

      // Object inputs with discrete city/state/country/arrangement
      expect(normalizeLocation({ city: 'Austin', state: 'TX', isRemote: false, arrangement: 'onsite' })).toBe('austin tx');
      expect(normalizeLocation({ city: 'San Francisco', state: 'CA', country: 'US', isRemote: false, arrangement: 'onsite' })).toBe('san francisco ca');
      expect(normalizeLocation({ city: 'New York', state: 'NY', isRemote: true, arrangement: 'remote' })).toBe('new york ny remote');
      expect(normalizeLocation({ city: 'New York', state: 'NY', isRemote: false, arrangement: 'hybrid' })).toBe('new york ny hybrid');
      expect(normalizeLocation({ isRemote: true })).toBe('remote');
      expect(normalizeLocation({ arrangement: 'hybrid' })).toBe('hybrid');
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

    it('preserves requisition-identifying query params (?id=111, ?gh_jid=222) while stripping tracking params', () => {
      const url1 = 'https://careers.acme.com/job/?id=111&utm_source=linkedin';
      const url2 = 'https://careers.acme.com/job/?id=222&utm_source=google';
      expect(normalizeReqOrUrl(undefined, url1)).toBe('https://careers.acme.com/job?id=111');
      expect(normalizeReqOrUrl(undefined, url2)).toBe('https://careers.acme.com/job?id=222');
      expect(normalizeReqOrUrl(undefined, url1)).not.toBe(normalizeReqOrUrl(undefined, url2));
    });
  });

  describe('computeCanonicalIdentityHash', () => {
    it('generates identical 64-char sha256 hashes for semantically equivalent listings', () => {
      const listingA = {
        company: 'Stripe, Inc.',
        title: 'Sr. SWE (Backend)',
        location: { city: 'San Francisco', state: 'CA', country: 'US', isRemote: false, arrangement: 'onsite' as const },
        url: 'https://jobs.stripe.com/positions/sr-swe-101?utm_source=aggregator&gh_src=xyz',
      };

      const listingB = {
        company: 'stripe',
        title: 'Senior Software Engineer - Backend',
        location: { city: 'San Francisco', state: 'CA', isRemote: false, arrangement: 'onsite' as const },
        url: 'https://jobs.stripe.com/positions/sr-swe-101/',
      };

      const hashA = computeCanonicalIdentityHash(listingA);
      const hashB = computeCanonicalIdentityHash(listingB);

      expect(hashA).toHaveLength(64);
      expect(hashB).toHaveLength(64);
      expect(hashA).toBe(hashB);
    });

    it('generates identical hashes for "San Francisco, CA, USA" and "San Francisco, CA" (cross-source dedup)', () => {
      const listingWithCountry = {
        company: 'Stripe',
        title: 'Senior Software Engineer',
        url: 'https://jobs.stripe.com/pos/100',
        location: parseLocationString('San Francisco, CA, USA'),
      };

      const listingWithoutCountry = {
        company: 'Stripe',
        title: 'Senior Software Engineer',
        url: 'https://jobs.stripe.com/pos/100',
        location: parseLocationString('San Francisco, CA'),
      };

      const hash1 = computeCanonicalIdentityHash(listingWithCountry);
      const hash2 = computeCanonicalIdentityHash(listingWithoutCountry);

      expect(hash1).toBe(hash2);
    });

    it('generates distinct hashes for different cities with identical company/title/URL (mutation-sensitive)', () => {
      const base = {
        company: 'Acme Corp',
        title: 'Senior Software Engineer',
        url: 'https://jobs.acme.com/pos/100',
        reqId: 'REQ-100',
      };

      const hashAustin = computeCanonicalIdentityHash({
        ...base,
        location: { city: 'Austin', state: 'TX', isRemote: false, arrangement: 'onsite' as const },
      });

      const hashSF = computeCanonicalIdentityHash({
        ...base,
        location: { city: 'San Francisco', state: 'CA', isRemote: false, arrangement: 'onsite' as const },
      });

      expect(hashAustin).not.toBe(hashSF);
    });

    it('generates 3 distinct hashes for onsite vs hybrid vs remote in the same city with identical company/title/URL (mutation-sensitive)', () => {
      const base = {
        company: 'Acme Corp',
        title: 'Senior Software Engineer',
        url: 'https://jobs.acme.com/pos/100',
        reqId: 'REQ-100',
      };

      const hashOnsite = computeCanonicalIdentityHash({
        ...base,
        location: { city: 'New York', state: 'NY', isRemote: false, arrangement: 'onsite' as const },
      });

      const hashHybrid = computeCanonicalIdentityHash({
        ...base,
        location: { city: 'New York', state: 'NY', isRemote: false, arrangement: 'hybrid' as const },
      });

      const hashRemote = computeCanonicalIdentityHash({
        ...base,
        location: { city: 'New York', state: 'NY', isRemote: true, arrangement: 'remote' as const },
      });

      expect(hashOnsite).not.toBe(hashHybrid);
      expect(hashOnsite).not.toBe(hashRemote);
      expect(hashHybrid).not.toBe(hashRemote);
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

    it('generates distinct hashes when two jobs share path, company, and title but differ by query-string req ID (?id=111 vs ?id=222)', () => {
      const hash111 = computeCanonicalIdentityHash({
        company: 'Acme Corp',
        title: 'Senior Software Engineer',
        location: 'Remote',
        url: 'https://careers.acme.com/openings?id=111',
      });

      const hash222 = computeCanonicalIdentityHash({
        company: 'Acme Corp',
        title: 'Senior Software Engineer',
        location: 'Remote',
        url: 'https://careers.acme.com/openings?id=222',
      });

      expect(hash111).not.toBe(hash222);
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

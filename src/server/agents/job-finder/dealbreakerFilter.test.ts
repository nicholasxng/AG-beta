import { describe, it, expect } from 'vitest';
import { evaluateDealbreakers, parseMinimumCompensationFloor } from './dealbreakerFilter';
import { CandidateContextSnapshot, ListingCandidate } from './types';

describe('Deterministic Zero-LLM Dealbreaker Filter Unit Suite (T042 / US5 / AGY-152)', () => {
  const createMockSnapshot = (overrides?: Partial<CandidateContextSnapshot>): CandidateContextSnapshot => ({
    candidateId: 'test-candidate-001',
    snapshotTimestamp: '2026-08-24T12:00:00.000Z',
    searchBrief: {
      schemaVersion: 2,
      targetSectors: { ideal: [], openTo: [], exclusions: [{ text: 'Gambling', provenance: 'user' }] },
      targetCompanies: {
        similarTo: [],
        wouldLike: [],
        exclusions: [{ text: 'Oracle', provenance: 'user' }, { text: 'Amazon', provenance: 'user' }],
      },
      targetJobs: {
        exampleRoleTitles: [{ text: 'Senior Software Engineer', provenance: 'user' }],
        exclusions: [{ text: 'Sales Engineer', provenance: 'user' }, { text: 'DevOps Manager', provenance: 'user' }],
      },
      location: {
        mustHave: [{ text: 'Remote', provenance: 'user' }],
        wouldLike: [],
        exclusions: [{ text: 'Onsite', provenance: 'user' }],
      },
      compensation: {
        minimum: { value: '$180,000', provenance: 'user' },
        expected: [],
      },
      skillsAndTools: {
        wantsToWorkWith: [{ text: 'TypeScript', provenance: 'user' }],
        exclusions: [{ text: 'PHP', provenance: 'user' }, { text: 'Cobol', provenance: 'user' }],
      },
      fitCalibration: {
        excellent: [],
        good: [],
        borderline: [],
        notAFit: [{ text: 'Defense contractor', provenance: 'user' }],
      },
    },
    careerMemories: [
      {
        id: 'mem-1',
        memory: 'Will not work on cryptocurrency or web3 projects',
        category: 'Dealbreaker',
        sentiment: 'negative',
        confidence: 0.9,
      },
      {
        id: 'mem-2',
        memory: 'Prefers modern web stack',
        category: 'Preference',
        sentiment: 'positive',
        confidence: 0.8,
      },
    ],
    resume: null,
    statusFlags: {
      searchBrief: 'present',
      memories: 'present',
      resume: 'missing',
    },
    ...overrides,
  });

  const createMockCandidate = (overrides?: Partial<ListingCandidate>): ListingCandidate => ({
    title: 'Senior Software Engineer',
    company: 'Stripe',
    url: 'https://jobs.stripe.com/101',
    canonicalUrl: 'https://jobs.stripe.com/101',
    location: {
      city: 'San Francisco',
      state: 'CA',
      country: 'US',
      isRemote: true,
      arrangement: 'remote',
    },
    level: 'senior',
    publishedAt: '2026-08-20T10:00:00.000Z',
    retrievedAt: '2026-08-24T12:00:00.000Z',
    descriptionText: 'Building distributed payment infrastructure with TypeScript and Node.js.',
    publishedSalary: {
      raw: '$190,000 - $220,000',
      min: 190000,
      max: 220000,
      currency: 'USD',
      period: 'year',
    },
    source: {
      type: 'DIRECT_ATS',
      atsProvider: 'greenhouse',
      sourcePlatform: 'greenhouse',
    },
    ...overrides,
  });

  it('passes a fully compliant job listing with zero violations', () => {
    const snapshot = createMockSnapshot();
    const candidate = createMockCandidate();

    const result = evaluateDealbreakers(candidate, snapshot);
    expect(result.isViolated).toBe(false);
    expect(result.violations).toHaveLength(0);
    expect(result.dealbreakerVectorApplied.length).toBeGreaterThan(0);
  });

  it('rejects listings from excluded companies (targetCompanies.exclusions)', () => {
    const snapshot = createMockSnapshot();
    const candidate = createMockCandidate({ company: 'Oracle Corporation' });

    const result = evaluateDealbreakers(candidate, snapshot);
    expect(result.isViolated).toBe(true);
    expect(result.violations).toContain('Company "Oracle Corporation" violates exclusion rule: Oracle');
  });

  it('rejects listings with excluded role titles (targetJobs.exclusions)', () => {
    const snapshot = createMockSnapshot();
    const candidate = createMockCandidate({ title: 'Senior Sales Engineer' });

    const result = evaluateDealbreakers(candidate, snapshot);
    expect(result.isViolated).toBe(true);
    expect(result.violations).toContain('Title "Senior Sales Engineer" violates exclusion rule: Sales Engineer');
  });

  it('rejects onsite listings when candidate strictly requires remote (location dealbreaker)', () => {
    const snapshot = createMockSnapshot();
    const candidate = createMockCandidate({
      location: {
        city: 'Austin',
        state: 'TX',
        country: 'US',
        isRemote: false,
        arrangement: 'onsite',
      },
    });

    const result = evaluateDealbreakers(candidate, snapshot);
    expect(result.isViolated).toBe(true);
    expect(result.violations.some((v) => v.toLowerCase().includes('remote') || v.toLowerCase().includes('onsite'))).toBe(true);
  });

  it('rejects listings whose published salary ceiling is below candidate minimum compensation floor, while treating unlisted salary as neutral (FR-004 / FR-006 / T015)', () => {
    const snapshot = createMockSnapshot();
    // Candidate has minimum $180,000; listing max $160,000 violates the floor
    const candidateLowSalary = createMockCandidate({
      publishedSalary: {
        raw: '$140,000 - $160,000',
        min: 140000,
        max: 160000,
        currency: 'USD',
        period: 'year',
      },
    });

    const resultLow = evaluateDealbreakers(candidateLowSalary, snapshot);
    expect(resultLow.isViolated).toBe(true);
    expect(resultLow.violations[0]).toContain('below candidate minimum compensation floor');

    // Listing without published salary is neutral and must NOT be rejected
    const candidateNoSalary = createMockCandidate({
      publishedSalary: undefined,
    });
    const resultNoSalary = evaluateDealbreakers(candidateNoSalary, snapshot);
    expect(resultNoSalary.isViolated).toBe(false);
  });

  it('correctly parses hourly/monthly compensation floors and rejects non-salary numeric strings like "2 years experience" (T015 Cross-Model Review Fix)', () => {
    expect(parseMinimumCompensationFloor('2 years experience')).toBeNull();
    expect(parseMinimumCompensationFloor('5+ yrs experience, 10% bonus')).toBeNull();
    expect(parseMinimumCompensationFloor('$90/hr')).toBe(187_200);
    expect(parseMinimumCompensationFloor('$90 per hour')).toBe(187_200);
    expect(parseMinimumCompensationFloor('$15k/mo')).toBe(180_000);
    expect(parseMinimumCompensationFloor('$180,000')).toBe(180_000);
    expect(parseMinimumCompensationFloor('$180k')).toBe(180_000);

    // Candidate with "$90/hr" minimum ($187,200 annualized) vs hourly listing at $70/hr ($145,600 annualized) -> rejected
    const hourlySnapshot = createMockSnapshot();
    hourlySnapshot.searchBrief.compensation.minimum = { value: '$90/hr', provenance: 'user' };

    const lowHourlyListing = createMockCandidate({
      publishedSalary: {
        raw: '$60 - $70 / hr',
        min: 60,
        max: 70,
        currency: 'USD',
        period: 'hour',
      },
    });
    expect(evaluateDealbreakers(lowHourlyListing, hourlySnapshot).isViolated).toBe(true);

    // Hourly listing at $100/hr ($208,000 annualized) -> passes "$90/hr" floor
    const highHourlyListing = createMockCandidate({
      publishedSalary: {
        raw: '$95 - $100 / hr',
        min: 95,
        max: 100,
        currency: 'USD',
        period: 'hour',
      },
    });
    expect(evaluateDealbreakers(highHourlyListing, hourlySnapshot).isViolated).toBe(false);

    // Candidate with "2 years experience" in compensation.minimum must not reject a $150k job
    const badFloorSnapshot = createMockSnapshot();
    badFloorSnapshot.searchBrief.compensation.minimum = {
      value: '2 years experience',
      provenance: 'user',
    };
    const normalSalaryListing = createMockCandidate({
      publishedSalary: {
        raw: '$150,000',
        min: 150000,
        max: 150000,
        currency: 'USD',
        period: 'year',
      },
    });
    expect(evaluateDealbreakers(normalSalaryListing, badFloorSnapshot).isViolated).toBe(false);
  });

  it('rejects listings violating high-confidence negative Dealbreaker memories', () => {
    const snapshot = createMockSnapshot();
    const candidate = createMockCandidate({
      title: 'Senior Web3 Core Engineer',
      descriptionText: 'Join our decentralized cryptocurrency exchange building smart contracts.',
    });

    const result = evaluateDealbreakers(candidate, snapshot);
    expect(result.isViolated).toBe(true);
    expect(result.violations.some((v) => v.includes('cryptocurrency') || v.includes('web3'))).toBe(true);
  });

  it('rejects listings with excluded technical skills or fitCalibration notAFit keywords', () => {
    const snapshot = createMockSnapshot();
    const candidate = createMockCandidate({
      descriptionText: 'Leading defense contractor building missile defense systems with PHP and Cobol.',
    });

    const result = evaluateDealbreakers(candidate, snapshot);
    expect(result.isViolated).toBe(true);
    expect(result.violations.some((v) => v.toLowerCase().includes('php') || v.toLowerCase().includes('defense contractor'))).toBe(true);
  });

  describe('Drift Pin 1: Dealbreaker Zero-LLM Cost & Synchronous Execution Pin (T050 / AGY-156)', () => {
    it('executes synchronously in 0ms without invoking any LLM models or network calls', () => {
      const snapshot = createMockSnapshot();
      const candidate = createMockCandidate();

      const start = performance.now();
      const result = evaluateDealbreakers(candidate, snapshot);
      const end = performance.now();

      // Must execute synchronously in < 5ms
      expect(end - start).toBeLessThan(5);
      expect(result).toBeDefined();
      expect(typeof result.isViolated).toBe('boolean');
      expect(Array.isArray(result.violations)).toBe(true);
      expect(Array.isArray(result.dealbreakerVectorApplied)).toBe(true);
    });
  });

  describe('Regex Safety & Stopword Filtering (H3 / PR #128 Review Fix)', () => {
    it('safely matches technical exclusions containing symbols like C++, .NET, C# without throwing SyntaxError', () => {
      const snapshot = createMockSnapshot();
      snapshot.searchBrief.skillsAndTools.exclusions = [
        { text: 'C++', provenance: 'user' },
        { text: '.NET', provenance: 'user' },
        { text: '(onsite only)', provenance: 'user' },
      ];

      // Should not throw SyntaxError when evaluating
      const cppCandidate = createMockCandidate({
        title: 'Senior C++ Developer',
        descriptionText: 'Requires low-latency C++ programming skills.',
      });
      const cppResult = evaluateDealbreakers(cppCandidate, snapshot);
      expect(cppResult.isViolated).toBe(true);
      expect(cppResult.violations).toContain('Listing contains excluded skill/technology: C++');

      const dotNetCandidate = createMockCandidate({
        title: 'Enterprise Software Engineer',
        descriptionText: 'Building microservices on the .NET Core platform.',
      });
      const dotNetResult = evaluateDealbreakers(dotNetCandidate, snapshot);
      expect(dotNetResult.isViolated).toBe(true);
      expect(dotNetResult.violations).toContain('Listing contains excluded skill/technology: .NET');

      const cleanCandidate = createMockCandidate({
        title: 'Senior TypeScript Engineer',
        descriptionText: 'Building React and Node.js microservices.',
      });
      const cleanResult = evaluateDealbreakers(cleanCandidate, snapshot);
      expect(cleanResult.isViolated).toBe(false);
    });

    it('filters out generic stopwords from negative career memories to prevent false positives', () => {
      const snapshot = createMockSnapshot();
      snapshot.careerMemories = [
        {
          id: 'mem-stopwords',
          memory: 'Candidate refuses to work on cryptocurrency or web3 gambling',
          category: 'Dealbreaker',
          sentiment: 'negative',
          confidence: 0.95,
        },
      ];

      // A regular job listing that contains common English words like "work" or "teams"
      // must NOT be dropped by the dealbreaker filter
      const regularCandidate = createMockCandidate({
        title: 'Senior Backend Engineer',
        company: 'SaaS Corp',
        descriptionText: 'You will work with high-performing engineering teams to build cloud infrastructure.',
      });

      const regularResult = evaluateDealbreakers(regularCandidate, snapshot);
      expect(regularResult.isViolated).toBe(false);
      expect(regularResult.violations).toHaveLength(0);

      // But a crypto listing MUST be dropped
      const cryptoCandidate = createMockCandidate({
        title: 'Solidity Smart Contract Engineer',
        company: 'CryptoDAO',
        descriptionText: 'Developing high-throughput cryptocurrency and web3 protocols.',
      });

      const cryptoResult = evaluateDealbreakers(cryptoCandidate, snapshot);
      expect(cryptoResult.isViolated).toBe(true);
      expect(cryptoResult.violations.some((v) => v.includes('cryptocurrency') || v.includes('web3'))).toBe(true);
    });

    it('matches composed location exclusions (e.g. "Palo Alto, CA") and in-office requirements (B2)', () => {
      const snapshot = createMockSnapshot();
      snapshot.searchBrief.location.exclusions = [
        { text: 'Palo Alto, CA', provenance: 'user' },
        { text: 'In-Office Requirement', provenance: 'user' },
      ];

      const paloAltoCandidate = createMockCandidate({
        title: 'Systems Engineer',
        company: 'GoodCorp',
        location: {
          city: 'Palo Alto',
          state: 'CA',
          country: 'USA',
          isRemote: false,
          arrangement: 'onsite',
        },
      });

      const result = evaluateDealbreakers(paloAltoCandidate, snapshot);
      expect(result.isViolated).toBe(true);
      expect(result.violations.some((v) => v.includes('Palo Alto') || v.includes('onsite'))).toBe(true);
    });
  });
});


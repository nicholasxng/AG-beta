import { describe, it, expect, vi } from 'vitest';
import { buildBatchedScoringPrompt, BatchedEvaluationResponseZodSchema } from './prompts';
import { evaluateListingCandidatesBatched } from './scoringEngine';
import { CandidateContextSnapshot, ListingCandidate } from './types';
import { JevEvaluator, JevEvaluationResult } from '../../lib/jev/jevEvaluator';

describe('Scoring Engine with Jev System 1 Decision Engine (ADR-009 / Component 3)', () => {
  const mockContext: CandidateContextSnapshot = {
    candidateId: 'cand-score-test-101',
    snapshotTimestamp: '2026-08-23T20:00:00.000Z',
    searchBrief: {
      schemaVersion: 2,
      targetJobs: {
        exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }],
        levelFloor: { value: 'Staff', provenance: 'user' },
        exclusions: [],
      },
      skillsAndTools: {
        wantsToWorkWith: [{ text: 'TypeScript', provenance: 'user' }, { text: 'Node.js', provenance: 'user' }],
        exclusions: [],
      },
      location: {
        mustHave: [{ text: 'Remote', provenance: 'user' }],
        wouldLike: [],
        exclusions: [],
      },
      compensation: {
        minimum: { value: '$180,000', provenance: 'user' },
        expected: [],
      },
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    },
    careerMemories: [
      {
        id: 'mem-1',
        memory: 'Thrives in autonomous remote environments building developer platforms.',
        sentiment: 'positive',
        confidence: 0.9,
      },
    ],
    resume: {
      role: 'Staff Engineer',
      company: 'CloudCo',
      period: '2022-2026',
      bullets: ['Built global distributed platform in TypeScript and Node.js'],
    },
    statusFlags: {
      searchBrief: 'present',
      memories: 'present',
      resume: 'present',
    },
  };

  const mockCandidates: ListingCandidate[] = [
    {
      company: 'Stripe',
      title: 'Staff Platform Engineer',
      normalizedTitle: 'staff platform engineer',
      url: 'https://jobs.stripe.com/101',
      location: { isRemote: true, arrangement: 'remote' },
      level: 'staff',
      publishedSalary: { raw: '$200k', min: 200000, max: 240000, currency: 'USD', period: 'year' },
      publishedAt: '2026-08-20T00:00:00Z',
      retrievedAt: '2026-08-23T00:00:00Z',
      descriptionText: 'Building global developer platform primitives in TypeScript and Node.',
      source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
    },
    {
      company: 'Linear',
      title: 'Senior Backend Engineer',
      normalizedTitle: 'senior backend engineer',
      url: 'https://jobs.linear.app/202',
      location: { isRemote: true, arrangement: 'remote' },
      level: 'senior',
      publishedAt: '2026-08-21T00:00:00Z',
      retrievedAt: '2026-08-23T00:00:00Z',
      descriptionText: 'Product and sync infrastructure engineering.',
      source: { type: 'DIRECT_ATS', atsProvider: 'ashby', sourcePlatform: 'ashby' },
    },
  ];

  function createMockJevEvaluator(results: JevEvaluationResult[]): JevEvaluator {
    return {
      evaluateListing: vi.fn(),
      evaluateListingsBatched: vi.fn().mockResolvedValue(results),
    };
  }

  describe('Prompt Construction & Narrative Zod Schema Validation', () => {
    it('builds structured prompt containing serialized context and listings', () => {
      const prompt = buildBatchedScoringPrompt(mockContext, mockCandidates);
      expect(prompt).toContain('Staff Platform Engineer');
      expect(prompt).toContain('Stripe');
      expect(prompt).toContain('Linear');
      expect(prompt).toContain('companyMarketContext');
      expect(prompt).toContain('advisorTake');
    });

    it('validates correct narrative JSON structure using BatchedEvaluationResponseZodSchema', () => {
      const validPayload = {
        evaluations: [
          {
            listingIndex: 0,
            companyMarketContext: {
              category: 'Fintech Infrastructure',
              fundingContext: 'Public ($65B valuation)',
              hiringSignal: 'Expanding core billing engine',
            },
            advisorTake: [
              'Your distributed payments experience directly aligns with this role.',
              'Strategic leverage opportunity in global expansion.',
            ],
          },
        ],
      };

      const parsed = BatchedEvaluationResponseZodSchema.safeParse(validPayload);
      expect(parsed.success).toBe(true);
    });
  });

  describe('Jev System 1 Scoring Execution & Calibration', () => {
    it('evaluates direct match candidates using Jev rubrics and qualifies them', async () => {
      const mockJevResults: JevEvaluationResult[] = [
        {
          status: 'SCORED_JEV',
          answers: {
            hiring_manager_defensibility: {
              type: 'choice',
              choice: 'exceptional_direct_hire',
              confidence: 0.98,
              probabilities: { exceptional_direct_hire: 0.98 },
            },
            transferable_competency_depth: {
              type: 'score',
              score: 3.5,
              confidence: 0.95,
              legend: {},
              probabilities: {},
            },
            ats_keyword_vulnerability: {
              type: 'noul',
              noul: 0.15,
            },
            bridgeable_gap_type: {
              type: 'choice',
              choice: 'direct_fit_minimal_gap',
              confidence: 0.95,
              probabilities: {},
            },
            cultural_alignment: {
              type: 'score',
              score: 3.8,
              confidence: 0.9,
              legend: {},
              probabilities: {},
            },
          },
        },
      ];

      const mockJevEvaluator = createMockJevEvaluator(mockJevResults);
      const mockCallLLM = vi.fn().mockResolvedValue(JSON.stringify({ evaluations: [] }));

      const scoredListings = await evaluateListingCandidatesBatched(
        mockContext,
        [mockCandidates[0]],
        mockCallLLM,
        mockJevEvaluator
      );

      expect(scoredListings).toHaveLength(1);
      const listing = scoredListings[0];

      expect(listing.scoringDetails.scoringStatus).toBe('SCORED_JEV');
      expect(listing.scoringDetails.jev).toMatchObject({
        defensibility: 'exceptional_direct_hire',
        competencyDepth: 3.5,
        atsKeywordVulnerability: 0.15,
        gapType: 'direct_fit_minimal_gap',
      });
      expect(listing.scoringDetails.dimensions.roleAlignment.score).toBe(50);
      expect(listing.scoringDetails.dimensions.technicalCompetencies.score).toBe(44); // Math.round(3.5/4 * 50) = 44
      expect(listing.scoringDetails.dimensions.locationArrangement.score).toBe(0);
      expect(listing.scoringDetails.dimensions.compensationFit.score).toBe(0);
      expect(listing.scoringDetails.dimensions.culturalFit.score).toBe(0);
      expect(listing.scoringDetails.compositeScore).toBe(94); // (50 + 44) = 94
      expect(listing.scoringDetails.isQualified).toBe(true);
      expect(listing.presentationStatus).toBe('PENDING_PRESENTATION');
    });

    it('qualifies defensible adjacent candidates via native verdict even if compositeScore is below 70', async () => {
      const mockJevResults: JevEvaluationResult[] = [
        {
          status: 'SCORED_JEV',
          answers: {
            hiring_manager_defensibility: {
              type: 'choice',
              choice: 'defensible_adjacent_hire',
              confidence: 0.92,
              probabilities: { defensible_adjacent_hire: 0.92 },
            },
            transferable_competency_depth: {
              type: 'score',
              score: 2.2, // Level 2.2 -> Math.round(2.2/4 * 20) = 11
              confidence: 0.85,
              legend: {},
              probabilities: {},
            },
            ats_keyword_vulnerability: {
              type: 'noul',
              noul: 0.45,
            },
            bridgeable_gap_type: {
              type: 'choice',
              choice: 'domain_or_context_adaptation',
              confidence: 0.88,
              probabilities: {},
            },
            cultural_alignment: {
              type: 'score',
              score: 2.0, // Level 2.0 -> Math.round(2/4 * 20) = 10
              confidence: 0.8,
              legend: {},
              probabilities: {},
            },
          },
        },
      ];

      const mockJevEvaluator = createMockJevEvaluator(mockJevResults);
      const mockCallLLM = vi.fn().mockResolvedValue(JSON.stringify({ evaluations: [] }));

      // Linear has no salary -> 4 dimensions active (weight = 80)
      // roleAlignment: 8, tech: 11, loc: 20, cultural: 10 = sum: 49 / 80 * 100 = 61%
      const scoredListings = await evaluateListingCandidatesBatched(
        mockContext,
        [mockCandidates[1]],
        mockCallLLM,
        mockJevEvaluator
      );

      expect(scoredListings).toHaveLength(1);
      const listing = scoredListings[0];

      expect(listing.scoringDetails.compositeScore).toBe(63);
      expect(listing.scoringDetails.compositeScore).toBeLessThan(70);
      // ADR-009 Invariant: Qualified via native defensible_adjacent_hire verdict!
      expect(listing.scoringDetails.isQualified).toBe(true);
      expect(listing.presentationStatus).toBe('PENDING_PRESENTATION');
    });

    it('rejects candidates with moderate_stretch_hire even when compositeScore >= 70 (anti-OR-gate proof)', async () => {
      const mockJevResults: JevEvaluationResult[] = [
        {
          status: 'SCORED_JEV',
          answers: {
            hiring_manager_defensibility: {
              type: 'choice',
              choice: 'moderate_stretch_hire',
              confidence: 0.95,
              probabilities: { moderate_stretch_hire: 0.95 },
            },
            transferable_competency_depth: {
              type: 'score',
              score: 4.0, // Level 4.0 -> Math.round(4/4 * 50) = 50
              confidence: 0.9,
              legend: {},
              probabilities: {},
            },
            ats_keyword_vulnerability: {
              type: 'noul',
              noul: 0.20,
            },
            bridgeable_gap_type: {
              type: 'choice',
              choice: 'seniority_or_scope_stretch',
              confidence: 0.9,
              probabilities: {},
            },
            cultural_alignment: {
              type: 'score',
              score: 4.0,
              confidence: 0.9,
              legend: {},
              probabilities: {},
            },
          },
        },
      ];

      const mockJevEvaluator = createMockJevEvaluator(mockJevResults);
      const mockCallLLM = vi.fn().mockResolvedValue(JSON.stringify({ evaluations: [] }));

      // Stripe has:
      // roleAlignment: 20 (moderate_stretch_hire)
      // tech: 50 (4.0/4.0)
      // Total compositeScore = 20 + 50 = 70!
      const scoredListings = await evaluateListingCandidatesBatched(
        mockContext,
        [mockCandidates[0]],
        mockCallLLM,
        mockJevEvaluator
      );

      expect(scoredListings).toHaveLength(1);
      const listing = scoredListings[0];

      expect(listing.scoringDetails.compositeScore).toBe(70);
      expect(listing.scoringDetails.compositeScore).toBeGreaterThanOrEqual(70);
      // Invariant: Native-first qualification rejects moderate_stretch_hire regardless of compositeScore!
      expect(listing.scoringDetails.isQualified).toBe(false);
      expect(listing.presentationStatus).toBe('DISMISSED');
    });

    it('rejects indefensible mismatches and sets presentationStatus to DISMISSED', async () => {
      const mockJevResults: JevEvaluationResult[] = [
        {
          status: 'SCORED_JEV',
          answers: {
            hiring_manager_defensibility: {
              type: 'choice',
              choice: 'indefensible_mismatch',
              confidence: 0.99,
              probabilities: { indefensible_mismatch: 0.99 },
            },
            transferable_competency_depth: {
              type: 'score',
              score: 0.0,
              confidence: 0.99,
              legend: {},
              probabilities: {},
            },
            ats_keyword_vulnerability: {
              type: 'noul',
              noul: 0.98,
            },
            bridgeable_gap_type: {
              type: 'choice',
              choice: 'unbridgeable_deficit',
              confidence: 0.99,
              probabilities: {},
            },
            cultural_alignment: {
              type: 'score',
              score: 1.0,
              confidence: 0.9,
              legend: {},
              probabilities: {},
            },
          },
        },
      ];

      const mockJevEvaluator = createMockJevEvaluator(mockJevResults);
      const mockCallLLM = vi.fn().mockResolvedValue(JSON.stringify({ evaluations: [] }));

      const scoredListings = await evaluateListingCandidatesBatched(
        mockContext,
        [mockCandidates[0]],
        mockCallLLM,
        mockJevEvaluator
      );

      expect(scoredListings).toHaveLength(1);
      const listing = scoredListings[0];

      expect(listing.scoringDetails.compositeScore).toBeLessThan(70);
      expect(listing.scoringDetails.isQualified).toBe(false);
      expect(listing.presentationStatus).toBe('DISMISSED');
    });

    it('isolates Jev failure as UNSCORED without failing the batch', async () => {
      const mockJevResults: JevEvaluationResult[] = [
        {
          status: 'UNSCORED',
          error: 'Rate limit (HTTP 429)',
        },
      ];

      const mockJevEvaluator = createMockJevEvaluator(mockJevResults);
      const mockCallLLM = vi.fn().mockResolvedValue(JSON.stringify({ evaluations: [] }));

      const scoredListings = await evaluateListingCandidatesBatched(
        mockContext,
        [mockCandidates[0]],
        mockCallLLM,
        mockJevEvaluator
      );

      expect(scoredListings).toHaveLength(1);
      const listing = scoredListings[0];

      expect(listing.scoringDetails.scoringStatus).toBe('UNSCORED');
      expect(listing.scoringDetails.compositeScore).toBe(0);
      expect(listing.scoringDetails.isQualified).toBe(false);
      expect(listing.presentationStatus).toBe('DISMISSED');
    });
  });

  describe('Substantive Recruiter-First-Screen Isolation & Logistical Invariance', () => {
    it('omitted salary has zero impact on substantive match score (invariance proof)', async () => {
      const mockJevResults: JevEvaluationResult[] = [
        {
          status: 'SCORED_JEV',
          answers: {
            hiring_manager_defensibility: { type: 'choice', choice: 'exceptional_direct_hire', confidence: 1, probabilities: {} },
            transferable_competency_depth: { type: 'score', score: 3.5, confidence: 1, legend: {}, probabilities: {} },
          },
        },
      ];

      const mockJevEvaluator = createMockJevEvaluator(mockJevResults);
      const mockCallLLM = vi.fn().mockResolvedValue(JSON.stringify({ evaluations: [] }));

      // Linear candidate has no published salary; Stripe candidate has $200k salary
      const [scoredWithSalary] = await evaluateListingCandidatesBatched(
        mockContext,
        [mockCandidates[0]],
        mockCallLLM,
        mockJevEvaluator
      );

      const [scoredWithoutSalary] = await evaluateListingCandidatesBatched(
        mockContext,
        [mockCandidates[1]],
        mockCallLLM,
        mockJevEvaluator
      );

      expect(scoredWithSalary.scoringDetails.compositeScore).toBe(94);
      expect(scoredWithoutSalary.scoringDetails.compositeScore).toBe(94);
      expect(scoredWithoutSalary.scoringDetails.rawSumWeight).toBe(100);
      expect(scoredWithoutSalary.scoringDetails.dimensions.compensationFit.weightUsed).toBe(0);
      expect(scoredWithoutSalary.scoringDetails.dimensions.compensationFit.score).toBe(0);
    });

    it('varying location arrangement (Remote vs. Onsite) has zero impact on substantive match score (invariance proof)', async () => {
      const mockJevResults: JevEvaluationResult[] = [
        {
          status: 'SCORED_JEV',
          answers: {
            hiring_manager_defensibility: { type: 'choice', choice: 'exceptional_direct_hire', confidence: 1, probabilities: {} },
            transferable_competency_depth: { type: 'score', score: 3.5, confidence: 1, legend: {}, probabilities: {} },
          },
        },
      ];

      const mockJevEvaluator = createMockJevEvaluator(mockJevResults);
      const mockCallLLM = vi.fn().mockResolvedValue(JSON.stringify({ evaluations: [] }));

      const remoteCandidate = { ...mockCandidates[0], location: { isRemote: true, arrangement: 'remote' as const } };
      const onsiteCandidate = { ...mockCandidates[0], location: { isRemote: false, arrangement: 'onsite' as const, city: 'Denver', state: 'CO' } };

      const [scoredRemote] = await evaluateListingCandidatesBatched(
        mockContext,
        [remoteCandidate],
        mockCallLLM,
        mockJevEvaluator
      );

      const [scoredOnsite] = await evaluateListingCandidatesBatched(
        mockContext,
        [onsiteCandidate],
        mockCallLLM,
        mockJevEvaluator
      );

      // Core Recruiter-First-Screen Invariant: Location is logistical only; awards 0 score points
      expect(scoredRemote.scoringDetails.compositeScore).toBe(94);
      expect(scoredOnsite.scoringDetails.compositeScore).toBe(94);
      expect(scoredRemote.scoringDetails.dimensions.locationArrangement.weightUsed).toBe(0);
      expect(scoredOnsite.scoringDetails.dimensions.locationArrangement.weightUsed).toBe(0);
    });

    it('omitted career memories has zero impact on substantive match score (invariance proof)', async () => {
      const contextNoMemories: CandidateContextSnapshot = {
        ...mockContext,
        careerMemories: [],
        statusFlags: { searchBrief: 'present', memories: 'missing', resume: 'present' },
      };

      const mockJevResults: JevEvaluationResult[] = [
        {
          status: 'SCORED_JEV',
          answers: {
            hiring_manager_defensibility: { type: 'choice', choice: 'exceptional_direct_hire', confidence: 1, probabilities: {} },
            transferable_competency_depth: { type: 'score', score: 3.5, confidence: 1, legend: {}, probabilities: {} },
          },
        },
      ];

      const mockJevEvaluator = createMockJevEvaluator(mockJevResults);
      const mockCallLLM = vi.fn().mockResolvedValue(JSON.stringify({ evaluations: [] }));

      const [scoredWithMemories] = await evaluateListingCandidatesBatched(
        mockContext,
        [mockCandidates[0]],
        mockCallLLM,
        mockJevEvaluator
      );

      const [scoredNoMemories] = await evaluateListingCandidatesBatched(
        contextNoMemories,
        [mockCandidates[0]],
        mockCallLLM,
        mockJevEvaluator
      );

      expect(scoredWithMemories.scoringDetails.compositeScore).toBe(94);
      expect(scoredNoMemories.scoringDetails.compositeScore).toBe(94);
      expect(scoredNoMemories.scoringDetails.rawSumWeight).toBe(100);
      expect(scoredNoMemories.scoringDetails.dimensions.culturalFit.weightUsed).toBe(0);
    });
  });

  describe('Gemini Narrative Concurrency & Merging', () => {
    it('merges companyMarketContext and advisorTake from Gemini without affecting Jev scores', async () => {
      const mockJevResults: JevEvaluationResult[] = [
        {
          status: 'SCORED_JEV',
          answers: {
            hiring_manager_defensibility: { type: 'choice', choice: 'exceptional_direct_hire', confidence: 1, probabilities: {} },
            transferable_competency_depth: { type: 'score', score: 3.5, confidence: 1, legend: {}, probabilities: {} },
          },
        },
      ];

      const mockJevEvaluator = createMockJevEvaluator(mockJevResults);
      const mockLLMResponse = JSON.stringify({
        evaluations: [
          {
            listingIndex: 0,
            companyMarketContext: {
              category: 'Global Payments Platform',
              fundingContext: 'Public',
              hiringSignal: 'Engineering org expansion',
            },
            advisorTake: [
              'Matches your enterprise scale experience at Apple.',
              'High impact potential on distributed ledger reliability.',
            ],
          },
        ],
      });

      const mockCallLLM = vi.fn().mockResolvedValue(mockLLMResponse);

      const scoredListings = await evaluateListingCandidatesBatched(
        mockContext,
        [mockCandidates[0]],
        mockCallLLM,
        mockJevEvaluator
      );

      expect(scoredListings[0].companyMarketContext?.category).toBe('Global Payments Platform');
      expect(scoredListings[0].advisorTake).toHaveLength(2);
      expect(scoredListings[0].advisorTake?.[0]).toContain('enterprise scale');
      expect(scoredListings[0].scoringDetails.compositeScore).toBeGreaterThanOrEqual(70);
    });

    it('invokes Gemini narrative ONLY for qualifying candidates and skips when none qualify', async () => {
      const mockJevResults: JevEvaluationResult[] = [
        {
          status: 'SCORED_JEV',
          answers: {
            hiring_manager_defensibility: { type: 'choice', choice: 'indefensible_mismatch', confidence: 1, probabilities: {} },
            transferable_competency_depth: { type: 'score', score: 1.0, confidence: 1, legend: {}, probabilities: {} },
          },
        },
      ];

      const mockJevEvaluator = createMockJevEvaluator(mockJevResults);
      const mockCallLLM = vi.fn();

      const scoredListings = await evaluateListingCandidatesBatched(
        mockContext,
        [mockCandidates[0]],
        mockCallLLM,
        mockJevEvaluator
      );

      expect(scoredListings).toHaveLength(1);
      expect(scoredListings[0].scoringDetails.isQualified).toBe(false);
      // Invariant: Gemini narrative is NOT called when zero candidates qualify!
      expect(mockCallLLM).not.toHaveBeenCalled();
    });

    it('pre-sorts listings with Tier 1 before Tier 2 regardless of composite score', async () => {
      // Candidate 0: Adjacent (Tier 2), but composite score is higher (e.g. 75)
      // Candidate 1: Direct (Tier 1), composite score is lower (e.g. 70)
      const mockJevResults: JevEvaluationResult[] = [
        {
          status: 'SCORED_JEV',
          answers: {
            hiring_manager_defensibility: { type: 'choice', choice: 'defensible_adjacent_hire', confidence: 1, probabilities: {} },
            transferable_competency_depth: { type: 'score', score: 3.0, confidence: 1, legend: {}, probabilities: {} },
          },
        },
        {
          status: 'SCORED_JEV',
          answers: {
            hiring_manager_defensibility: { type: 'choice', choice: 'exceptional_direct_hire', confidence: 1, probabilities: {} },
            transferable_competency_depth: { type: 'score', score: 2.0, confidence: 1, legend: {}, probabilities: {} },
          },
        },
      ];

      const mockJevEvaluator = createMockJevEvaluator(mockJevResults);
      const mockCallLLM = vi.fn().mockResolvedValue(JSON.stringify({ evaluations: [] }));

      const scoredListings = await evaluateListingCandidatesBatched(
        mockContext,
        [mockCandidates[0], mockCandidates[1]],
        mockCallLLM,
        mockJevEvaluator
      );

      expect(scoredListings).toHaveLength(2);
      // Direct (Tier 1) MUST come first despite lower composite score!
      expect(scoredListings[0].scoringDetails.jev?.defensibility).toBe('exceptional_direct_hire');
      expect(scoredListings[1].scoringDetails.jev?.defensibility).toBe('defensible_adjacent_hire');
    });
  });
});

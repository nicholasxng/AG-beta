import { describe, it, expect, vi } from 'vitest';
import { buildBatchedScoringPrompt, BatchedEvaluationResponseZodSchema } from './prompts';
import { evaluateListingCandidatesBatched } from './scoringEngine';
import { CandidateContextSnapshot, ListingCandidate } from './types';

describe('Scoring Engine & Evidentiary Rationale Suite (T027 / US3 / AGY-148, AGY-149)', () => {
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

  describe('Prompt Construction & Zod Schema Validation', () => {
    it('builds structured prompt containing serialized context and listings', () => {
      const prompt = buildBatchedScoringPrompt(mockContext, mockCandidates);
      expect(prompt).toContain('Staff Platform Engineer');
      expect(prompt).toContain('Stripe');
      expect(prompt).toContain('Linear');
      expect(prompt).toContain('skillsAndTools.wantsToWorkWith');
    });

    it('validates correct JSON structure using BatchedEvaluationResponseZodSchema', () => {
      const validPayload = {
        evaluations: [
          {
            listingIndex: 0,
            dimensions: {
              roleAlignment: { score: 20, rationale: 'Exact title match', evidenceFieldRefs: ['targetJobs.exampleRoleTitles'] },
              technicalCompetencies: { score: 18, rationale: 'Matches TypeScript stack', evidenceFieldRefs: ['skillsAndTools.wantsToWorkWith'] },
              locationArrangement: { score: 20, rationale: 'Remote', evidenceFieldRefs: ['location.mustHave'] },
              compensationFit: { score: 19, rationale: 'Exceeds minimum', evidenceFieldRefs: ['compensation.minimum'] },
              culturalFit: { score: 18, rationale: 'Autonomous culture', evidenceFieldRefs: ['careerMemories'] },
            },
          },
        ],
      };

      const parsed = BatchedEvaluationResponseZodSchema.safeParse(validPayload);
      expect(parsed.success).toBe(true);
    });

    it('rejects invalid scores outside the 0-20 boundary', () => {
      const invalidPayload = {
        evaluations: [
          {
            listingIndex: 0,
            dimensions: {
              roleAlignment: { score: 25, rationale: 'Too high score', evidenceFieldRefs: [] },
              technicalCompetencies: { score: -2, rationale: 'Negative score', evidenceFieldRefs: [] },
              locationArrangement: { score: 20, rationale: 'Remote', evidenceFieldRefs: [] },
              compensationFit: { score: 19, rationale: 'Good', evidenceFieldRefs: [] },
              culturalFit: { score: 18, rationale: 'Good', evidenceFieldRefs: [] },
            },
          },
        ],
      };

      const parsed = BatchedEvaluationResponseZodSchema.safeParse(invalidPayload);
      expect(parsed.success).toBe(false);
    });
  });

  describe('Batched Scoring Execution (Single Batched Eval Pin)', () => {
    it('executes exactly ONE model call for all surviving candidates and captures citations', async () => {
      const mockLLMResponse = JSON.stringify({
        evaluations: [
          {
            listingIndex: 0,
            dimensions: {
              roleAlignment: { score: 19, rationale: 'Staff Platform Engineer matches title and level.', evidenceFieldRefs: ['targetJobs.exampleRoleTitles'] },
              technicalCompetencies: { score: 19, rationale: 'TypeScript and Node match core stack.', evidenceFieldRefs: ['skillsAndTools.wantsToWorkWith', 'resume.skills'] },
              locationArrangement: { score: 20, rationale: 'Fully remote match.', evidenceFieldRefs: ['location.mustHave'] },
              compensationFit: { score: 18, rationale: 'Published salary meets floor.', evidenceFieldRefs: ['compensation.minimum'] },
              culturalFit: { score: 18, rationale: 'Platform autonomy aligns with career goals.', evidenceFieldRefs: ['careerMemories'] },
            },
          },
          {
            listingIndex: 1,
            dimensions: {
              roleAlignment: { score: 16, rationale: 'Senior backend matches domain.', evidenceFieldRefs: ['targetJobs.exampleRoleTitles'] },
              technicalCompetencies: { score: 17, rationale: 'Sync infra and backend overlap.', evidenceFieldRefs: ['resume.skills'] },
              locationArrangement: { score: 20, rationale: 'Remote arrangement matches.', evidenceFieldRefs: ['location.mustHave'] },
              compensationFit: { score: 0, rationale: 'Omitted salary treated neutrally.', evidenceFieldRefs: [] },
              culturalFit: { score: 16, rationale: 'Good cultural alignment.', evidenceFieldRefs: ['careerMemories'] },
            },
          },
        ],
      });

      const mockCallLLM = vi.fn().mockResolvedValue(mockLLMResponse);

      const scoredListings = await evaluateListingCandidatesBatched(
        mockContext,
        mockCandidates,
        mockCallLLM
      );

      // Assert Single Batched Eval Pin: exactly ONE call
      expect(mockCallLLM).toHaveBeenCalledTimes(1);

      // Assert evaluated listings
      expect(scoredListings).toHaveLength(2);

      const listing0 = scoredListings[0];
      expect(listing0.company).toBe('Stripe');
      expect(listing0.simulation!.substantiveScore).toBe(94); // 19+19+20+18+18 = 94
      expect(listing0.simulation!.verdict).toBe('direct_match');
      expect(listing0.simulation!.evaluationMode).toBe('heuristic_fallback');
      expect(listing0.simulation!.needsResimulation).toBe(true);
      expect(listing0.simulation!.atsScreenDiagnosis.isVulnerable).toBe(true);
      expect(listing0.simulation!.atsScreenDiagnosis.guidance).toContain('Heuristic evaluation');
      expect(listing0.simulation!.verdictRationale).toContain('Staff Platform Engineer matches title');
      expect(listing0.simulation!.boardPlacementReason).toContain('TypeScript and Node match core stack');

      // Listing 1 (missing salary) -> Proportional renormalization
      const listing1 = scoredListings[1];
      expect(listing1.company).toBe('Linear');
      expect(listing1.simulation!.dimensionalBreakdown.compensationStatus).toBe('neutral');
      // Raw score = 16 + 17 + 20 + 16 = 69 / 80 * 100 = 86.25 -> 86
      expect(listing1.simulation!.substantiveScore).toBe(86);
      expect(listing1.simulation!.verdict).toBe('direct_match');
    });

    it('handles degraded context when candidate has no resume and no memories (Renormalization Pin)', async () => {
      const degradedContext: CandidateContextSnapshot = {
        ...mockContext,
        careerMemories: [],
        resume: null,
        statusFlags: {
          searchBrief: 'present',
          memories: 'missing',
          resume: 'missing',
        },
        isDegraded: true,
      };

      const mockLLMResponse = JSON.stringify({
        evaluations: [
          {
            listingIndex: 0,
            dimensions: {
              roleAlignment: { score: 18, rationale: 'Staff Platform role matches target.', evidenceFieldRefs: ['targetJobs.exampleRoleTitles'] },
              technicalCompetencies: { score: 18, rationale: 'TypeScript skill match.', evidenceFieldRefs: ['skillsAndTools.wantsToWorkWith'] },
              locationArrangement: { score: 20, rationale: 'Remote match.', evidenceFieldRefs: ['location.mustHave'] },
              compensationFit: { score: 18, rationale: 'Salary meets expectation.', evidenceFieldRefs: ['compensation.minimum'] },
              culturalFit: { score: 0, rationale: 'Default neutral score due to omitted memories.', evidenceFieldRefs: [] },
            },
          },
        ],
      });

      const mockCallLLM = vi.fn().mockResolvedValue(mockLLMResponse);

      const scoredListings = await evaluateListingCandidatesBatched(
        degradedContext,
        [mockCandidates[0]],
        mockCallLLM
      );

      expect(mockCallLLM).toHaveBeenCalledTimes(1);
      expect(scoredListings).toHaveLength(1);

      const listing = scoredListings[0];
      // Memories dimension is dropped and renormalized
      expect(listing.simulation!.dimensionalBreakdown.compensationStatus).toBe('pass');
      expect(listing.simulation!.substantiveScore).toBeGreaterThanOrEqual(70);
    });

    it('proportionally renormalizes when BOTH salary and memories are omitted (weight 60)', async () => {
      const degradedContext: CandidateContextSnapshot = {
        ...mockContext,
        careerMemories: [],
        resume: null,
        statusFlags: {
          searchBrief: 'present',
          memories: 'missing',
          resume: 'missing',
        },
        isDegraded: true,
      };

      // Candidate 1 has no published salary
      const candidateNoSalary = mockCandidates[1];

      const mockLLMResponse = JSON.stringify({
        evaluations: [
          {
            listingIndex: 0,
            dimensions: {
              roleAlignment: { score: 18, rationale: 'Backend match.', evidenceFieldRefs: ['targetJobs.exampleRoleTitles'] },
              technicalCompetencies: { score: 18, rationale: 'Skill match.', evidenceFieldRefs: ['skillsAndTools.wantsToWorkWith'] },
              locationArrangement: { score: 18, rationale: 'Remote match.', evidenceFieldRefs: ['location.mustHave'] },
              compensationFit: { score: 0, rationale: 'Omitted salary.', evidenceFieldRefs: [] },
              culturalFit: { score: 0, rationale: 'Omitted memories.', evidenceFieldRefs: [] },
            },
          },
        ],
      });

      const mockCallLLM = vi.fn().mockResolvedValue(mockLLMResponse);

      const scoredListings = await evaluateListingCandidatesBatched(
        degradedContext,
        [candidateNoSalary],
        mockCallLLM
      );

      expect(scoredListings).toHaveLength(1);
      const listing = scoredListings[0];

      expect(listing.simulation!.dimensionalBreakdown.compensationStatus).toBe('neutral');
      // rawSumScore = 18 + 18 + 18 = 54. 54 / 60 * 100 = 90
      expect(listing.simulation!.substantiveScore).toBe(90);
      expect(listing.simulation!.verdict).toBe('direct_match');
    });

    it('marks listings scoring below 70 composite threshold with appropriate verdict', async () => {
      const mockLLMResponse = JSON.stringify({
        evaluations: [
          {
            listingIndex: 0,
            dimensions: {
              roleAlignment: { score: 10, rationale: 'Weak title match.', evidenceFieldRefs: ['targetJobs.exampleRoleTitles'] },
              technicalCompetencies: { score: 10, rationale: 'Minimal stack overlap.', evidenceFieldRefs: ['skillsAndTools.wantsToWorkWith'] },
              locationArrangement: { score: 10, rationale: 'Suboptimal location.', evidenceFieldRefs: ['location.mustHave'] },
              compensationFit: { score: 10, rationale: 'Below target expectations.', evidenceFieldRefs: ['compensation.minimum'] },
              culturalFit: { score: 10, rationale: 'Cultural divergence.', evidenceFieldRefs: ['careerMemories'] },
            },
          },
        ],
      });

      const mockCallLLM = vi.fn().mockResolvedValue(mockLLMResponse);

      const scoredListings = await evaluateListingCandidatesBatched(
        mockContext,
        [mockCandidates[0]],
        mockCallLLM
      );

      expect(scoredListings).toHaveLength(1);
      const listing = scoredListings[0];
      // Total score = 50 / 100
      expect(listing.simulation!.substantiveScore).toBe(50);
      expect(listing.simulation!.verdict).toBe('stretch');
    });

    it('omits functionalDepthLevel on heuristic fallback evaluation path (honesty guard)', async () => {
      const mockLLMResponse = JSON.stringify({
        evaluations: [
          {
            listingIndex: 0,
            dimensions: {
              roleAlignment: { score: 18, rationale: 'Great role match.', evidenceFieldRefs: ['targetJobs.exampleRoleTitles'] },
              technicalCompetencies: { score: 18, rationale: 'Solid competencies.', evidenceFieldRefs: ['skillsAndTools.wantsToWorkWith'] },
              locationArrangement: { score: 18, rationale: 'Remote match.', evidenceFieldRefs: ['location.mustHave'] },
              compensationFit: { score: 18, rationale: 'Meets expectations.', evidenceFieldRefs: ['compensation.minimum'] },
              culturalFit: { score: 18, rationale: 'Culture fit.', evidenceFieldRefs: ['careerMemories'] },
            },
          },
        ],
      });

      const mockCallLLM = vi.fn().mockResolvedValue(mockLLMResponse);
      const [listing] = await evaluateListingCandidatesBatched(
        mockContext,
        [mockCandidates[0]],
        mockCallLLM
      );

      expect(listing.simulation).toBeDefined();
      expect(listing.simulation!.evaluationMode).toBe('heuristic_fallback');
      expect(listing.simulation!.functionalDepthLevel).toBeUndefined();
    });
  });

  describe('Architectural Drift Pins (T051, T052, T053 / AGY-156)', () => {
    it('Drift Pin 2: Batched Sub-Chunk Eval Pin — evaluates N candidates in ceil(N / 5) LLM calls (T051 / T067)', async () => {
      const candidates: ListingCandidate[] = Array.from({ length: 12 }, (_, i) => ({
        ...mockCandidates[0],
        company: `Company ${i}`,
        url: `https://jobs.example.com/${i}`,
        reqId: `req-${i}`,
      }));

      const mockCallLLM = vi.fn().mockImplementation(async () => {
        return JSON.stringify({
          evaluations: Array.from({ length: 5 }, (_, idx) => ({
            listingIndex: idx,
            dimensions: {
              roleAlignment: { score: 18, rationale: 'Role match', evidenceFieldRefs: ['targetJobs.exampleRoleTitles'] },
              technicalCompetencies: { score: 18, rationale: 'Tech match', evidenceFieldRefs: ['skillsAndTools.wantsToWorkWith'] },
              locationArrangement: { score: 18, rationale: 'Location match', evidenceFieldRefs: ['location.mustHave'] },
              compensationFit: { score: 18, rationale: 'Compensation match', evidenceFieldRefs: ['compensation.minimum'] },
              culturalFit: { score: 18, rationale: 'Culture match', evidenceFieldRefs: ['careerMemories'] },
            },
          })),
        });
      });

      const results = await evaluateListingCandidatesBatched(mockContext, candidates, mockCallLLM);

      // 12 candidates in chunks of 5 requires ceil(12 / 5) = 3 calls
      expect(mockCallLLM).toHaveBeenCalledTimes(3);
      expect(results).toHaveLength(12);
    });

    it('Drift Pin 3: Rationale Evidence Reference Pin — citations exist on active dimensions (T052)', async () => {
      const mockLLMResponse = JSON.stringify({
        evaluations: [
          {
            listingIndex: 0,
            dimensions: {
              roleAlignment: { score: 18, rationale: 'Title match', evidenceFieldRefs: ['targetJobs.exampleRoleTitles'] },
              technicalCompetencies: { score: 17, rationale: 'Stack match', evidenceFieldRefs: ['skillsAndTools.wantsToWorkWith'] },
              locationArrangement: { score: 20, rationale: 'Remote match', evidenceFieldRefs: ['location.mustHave'] },
              compensationFit: { score: 18, rationale: 'Salary match', evidenceFieldRefs: ['compensation.minimum'] },
              culturalFit: { score: 17, rationale: 'Values match', evidenceFieldRefs: ['careerMemories'] },
            },
          },
        ],
      });

      const mockCallLLM = vi.fn().mockResolvedValue(mockLLMResponse);
      const [listing] = await evaluateListingCandidatesBatched(mockContext, [mockCandidates[0]], mockCallLLM);

      expect(listing.simulation!.verdictRationale.length).toBeGreaterThan(0);
      expect(listing.simulation!.boardPlacementReason.length).toBeGreaterThan(0);
      expect(listing.simulation!.dimensionalBreakdown.roleAlignmentPoints).toBeGreaterThan(0);
      expect(listing.simulation!.dimensionalBreakdown.functionalDepthPoints).toBeGreaterThan(0);
    });

    it('Drift Pin 4: renormalization formula adheres to (rawSum / weightSum) * 100 for degraded context (T053; audit log not persisted)', async () => {
      const degradedContext: CandidateContextSnapshot = {
        ...mockContext,
        careerMemories: [],
        statusFlags: { searchBrief: 'present', memories: 'missing', resume: 'present' },
        isDegraded: true,
      };

      const mockLLMResponse = JSON.stringify({
        evaluations: [
          {
            listingIndex: 0,
            dimensions: {
              roleAlignment: { score: 16, rationale: 'Title match', evidenceFieldRefs: ['targetJobs.exampleRoleTitles'] },
              technicalCompetencies: { score: 16, rationale: 'Stack match', evidenceFieldRefs: ['skillsAndTools.wantsToWorkWith'] },
              locationArrangement: { score: 16, rationale: 'Location match', evidenceFieldRefs: ['location.mustHave'] },
              compensationFit: { score: 0, rationale: 'Omitted salary', evidenceFieldRefs: [] },
              culturalFit: { score: 0, rationale: 'Omitted memories', evidenceFieldRefs: [] },
            },
          },
        ],
      });

      const mockCallLLM = vi.fn().mockResolvedValue(mockLLMResponse);
      // Candidate has no published salary either
      const [listing] = await evaluateListingCandidatesBatched(
        degradedContext,
        [mockCandidates[1]],
        mockCallLLM
      );

      // 3 active dimensions (roleAlignment: 16, technicalCompetencies: 16, locationArrangement: 16)
      // total weight = 60. rawSum = 48. Composite = (48 / 60) * 100 = 80
      expect(listing.simulation!.dimensionalBreakdown.compensationStatus).toBe('neutral');
      expect(listing.simulation!.substantiveScore).toBe(80);
      expect(listing.simulation!.verdict).toBe('direct_match');
    });
  });

  describe('Phase 10: Market Context & Advisor Take Extraction (T076 / AGY-188)', () => {
    it('includes market context and advisor take instructions in buildBatchedScoringPrompt', () => {
      const prompt = buildBatchedScoringPrompt(mockContext, [mockCandidates[0]]);
      expect(prompt).toContain('companyMarketContext');
      expect(prompt).toContain('fundingContext');
      expect(prompt).toContain('hiringSignal');
      expect(prompt).toContain('advisorTake');
    });

    it('extracts companyMarketContext and advisorTake into DiscoveredJobListing when returned by LLM', async () => {
      const mockLLMResponse = JSON.stringify({
        evaluations: [
          {
            listingIndex: 0,
            dimensions: {
              roleAlignment: { score: 18, rationale: 'Staff alignment', evidenceFieldRefs: ['targetJobs.exampleRoleTitles'] },
              technicalCompetencies: { score: 19, rationale: 'TS/Node platform', evidenceFieldRefs: ['skillsAndTools.wantsToWorkWith'] },
              locationArrangement: { score: 20, rationale: 'Remote', evidenceFieldRefs: ['location.mustHave'] },
              compensationFit: { score: 18, rationale: 'Meets salary', evidenceFieldRefs: ['compensation.minimum'] },
              culturalFit: { score: 18, rationale: 'Autonomous scale', evidenceFieldRefs: ['careerMemories'] },
            },
            companyMarketContext: {
              category: 'AI Cloud / GPU Compute',
              fundingContext: 'Raised $305M Series B ($3.3B valuation)',
              hiringSignal: 'Scaling cluster design team post-round',
            },
            advisorTake: [
              'Your prior track record scaling distributed compute directly matches their post-Series B buildout.',
              'The team\'s growth pace provides strong scope for technical leadership and architectural autonomy.',
              'Highlight your experience navigating vendor reliability in early interviews.',
            ],
          },
        ],
      });

      const mockCallLLM = vi.fn().mockResolvedValue(mockLLMResponse);
      const [listing] = await evaluateListingCandidatesBatched(
        mockContext,
        [mockCandidates[0]],
        mockCallLLM
      );

      expect(listing.companyMarketContext).toBeDefined();
      expect(listing.companyMarketContext?.category).toBe('AI Cloud / GPU Compute');
      expect(listing.companyMarketContext?.fundingContext).toBe('Raised $305M Series B ($3.3B valuation)');
      expect(listing.companyMarketContext?.hiringSignal).toBe('Scaling cluster design team post-round');

      expect(listing.advisorTake).toBeDefined();
      expect(listing.advisorTake).toHaveLength(3);
      expect(listing.advisorTake?.[0]).toContain('distributed compute');
    });

    it('remains 100% backward compatible when LLM omits market context and advisor take', async () => {
      const mockLLMResponse = JSON.stringify({
        evaluations: [
          {
            listingIndex: 0,
            dimensions: {
              roleAlignment: { score: 16, rationale: 'Match', evidenceFieldRefs: [] },
              technicalCompetencies: { score: 16, rationale: 'Match', evidenceFieldRefs: [] },
              locationArrangement: { score: 16, rationale: 'Match', evidenceFieldRefs: [] },
              compensationFit: { score: 16, rationale: 'Match', evidenceFieldRefs: [] },
              culturalFit: { score: 16, rationale: 'Match', evidenceFieldRefs: [] },
            },
          },
        ],
      });

      const mockCallLLM = vi.fn().mockResolvedValue(mockLLMResponse);
      const [listing] = await evaluateListingCandidatesBatched(
        mockContext,
        [mockCandidates[0]],
        mockCallLLM
      );

      expect(listing.companyMarketContext).toBeUndefined();
      expect(listing.advisorTake).toBeUndefined();
      expect(listing.simulation!.substantiveScore).toBe(80);
    });
  });
});

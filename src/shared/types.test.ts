import { describe, it, expect } from 'vitest';
import {
  SearchBriefSignalZodSchema,
  SearchBriefScalarZodSchema,
  SearchBriefOverviewZodSchema,
  JobContextPayloadSchema,
  CompanyMarketContextSchema,
  DiscoveredJobListingSchema,
  SimulationVerdictSchema,
  SimulationEvaluationModeSchema,
  TailoringPunchlistItemSchema,
  ApplicationSimulationSchema,
  SimulationProgressSchema,
  TrackedJobApplicationPatchSchema,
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

  describe('Shift-Left Application Simulation Schemas (T004 / T005 / AGY-242 / AGY-243)', () => {
    const validSimulation = {
      jobId: 'crusoe-staff-tpm',
      verdict: 'stretch' as const,
      evaluationMode: 'full_jev' as const,
      needsResimulation: false,
      substantiveScore: 58,
      functionalDepthLevel: 3 as const,
      verdictRationale:
        'Moderate stretch: strong technical program delivery, but data center hardware construction is an adjacent domain.',
      boardPlacementReason:
        'Put on your board because your profile fits, but your current CV does not make a strong case for this role',
      dimensionalBreakdown: {
        roleAlignmentPoints: 20,
        functionalDepthPoints: 38,
        locationStatus: 'pass' as const,
        compensationStatus: 'neutral' as const,
      },
      atsScreenDiagnosis: {
        isVulnerable: true,
        missingKeywords: ['Data Center Construction', 'MEP Commissioning'],
        analogousBridges: ['Cloud Cluster Provisioning -> AI Data Center Infrastructure'],
        guidance:
          'Each is on the CV only if it is true of your work; where it is, name it on the line that shows it, because a screen searches the exact word.',
      },
      tailoringPunchlist: [
        {
          id: 'punch-1',
          stepNumber: 1,
          title: 'Bridge Cloud Infrastructure to Physical Data Center Scale',
          description: 'Highlight multi-region cluster rollout ownership from Anthropic and Stripe.',
          suggestedContent:
            'Led cross-functional infrastructure provisioning across 4 regions, managing capacity planning and hardware readiness schedules.',
        },
        {
          id: 'punch-2',
          stepNumber: 2,
          title: 'Surface Exact Capacity & Vendor Governance Keywords',
          description: 'Name vendor SLA management and critical path scheduling where truthful.',
        },
      ],
      cvVersionHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      simulatedAt: '2026-10-16T18:00:00.000Z',
      simulationVersion: '1.0.0',
    };

    it('validates SimulationVerdictSchema and SimulationEvaluationModeSchema', () => {
      expect(SimulationVerdictSchema.parse('direct_match')).toBe('direct_match');
      expect(SimulationVerdictSchema.parse('adjacent_match')).toBe('adjacent_match');
      expect(SimulationVerdictSchema.parse('stretch')).toBe('stretch');
      expect(SimulationVerdictSchema.parse('mismatch')).toBe('mismatch');
      expect(() => SimulationVerdictSchema.parse('unknown_verdict')).toThrow();

      expect(SimulationEvaluationModeSchema.parse('full_jev')).toBe('full_jev');
      expect(SimulationEvaluationModeSchema.parse('partial_thin_jd')).toBe('partial_thin_jd');
      expect(SimulationEvaluationModeSchema.parse('provisional_no_resume')).toBe('provisional_no_resume');
      expect(SimulationEvaluationModeSchema.parse('heuristic_fallback')).toBe('heuristic_fallback');
    });

    it('validates TailoringPunchlistItemSchema and ApplicationSimulationSchema', () => {
      const item = TailoringPunchlistItemSchema.parse(validSimulation.tailoringPunchlist[0]);
      expect(item.stepNumber).toBe(1);
      expect(item.suggestedContent).toContain('Led cross-functional');

      const parsedSim = ApplicationSimulationSchema.parse(validSimulation);
      expect(parsedSim.verdict).toBe('stretch');
      expect(parsedSim.substantiveScore).toBe(58);
      expect(parsedSim.functionalDepthLevel).toBe(3);
      expect(parsedSim.atsScreenDiagnosis.isVulnerable).toBe(true);
      expect(parsedSim.tailoringPunchlist).toHaveLength(2);
    });

    it('rejects out-of-range substantiveScore or invalid functionalDepthLevel in ApplicationSimulationSchema', () => {
      expect(() =>
        ApplicationSimulationSchema.parse({
          ...validSimulation,
          substantiveScore: 105,
        }),
      ).toThrow();

      expect(() =>
        ApplicationSimulationSchema.parse({
          ...validSimulation,
          functionalDepthLevel: 5,
        }),
      ).toThrow();
    });

    it('validates SimulationProgressSchema and TrackedJobApplicationPatchSchema', () => {
      const progress = SimulationProgressSchema.parse({
        completedPunchlistIds: ['punch-1'],
        updatedAt: '2026-10-16T18:05:00.000Z',
      });
      expect(progress.completedPunchlistIds).toEqual(['punch-1']);

      const patch = TrackedJobApplicationPatchSchema.parse({
        stage: 'saved',
        simulationProgress: progress,
      });
      expect(patch.simulationProgress?.completedPunchlistIds).toEqual(['punch-1']);
    });

    it('validates DiscoveredJobListingSchema with canonical simulation and simulationProgress (without legacy scoringDetails)', () => {
      const simulatedListing = {
        identityHash: 'crusoe-staff-tpm',
        candidateId: 'cand-123',
        title: 'Staff Technical Program Manager',
        normalizedTitle: 'Staff Technical Program Manager',
        company: 'Crusoe',
        location: { city: 'San Francisco', state: 'CA', country: 'USA', isRemote: false, arrangement: 'hybrid' as const },
        level: 'staff' as const,
        applicationUrl: 'https://boards.greenhouse.io/crusoe/jobs/123',
        source: {
          type: 'EXA' as const,
        },
        publishedAt: null,
        retrievedAt: '2026-10-16T18:00:00.000Z',
        verifiedAt: '2026-10-16T18:00:00.000Z',
        descriptionText: 'Lead AI data center deployment and cluster commissioning.',
        presentationStatus: 'PENDING_PRESENTATION' as const,
        simulation: validSimulation,
        simulationProgress: {
          completedPunchlistIds: [],
          updatedAt: '2026-10-16T18:00:00.000Z',
        },
      };

      const parsed = DiscoveredJobListingSchema.parse(simulatedListing);
      expect(parsed.simulation?.verdict).toBe('stretch');
      expect(parsed.simulation?.substantiveScore).toBe(58);
      expect(parsed.simulationProgress?.completedPunchlistIds).toEqual([]);
      expect(parsed.source.type).toBe('EXA');
    });

    it('validates JobContextPayloadSchema with embedded simulation payload', () => {
      const payload = JobContextPayloadSchema.parse({
        identityHash: 'crusoe-staff-tpm',
        title: 'Staff Technical Program Manager',
        company: 'Crusoe',
        location: 'San Francisco, CA (hybrid)',
        salaryBand: 'Unlisted',
        descriptionSnippet: 'Lead AI data center deployment.',
        simulation: validSimulation,
        evaluationMode: 'full_jev',
        needsResimulation: false,
      });
      expect(payload.simulation?.verdict).toBe('stretch');
      expect(payload.simulation?.atsScreenDiagnosis.missingKeywords).toContain('MEP Commissioning');
      expect(payload.evaluationMode).toBe('full_jev');
      expect(payload.needsResimulation).toBe(false);
    });
  });
});



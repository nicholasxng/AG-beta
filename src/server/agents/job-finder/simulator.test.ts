import { describe, it, expect, vi } from 'vitest';
import { createHash } from 'node:crypto';
import {
  computeCvVersionHash,
  computeSubstantiveScore,
  determineSimulationVerdict,
  simulateApplication,
  simulateListingsBatch,
} from './simulator';
import {
  createStubJevEvaluator,
  GOLDEN_JEV_FIXTURES,
  JevRequestError,
  JevStubFixtureMissingError,
  JevTimeoutError,
  type JevEvaluator,
} from '../../lib/jev/typesafeClient';
import { ApplicationSimulationSchema } from '../../../shared/types';
import { ATS_TRUTH_GUARDRAIL_NOTICE } from './tailoringAgent';
import type { CandidateContextSnapshot, ListingCandidate } from './types';

function buildLongDescription(baseText: string, minWords = 220): string {
  const filler =
    'We are seeking an experienced professional to lead cross-functional initiatives, collaborate with distributed stakeholders, own delivery milestones, improve operational reliability, mentor peers, and drive measurable outcomes across our core platform architecture and service delivery teams.';
  const words: string[] = baseText.split(/\s+/);
  while (words.length < minWords) {
    words.push(...filler.split(/\s+/));
  }
  return words.join(' ');
}

function createTestContext(overrides?: Partial<CandidateContextSnapshot>): CandidateContextSnapshot {
  return {
    candidateId: 'cand-sim-test-01',
    snapshotTimestamp: '2026-10-17T09:00:00.000Z',
    searchBrief: {
      schemaVersion: 2,
      targetJobs: {
        exampleRoleTitles: [
          { text: 'Staff Technical Program Manager', provenance: 'user' },
          { text: 'Senior Platform Engineer', provenance: 'user' },
        ],
      },
      skillsAndTools: {
        wantsToWorkWith: [
          { text: 'TypeScript', provenance: 'user' },
          { text: 'Kubernetes', provenance: 'user' },
          { text: 'Distributed Systems', provenance: 'user' },
        ],
      },
      location: {
        mustHave: [{ text: 'San Francisco, CA', provenance: 'user' }],
      },
      compensation: {
        minimum: { value: '$180,000', provenance: 'user' },
      },
    } as any,
    careerMemories: [
      {
        id: 'mem-1',
        memory: 'Led multi-region cloud infrastructure migration at CloudSync reducing p99 latency by 42%.',
        sentiment: 'positive',
        confidence: 0.95,
      },
    ],
    resume: {
      role: 'Staff Technical Program Manager',
      company: 'CloudSync Systems',
      period: '2021 - Present',
      bullets: [
        'Directed cross-functional cloud platform engineering programs across 6 infrastructure teams.',
        'Delivered distributed compute cluster rollout reducing provisioning time by 38%.',
      ],
    },
    statusFlags: {
      searchBrief: 'present',
      memories: 'present',
      resume: 'present',
    },
    ...overrides,
  };
}

function createTestCandidate(overrides?: Partial<ListingCandidate>): ListingCandidate {
  return {
    identityHash: 'job-hash-001',
    title: 'Staff Technical Program Manager, AI Data Center Infrastructure',
    normalizedTitle: 'staff technical program manager',
    company: 'Crusoe',
    url: 'https://boards.greenhouse.io/crusoe/jobs/101',
    canonicalUrl: 'https://boards.greenhouse.io/crusoe/jobs/101',
    location: {
      city: 'San Francisco',
      state: 'CA',
      country: 'US',
      isRemote: true,
      arrangement: 'remote',
    },
    level: 'staff',
    publishedAt: new Date().toISOString(),
    retrievedAt: new Date().toISOString(),
    descriptionText: buildLongDescription(
      'Crusoe is seeking a Staff Technical Program Manager for AI Data Center Infrastructure to lead GPU cluster deployment and power delivery schedules.',
    ),
    publishedSalary: {
      raw: '$195,000 - $230,000',
      min: 195000,
      max: 230000,
      currency: 'USD',
      period: 'year',
    },
    source: {
      type: 'DIRECT_ATS',
      atsProvider: 'greenhouse',
      sourcePlatform: 'greenhouse',
    },
    ...overrides,
  };
}

describe('Shift-Left Application Simulator (T017 / US2 / AGY-255)', () => {
  describe('computeCvVersionHash', () => {
    it('computes a deterministic SHA-256 hex digest of resume text', () => {
      const sampleResume = 'Sasha Bernoulli - Staff TPM at CloudSync Systems';
      const expected = createHash('sha256').update(sampleResume, 'utf8').digest('hex');

      expect(computeCvVersionHash(sampleResume)).toBe(expected);
      expect(computeCvVersionHash(`  ${sampleResume}  `)).toBe(expected);
      expect(computeCvVersionHash(sampleResume)).toHaveLength(64);
    });

    it('returns undefined when resume text is empty, whitespace, or missing', () => {
      expect(computeCvVersionHash('')).toBeUndefined();
      expect(computeCvVersionHash('   \n\t  ')).toBeUndefined();
      expect(computeCvVersionHash(null)).toBeUndefined();
      expect(computeCvVersionHash(undefined)).toBeUndefined();
    });
  });

  describe('computeSubstantiveScore & determineSimulationVerdict (FR-007, FR-008)', () => {
    it('computes substantive 0-100 composite score from roleAlignmentPoints (0-50) + functionalDepthPoints (0-50)', () => {
      // exceptional_direct_hire (50) + Level 4 (50) = 100
      expect(computeSubstantiveScore('exceptional_direct_hire', 4)).toEqual({
        roleAlignmentPoints: 50,
        functionalDepthLevel: 4,
        functionalDepthPoints: 50,
        substantiveScore: 100,
      });

      // defensible_adjacent_hire (35) + Level 3 (38) = 73
      expect(computeSubstantiveScore('defensible_adjacent_hire', 3)).toEqual({
        roleAlignmentPoints: 35,
        functionalDepthLevel: 3,
        functionalDepthPoints: 38,
        substantiveScore: 73,
      });

      // moderate_stretch_hire (20) + Level 3 (38) = 58
      expect(computeSubstantiveScore('moderate_stretch_hire', 3)).toEqual({
        roleAlignmentPoints: 20,
        functionalDepthLevel: 3,
        functionalDepthPoints: 38,
        substantiveScore: 58,
      });

      // moderate_stretch_hire (20) + Level 2 (25) = 45
      expect(computeSubstantiveScore('moderate_stretch_hire', 2)).toEqual({
        roleAlignmentPoints: 20,
        functionalDepthLevel: 2,
        functionalDepthPoints: 25,
        substantiveScore: 45,
      });

      // moderate_stretch_hire (20) + Level 1 (13) = 33
      expect(computeSubstantiveScore('moderate_stretch_hire', 1)).toEqual({
        roleAlignmentPoints: 20,
        functionalDepthLevel: 1,
        functionalDepthPoints: 13,
        substantiveScore: 33,
      });

      // indefensible_mismatch (0) + Level 0 (0) = 0
      expect(computeSubstantiveScore('indefensible_mismatch', 0)).toEqual({
        roleAlignmentPoints: 0,
        functionalDepthLevel: 0,
        functionalDepthPoints: 0,
        substantiveScore: 0,
      });
    });

    it('maps calibrated verdicts accurately across boundary conditions', () => {
      // direct_match >= 75 with exceptional_direct_hire
      expect(determineSimulationVerdict('exceptional_direct_hire', 100, 4)).toBe('direct_match');
      expect(determineSimulationVerdict('exceptional_direct_hire', 75, 2)).toBe('direct_match');

      // adjacent_match >= 60 with defensible_adjacent_hire or exceptional_direct_hire (60..74)
      expect(determineSimulationVerdict('defensible_adjacent_hire', 73, 3)).toBe('adjacent_match');
      expect(determineSimulationVerdict('defensible_adjacent_hire', 60, 2)).toBe('adjacent_match');
      expect(determineSimulationVerdict('exceptional_direct_hire', 63, 1)).toBe('adjacent_match');

      // stretch >= 45 at depth >= 2 (moderate_stretch_hire) or defensible_adjacent_hire (45..59)
      expect(determineSimulationVerdict('moderate_stretch_hire', 58, 3)).toBe('stretch');
      expect(determineSimulationVerdict('moderate_stretch_hire', 45, 2)).toBe('stretch');
      expect(determineSimulationVerdict('defensible_adjacent_hire', 48, 1)).toBe('stretch');

      // mismatch < 45 or indefensible_mismatch
      expect(determineSimulationVerdict('moderate_stretch_hire', 33, 1)).toBe('mismatch');
      expect(determineSimulationVerdict('indefensible_mismatch', 50, 4)).toBe('mismatch');
      expect(determineSimulationVerdict('indefensible_mismatch', 0, 0)).toBe('mismatch');
    });
  });

  describe('SC-005 Golden Calibration Fixtures', () => {
    const stubJev = createStubJevEvaluator(GOLDEN_JEV_FIXTURES);
    const mockLlm = vi.fn().mockResolvedValue(
      JSON.stringify({
        boardPlacementReason:
          'Put on your board because your profile fits, but your current CV does not make a strong case for this role.',
        atsScreenDiagnosis: {
          isVulnerable: true,
          missingKeywords: ['Data Center Construction', 'Power Distribution'],
          analogousBridges: ['Cloud Infrastructure Rollout -> Data Center Deployment'],
          guidance:
            'Each is on the CV only if it is true of your work; where it is, name it on the line that shows it, because a screen searches the exact word.',
        },
        tailoringPunchlist: [
          {
            id: 'punch-1',
            stepNumber: 1,
            title: 'Reframe CloudSync infrastructure rollout around cluster deployment',
            description: 'Connect your 38% provisioning reduction at CloudSync to physical cluster readiness.',
            suggestedContent: 'Directed cross-functional compute cluster deployments at CloudSync, cutting provisioning lead time by 38%.',
          },
          {
            id: 'punch-2',
            stepNumber: 2,
            title: 'Highlight multi-region migration reliability metrics',
            description: 'Surface the 42% p99 latency improvement from your CloudSync migration.',
            suggestedContent: 'Led multi-region infrastructure migration at CloudSync, improving p99 reliability by 42%.',
          },
        ],
      }),
    );

    it('1. crusoe-staff-tpm -> stretch (58 pts: moderate_stretch_hire 20 + Level 3 38)', async () => {
      const candidate = createTestCandidate({
        identityHash: 'crusoe-staff-tpm',
        company: 'Crusoe',
        title: 'Staff Technical Program Manager (AI Data Center Infrastructure)',
      });
      const sim = await simulateApplication(candidate, createTestContext(), {
        jevEvaluator: stubJev,
        llmCaller: mockLlm,
      });

      expect(ApplicationSimulationSchema.safeParse(sim).success).toBe(true);
      expect(sim.jobId).toBe('crusoe-staff-tpm');
      expect(sim.verdict).toBe('stretch');
      expect(sim.substantiveScore).toBe(58);
      expect(sim.functionalDepthLevel).toBe(3);
      expect(sim.dimensionalBreakdown.roleAlignmentPoints).toBe(20);
      expect(sim.dimensionalBreakdown.functionalDepthPoints).toBe(38);
      expect(sim.evaluationMode).toBe('full_jev');
      expect(sim.needsResimulation).toBe(false);
      expect(sim.tailoringPunchlist.length).toBeGreaterThanOrEqual(2);
    });

    it('2. nurse-manager-icu -> direct_match (100 pts: exceptional_direct_hire 50 + Level 4 50)', async () => {
      const candidate = createTestCandidate({
        identityHash: 'nurse-manager-icu',
        company: 'Metro Health',
        title: 'Nurse Manager, Critical Care / ICU',
        descriptionText: buildLongDescription(
          'Metro Health seeks a Nurse Manager for our Critical Care ICU unit overseeing clinical operations, patient outcomes, and nursing staff leadership.',
        ),
      });
      const sim = await simulateApplication(candidate, createTestContext(), {
        jevEvaluator: stubJev,
        llmCaller: mockLlm,
      });

      expect(sim.verdict).toBe('direct_match');
      expect(sim.substantiveScore).toBe(100);
      expect(sim.functionalDepthLevel).toBe(4);
      expect(sim.dimensionalBreakdown.roleAlignmentPoints).toBe(50);
      expect(sim.dimensionalBreakdown.functionalDepthPoints).toBe(50);
      expect(sim.evaluationMode).toBe('full_jev');
    });

    it('3. industrial-trades-lead -> adjacent_match (73 pts: defensible_adjacent_hire 35 + Level 3 38)', async () => {
      const candidate = createTestCandidate({
        identityHash: 'industrial-trades-lead',
        company: 'Pacific Power',
        title: 'Lead Industrial Instrumentation & Controls Technician',
        descriptionText: buildLongDescription(
          'Pacific Power is hiring a Lead Industrial Instrumentation & Controls Technician to calibrate PLC systems, SCADA telemetry, and high-voltage substation instrumentation.',
        ),
      });
      const sim = await simulateApplication(candidate, createTestContext(), {
        jevEvaluator: stubJev,
        llmCaller: mockLlm,
      });

      expect(sim.verdict).toBe('adjacent_match');
      expect(sim.substantiveScore).toBe(73);
      expect(sim.functionalDepthLevel).toBe(3);
      expect(sim.dimensionalBreakdown.roleAlignmentPoints).toBe(35);
      expect(sim.dimensionalBreakdown.functionalDepthPoints).toBe(38);
      expect(sim.evaluationMode).toBe('full_jev');
    });

    it('4. unrelated-mismatch -> mismatch (0 pts: indefensible_mismatch 0 + Level 0 0) and skips System 2', async () => {
      const llmSpy = vi.fn();
      const candidate = createTestCandidate({
        identityHash: 'unrelated-mismatch',
        company: 'Quant Trading Firm',
        title: 'Principal FPGA Kernel Engineer',
        descriptionText: buildLongDescription(
          'Quant Trading Firm requires a Principal FPGA Kernel Engineer with 10+ years of Verilog, SystemVerilog, and ultra-low-latency PCIe hardware synthesis.',
        ),
      });
      const sim = await simulateApplication(candidate, createTestContext(), {
        jevEvaluator: stubJev,
        llmCaller: llmSpy,
      });

      expect(sim.verdict).toBe('mismatch');
      expect(sim.substantiveScore).toBe(0);
      expect(sim.functionalDepthLevel).toBe(0);
      expect(sim.dimensionalBreakdown.roleAlignmentPoints).toBe(0);
      expect(sim.dimensionalBreakdown.functionalDepthPoints).toBe(0);
      expect(sim.tailoringPunchlist).toEqual([]);
      expect(sim.boardPlacementReason.length).toBeGreaterThan(10);
      // System 2 LLM must NOT be invoked for mismatch verdicts (FR-011 / FR-014)
      expect(llmSpy).not.toHaveBeenCalled();
    });

    it('propagates JevStubFixtureMissingError when an explicit stub evaluator has no fixture for an unknown job', async () => {
      const candidate = createTestCandidate({
        identityHash: 'unregistered-job-id',
        company: 'MysteryUnregisteredCorp',
        title: 'Chief Astrobiology Officer',
        descriptionText: buildLongDescription('Seeking a Chief Astrobiology Officer for deep space research.'),
      });

      await expect(
        simulateApplication(candidate, createTestContext(), {
          jevEvaluator: createStubJevEvaluator(),
        }),
      ).rejects.toThrow(JevStubFixtureMissingError);
    });
  });

  describe('Unlisted Salary Neutrality & Edge Evaluation Modes (Spec §3)', () => {
    const stubJev = createStubJevEvaluator(GOLDEN_JEV_FIXTURES);
    const mockLlm = vi.fn().mockResolvedValue(
      JSON.stringify({
        boardPlacementReason:
          'Put on your board because your profile fits, but your current CV does not make a strong case for this role.',
        atsScreenDiagnosis: {
          isVulnerable: true,
          missingKeywords: ['Data Center Construction'],
          analogousBridges: ['Cloud Infrastructure -> Data Center Deployment'],
          guidance:
            'Each is on the CV only if it is true of your work; where it is, name it on the line that shows it, because a screen searches the exact word.',
        },
        tailoringPunchlist: [
          {
            id: 'punch-1',
            stepNumber: 1,
            title: 'Reframe CloudSync infrastructure rollout around cluster deployment',
            description: 'Connect your 38% provisioning reduction at CloudSync to physical cluster readiness.',
          },
          {
            id: 'punch-2',
            stepNumber: 2,
            title: 'Highlight multi-region migration reliability metrics',
            description: 'Surface the 42% p99 latency improvement from your CloudSync migration.',
          },
        ],
      }),
    );

    it('treats unlisted salary neutrally without penalizing substantiveScore', async () => {
      const candidateWithSalary = createTestCandidate({
        identityHash: 'crusoe-staff-tpm',
        publishedSalary: {
          raw: '$200,000 - $240,000',
          min: 200000,
          max: 240000,
          currency: 'USD',
          period: 'year',
        },
      });
      const candidateWithoutSalary = createTestCandidate({
        identityHash: 'crusoe-staff-tpm',
        publishedSalary: undefined,
      });

      const simWithSalary = await simulateApplication(candidateWithSalary, createTestContext(), {
        jevEvaluator: stubJev,
        llmCaller: mockLlm,
      });
      const simWithoutSalary = await simulateApplication(candidateWithoutSalary, createTestContext(), {
        jevEvaluator: stubJev,
        llmCaller: mockLlm,
      });

      expect(simWithSalary.dimensionalBreakdown.compensationStatus).toBe('pass');
      expect(simWithoutSalary.dimensionalBreakdown.compensationStatus).toBe('neutral');
      expect(simWithoutSalary.substantiveScore).toBe(simWithSalary.substantiveScore);
    });

    it('sets evaluationMode = "partial_thin_jd" and needsResimulation = false when JD has < 200 words', async () => {
      const thinCandidate = createTestCandidate({
        identityHash: 'crusoe-staff-tpm',
        descriptionText:
          'Short job description with fewer than two hundred words for a Staff Technical Program Manager at Crusoe.',
      });

      const sim = await simulateApplication(thinCandidate, createTestContext(), {
        jevEvaluator: stubJev,
        llmCaller: mockLlm,
      });

      expect(sim.evaluationMode).toBe('partial_thin_jd');
      expect(sim.needsResimulation).toBe(false);
      expect(sim.verdict).toBe('stretch');
    });

    it('sets evaluationMode = "provisional_no_resume", needsResimulation = true, and cvVersionHash = undefined when candidate has no resume', async () => {
      const noResumeContext = createTestContext({
        resume: null,
        statusFlags: {
          searchBrief: 'present',
          memories: 'present',
          resume: 'missing',
        },
      });
      const candidate = createTestCandidate({
        identityHash: 'crusoe-staff-tpm',
      });

      const sim = await simulateApplication(candidate, noResumeContext, {
        jevEvaluator: stubJev,
        llmCaller: mockLlm,
      });

      expect(sim.evaluationMode).toBe('provisional_no_resume');
      expect(sim.needsResimulation).toBe(true);
      expect(sim.cvVersionHash).toBeUndefined();
    });

    it('degrades gracefully to evaluationMode = "heuristic_fallback" with needsResimulation = true when Jev times out (>1500ms) or errors', async () => {
      const timeoutJev: JevEvaluator = {
        evaluate: vi.fn().mockRejectedValue(new JevTimeoutError(1500)),
      };
      const errorJev: JevEvaluator = {
        evaluate: vi.fn().mockRejectedValue(new JevRequestError('HTTP 503 Service Unavailable', 503)),
      };

      const candidate = createTestCandidate({
        identityHash: 'crusoe-staff-tpm',
        title: 'Staff Technical Program Manager',
      });

      const timeoutSim = await simulateApplication(candidate, createTestContext(), {
        jevEvaluator: timeoutJev,
        llmCaller: mockLlm,
      });
      expect(timeoutSim.evaluationMode).toBe('heuristic_fallback');
      expect(timeoutSim.needsResimulation).toBe(true);
      expect(timeoutSim.substantiveScore).toBeGreaterThanOrEqual(0);
      expect(timeoutSim.substantiveScore).toBeLessThanOrEqual(100);

      const errorSim = await simulateApplication(candidate, createTestContext(), {
        jevEvaluator: errorJev,
        llmCaller: mockLlm,
      });
      expect(errorSim.evaluationMode).toBe('heuristic_fallback');
      expect(errorSim.needsResimulation).toBe(true);
    });

    it('simulateListingsBatch produces DiscoveredJobListing records with simulation and simulationProgress attached', async () => {
      const candidates = [
        createTestCandidate({ identityHash: 'nurse-manager-icu', company: 'Metro Health', title: 'Nurse Manager, ICU' }),
        createTestCandidate({ identityHash: 'unrelated-mismatch', company: 'Quant Trading', title: 'Principal FPGA Engineer' }),
      ];

      const listings = await simulateListingsBatch(candidates, createTestContext(), {
        jevEvaluator: stubJev,
        llmCaller: mockLlm,
      });

      expect(listings).toHaveLength(2);
      const qualifying = listings.find((l) => l.identityHash === 'nurse-manager-icu')!;
      const mismatch = listings.find((l) => l.identityHash === 'unrelated-mismatch')!;

      expect(qualifying.simulation?.verdict).toBe('direct_match');
      expect(qualifying.simulationProgress).toEqual({
        completedPunchlistIds: [],
        updatedAt: expect.any(String),
      });

      expect(mismatch.simulation?.verdict).toBe('mismatch');
      expect(mismatch.simulation?.tailoringPunchlist).toEqual([]);
      expect(mismatch.simulationProgress).toEqual({
        completedPunchlistIds: [],
        updatedAt: expect.any(String),
      });
    });

    it('marks unmatched jobs falling through to buildHeuristicJevResponse (when no jevEvaluator/API key is configured) as heuristic_fallback with needsResimulation = true (Finding #1)', async () => {
      const unmatchedCandidate = createTestCandidate({
        identityHash: 'unmatched-stripe-platform-1',
        company: 'Stripe',
        title: 'Staff Platform Engineer',
        descriptionText: buildLongDescription(
          'Stripe is looking for a Staff Platform Engineer with TypeScript, Kubernetes, and Distributed Systems experience.',
        ),
      });

      const sim = await simulateApplication(unmatchedCandidate, createTestContext(), {
        llmCaller: mockLlm,
      });

      expect(sim.evaluationMode).toBe('heuristic_fallback');
      expect(sim.needsResimulation).toBe(true);
    });

    it('discriminates depth levels (0-4) and verdicts (including mismatch and stretch) in heuristic fallback mode (Finding #2)', async () => {
      const timeoutJev: JevEvaluator = {
        evaluate: vi.fn().mockRejectedValue(new JevTimeoutError(1500)),
      };
      const context = createTestContext();

      // 1. Unrelated discipline not in any hardcoded regex -> must score < 45 and verdict === 'mismatch'
      const unrelatedDentalCandidate = createTestCandidate({
        identityHash: 'dental-hygienist-01',
        company: 'BrightSmile Clinic',
        title: 'Pediatric Dental Hygienist',
        descriptionText: buildLongDescription(
          'BrightSmile Clinic seeks a licensed Pediatric Dental Hygienist to perform prophylaxis, periodontal charting, fluoride treatments, and patient oral health education.',
        ),
      });

      const mismatchSim = await simulateApplication(unrelatedDentalCandidate, context, {
        jevEvaluator: timeoutJev,
        llmCaller: mockLlm,
      });
      expect(mismatchSim.evaluationMode).toBe('heuristic_fallback');
      expect(mismatchSim.verdict).toBe('mismatch');
      expect(mismatchSim.substantiveScore).toBeLessThan(45);
      expect(mismatchSim.functionalDepthLevel).toBeLessThanOrEqual(1);
      expect(mismatchSim.tailoringPunchlist).toEqual([]);

      // 2. Partial / stretch overlap (adjacent title word "Program", zero technical skill overlap) -> stretch or lower depth than direct match
      const partialStretchCandidate = createTestCandidate({
        identityHash: 'supply-chain-pm-02',
        company: 'LogisticsCo',
        title: 'Program Coordinator, Supply Chain Operations',
        descriptionText: buildLongDescription(
          'Coordinate warehouse inventory schedules, freight vendor contracts, and quarterly shipping milestones across regional distribution centers.',
        ),
      });

      const stretchOrMismatchSim = await simulateApplication(partialStretchCandidate, context, {
        jevEvaluator: timeoutJev,
        llmCaller: mockLlm,
      });

      // 3. Direct role + strong skill overlap -> direct_match with higher depth
      const directCandidate = createTestCandidate({
        identityHash: 'direct-staff-tpm-03',
        company: 'CloudCore',
        title: 'Staff Technical Program Manager',
        descriptionText: buildLongDescription(
          'Lead Staff Technical Program Manager driving TypeScript, Kubernetes, and Distributed Systems cloud platform delivery.',
        ),
      });

      const directSim = await simulateApplication(directCandidate, context, {
        jevEvaluator: timeoutJev,
        llmCaller: mockLlm,
      });

      expect(directSim.verdict).toBe('direct_match');
      expect(directSim.functionalDepthLevel!).toBeGreaterThan(mismatchSim.functionalDepthLevel!);
      expect(directSim.substantiveScore).toBeGreaterThan(stretchOrMismatchSim.substantiveScore);
    });

    it('bounds Stage 1 Jev concurrency to maxConcurrency (default 5) in simulateListingsBatch (Finding #3)', async () => {
      let inFlightS1 = 0;
      let peakInFlightS1 = 0;

      const concurrencyTrackingJev: JevEvaluator = {
        evaluate: vi.fn().mockImplementation(async () => {
          inFlightS1++;
          peakInFlightS1 = Math.max(peakInFlightS1, inFlightS1);
          await new Promise((resolve) => setTimeout(resolve, 30));
          inFlightS1--;
          return GOLDEN_JEV_FIXTURES['nurse-manager-icu'];
        }),
      };

      const batchCandidates = Array.from({ length: 12 }, (_, idx) =>
        createTestCandidate({
          identityHash: `batch-s1-job-${idx + 1}`,
          company: `BatchCo-${idx + 1}`,
          title: `Staff Technical Program Manager #${idx + 1}`,
        }),
      );

      const listings = await simulateListingsBatch(batchCandidates, createTestContext(), {
        jevEvaluator: concurrencyTrackingJev,
        llmCaller: mockLlm,
        maxConcurrency: 5,
      });

      expect(listings).toHaveLength(12);
      expect(peakInFlightS1).toBeLessThanOrEqual(5);
      expect(peakInFlightS1).toBeGreaterThanOrEqual(2);
    });

    it('falls back deterministically per listing when tailoringMap is missing an entry rather than throwing TypeError (Finding #4)', async () => {
      const tailoringMod = await import('./tailoringAgent');
      const batchSpy = vi
        .spyOn(tailoringMod, 'synthesizeTailoringBatch')
        .mockResolvedValueOnce(new Map());

      const candidates = [
        createTestCandidate({
          identityHash: 'crusoe-staff-tpm',
          company: 'Crusoe',
          title: 'Staff Technical Program Manager',
        }),
        createTestCandidate({
          identityHash: 'unrelated-mismatch',
          company: 'Quant Trading',
          title: 'Principal FPGA Engineer',
        }),
      ];

      const listings = await simulateListingsBatch(candidates, createTestContext(), {
        jevEvaluator: stubJev,
        llmCaller: mockLlm,
      });

      expect(listings).toHaveLength(2);
      const stretchListing = listings.find((l) => l.identityHash === 'crusoe-staff-tpm')!;
      expect(stretchListing.simulation?.boardPlacementReason.length).toBeGreaterThan(10);
      expect(stretchListing.simulation?.tailoringPunchlist.length).toBeGreaterThanOrEqual(2);

      const mismatchListing = listings.find((l) => l.identityHash === 'unrelated-mismatch')!;
      expect(mismatchListing.simulation?.boardPlacementReason.length).toBeGreaterThan(10);
      expect(mismatchListing.simulation?.tailoringPunchlist).toEqual([]);

      batchSpy.mockRestore();
    });
  });

  describe('Phase 5 US3: ATS Keyword Screen Reality Check & Vulnerability Diagnosis (T022 / AGY-260)', () => {
    const stubJev = createStubJevEvaluator(GOLDEN_JEV_FIXTURES);

    it('populates complete atsScreenDiagnosis with exact missing keywords, analogous bridges, and verbatim truth guardrail across SC-005 fixtures', async () => {
      const mockLlm = vi.fn().mockImplementation(async (promptText: string) => {
        if (promptText.includes('Crusoe')) {
          return JSON.stringify({
            boardPlacementReason:
              'Put on your board because your profile fits, but your current CV does not make a strong case for this role.',
            atsScreenDiagnosis: {
              isVulnerable: true,
              missingKeywords: ['Data Center Construction', 'High-Voltage Power Distribution'],
              analogousBridges: ['Cloud Infrastructure Rollout -> Data Center Deployment (infrastructure scaling)'],
              guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
            },
            tailoringPunchlist: [
              {
                id: 'p1',
                stepNumber: 1,
                title: 'Bridge physical data center infrastructure in executive summary',
                description: 'Frame CloudSync cluster deployments around physical data center environments.',
                suggestedContent: 'Directed cross-functional compute cluster deployments across 6 engineering teams.',
              },
              {
                id: 'p2',
                stepNumber: 2,
                title: 'Surface 38% provisioning lead-time metric',
                description: 'Demonstrate operational throughput reduction.',
                suggestedContent: 'Reduced compute provisioning lead time by 38% through automated infrastructure.',
              },
            ],
          });
        }

        if (promptText.includes('Metro Health')) {
          return JSON.stringify({
            boardPlacementReason:
              'Put on your board because your verified track record directly matches this critical care unit.',
            atsScreenDiagnosis: {
              isVulnerable: false,
              missingKeywords: [],
              analogousBridges: [],
              guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
            },
            tailoringPunchlist: [
              {
                id: 'p1',
                stepNumber: 1,
                title: 'Lead with ICU clinical governance outcomes',
                description: 'Highlight nursing ratio and patient satisfaction improvements.',
                suggestedContent: 'Managed 32-bed ICU critical care unit with 94% staff retention.',
              },
              {
                id: 'p2',
                stepNumber: 2,
                title: 'Surface Magnet accreditation leadership',
                description: 'Demonstrate clinical compliance track record.',
                suggestedContent: 'Chaired Magnet hospital clinical excellence steering committee.',
              },
            ],
          });
        }

        return JSON.stringify({
          boardPlacementReason:
            'Put on your board because your transferable instrumentation capabilities align with this role.',
          atsScreenDiagnosis: {
            isVulnerable: true,
            missingKeywords: ['Rockwell Automation', 'Allen-Bradley PLC'],
            analogousBridges: ['Siemens / SCADA -> Allen-Bradley / Rockwell (Industrial PLC Controls)'],
            guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
          },
          tailoringPunchlist: [
            {
              id: 'p1',
              stepNumber: 1,
              title: 'Reframe instrumentation calibration scope',
              description: 'Detail high-voltage telemetry experience.',
              suggestedContent: 'Calibrated industrial instrumentation and high-voltage telemetry systems.',
            },
            {
              id: 'p2',
              stepNumber: 2,
              title: 'Cite substation safety compliance',
              description: 'Highlight zero-incident safety record.',
              suggestedContent: 'Maintained 100% safety compliance across 14 substation telemetry overhauls.',
            },
          ],
        });
      });

      // 1. Crusoe Staff TPM (stretch, noul = 0.76 -> isVulnerable = true)
      const crusoeCandidate = createTestCandidate({
        identityHash: 'crusoe-staff-tpm',
        company: 'Crusoe',
        title: 'Staff Technical Program Manager (AI Data Center Infrastructure)',
      });
      const crusoeSim = await simulateApplication(crusoeCandidate, createTestContext(), {
        jevEvaluator: stubJev,
        llmCaller: mockLlm,
      });

      expect(crusoeSim.atsScreenDiagnosis.isVulnerable).toBe(true);
      expect(crusoeSim.atsScreenDiagnosis.missingKeywords).toContain('Data Center Construction');
      expect(crusoeSim.atsScreenDiagnosis.missingKeywords).toContain('High-Voltage Power Distribution');
      expect(crusoeSim.atsScreenDiagnosis.analogousBridges?.[0]).toContain('Data Center Deployment');
      expect(crusoeSim.atsScreenDiagnosis.guidance).toBe(ATS_TRUTH_GUARDRAIL_NOTICE);

      // 2. Nurse Manager ICU (direct_match, noul = 0.12 -> isVulnerable = false)
      const nurseCandidate = createTestCandidate({
        identityHash: 'nurse-manager-icu',
        company: 'Metro Health',
        title: 'Nurse Manager, Critical Care / ICU',
        descriptionText: buildLongDescription(
          'Metro Health seeks a Nurse Manager for our Critical Care ICU unit overseeing clinical operations and nursing staff.',
        ),
      });
      const nurseSim = await simulateApplication(nurseCandidate, createTestContext(), {
        jevEvaluator: stubJev,
        llmCaller: mockLlm,
      });

      expect(nurseSim.atsScreenDiagnosis.isVulnerable).toBe(false);
      expect(nurseSim.atsScreenDiagnosis.missingKeywords).toEqual([]);
      expect(nurseSim.atsScreenDiagnosis.guidance).toBe(ATS_TRUTH_GUARDRAIL_NOTICE);

      // 3. Unrelated Mismatch (mismatch, noul = 0.98 -> isVulnerable = true, skipped System 2)
      const mismatchCandidate = createTestCandidate({
        identityHash: 'unrelated-mismatch',
        company: 'Quant Trading Firm',
        title: 'Principal FPGA Kernel Engineer',
        descriptionText: buildLongDescription(
          'Quant Trading Firm is seeking a Principal FPGA Kernel Engineer with deep Verilog, VHDL, and PCIe DMA pipeline optimization experience.',
        ),
      });
      const mismatchSim = await simulateApplication(mismatchCandidate, createTestContext(), {
        jevEvaluator: stubJev,
        llmCaller: mockLlm,
      });

      expect(mismatchSim.atsScreenDiagnosis.isVulnerable).toBe(true);
      expect(mismatchSim.atsScreenDiagnosis.guidance).toBe(ATS_TRUTH_GUARDRAIL_NOTICE);
      expect(mismatchSim.tailoringPunchlist).toEqual([]);
    });

    it('preserves complete atsScreenDiagnosis for 100% of listings in simulateListingsBatch', async () => {
      const candidates = [
        createTestCandidate({
          identityHash: 'crusoe-staff-tpm',
          company: 'Crusoe',
          title: 'Staff Technical Program Manager',
        }),
        createTestCandidate({
          identityHash: 'nurse-manager-icu',
          company: 'Metro Health',
          title: 'Nurse Manager, Critical Care / ICU',
          descriptionText: buildLongDescription('ICU unit manager.'),
        }),
        createTestCandidate({
          identityHash: 'unrelated-mismatch',
          company: 'Quant Trading',
          title: 'Principal FPGA Engineer',
        }),
      ];

      const listings = await simulateListingsBatch(candidates, createTestContext(), {
        jevEvaluator: stubJev,
        llmCaller: vi.fn().mockResolvedValue(
          JSON.stringify({
            boardPlacementReason: 'Put on your board because your track record aligns.',
            atsScreenDiagnosis: {
              isVulnerable: true,
              missingKeywords: ['Infrastructure Hardware'],
              analogousBridges: ['Cloud -> Physical Hardware'],
              guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
            },
            tailoringPunchlist: [
              {
                id: 'p1',
                stepNumber: 1,
                title: 'Surface cluster scaling',
                description: 'Highlight scale.',
                suggestedContent: 'Directed cluster deployments.',
              },
              {
                id: 'p2',
                stepNumber: 2,
                title: 'Cite lead time wins',
                description: 'Show metrics.',
                suggestedContent: 'Cut provisioning by 38%.',
              },
            ],
          }),
        ),
      });

      expect(listings).toHaveLength(3);
      for (const listing of listings) {
        expect(listing.simulation).toBeDefined();
        const diag = listing.simulation!.atsScreenDiagnosis;
        expect(diag).toBeDefined();
        expect(typeof diag.isVulnerable).toBe('boolean');
        expect(Array.isArray(diag.missingKeywords)).toBe(true);
        expect(diag.guidance).toBe(ATS_TRUTH_GUARDRAIL_NOTICE);
      }
    });
  });

  describe('Phase 11: Fail-Closed Blast Radius for Auth & Contract Errors (T048 / AGY-294)', () => {
    const mockLlm = vi.fn().mockResolvedValue('{}');

    it('rethrows JevRequestError (401 / 404 / 422) from simulateApplication instead of silently degrading to heuristic_fallback', async () => {
      const candidate = createTestCandidate({
        identityHash: 'crusoe-staff-tpm',
        company: 'Crusoe',
        title: 'Staff Technical Program Manager',
      });

      for (const statusCode of [400, 401, 403, 404, 422]) {
        const failingJev: JevEvaluator = {
          evaluate: vi
            .fn()
            .mockRejectedValue(
              new JevRequestError(`TypeSafe AI Jev HTTP ${statusCode}`, statusCode),
            ),
        };

        await expect(
          simulateApplication(candidate, createTestContext(), {
            jevEvaluator: failingJev,
            llmCaller: mockLlm,
          }),
        ).rejects.toMatchObject({
          name: 'JevRequestError',
          statusCode,
        });
      }
    });

    it('aborts remaining workers and rethrows JevRequestError (401 / 404 / 422) from simulateListingsBatch', async () => {
      const candidates = [
        createTestCandidate({ identityHash: 'job-1', company: 'Co1', title: 'Staff TPM 1' }),
        createTestCandidate({ identityHash: 'job-2', company: 'Co2', title: 'Staff TPM 2' }),
      ];

      const authErrorJev: JevEvaluator = {
        evaluate: vi
          .fn()
          .mockRejectedValue(
            new JevRequestError('TypeSafe AI Jev HTTP 401: Invalid API key', 401),
          ),
      };

      await expect(
        simulateListingsBatch(candidates, createTestContext(), {
          jevEvaluator: authErrorJev,
          llmCaller: mockLlm,
        }),
      ).rejects.toMatchObject({
        name: 'JevRequestError',
        statusCode: 401,
      });
    });

    it('continues to isolate transient JevTimeoutError and HTTP 503 into heuristic_fallback in simulateListingsBatch', async () => {
      const candidates = [
        createTestCandidate({ identityHash: 'job-timeout', company: 'CoTimeout', title: 'Staff TPM' }),
      ];

      const transientErrorJev: JevEvaluator = {
        evaluate: vi
          .fn()
          .mockRejectedValue(new JevRequestError('TypeSafe AI Jev HTTP 503: Overloaded', 503)),
      };

      const listings = await simulateListingsBatch(candidates, createTestContext(), {
        jevEvaluator: transientErrorJev,
        llmCaller: mockLlm,
      });

      expect(listings).toHaveLength(1);
      expect(listings[0].simulation?.evaluationMode).toBe('heuristic_fallback');
      expect(listings[0].simulation?.needsResimulation).toBe(true);
    });
  });
});



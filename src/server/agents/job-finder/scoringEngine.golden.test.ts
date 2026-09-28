import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { evaluateListingCandidatesBatched } from './scoringEngine';
import { CandidateContextSnapshot, ListingCandidate } from './types';
import { JevEvaluator, JevEvaluationResult } from '../../lib/jev/jevEvaluator';

// Load candidate fixtures
const TPM_CONTEXT: CandidateContextSnapshot = JSON.parse(
  fs.readFileSync(
    path.resolve(__dirname, 'fixtures/nicholas-tpm-redacted.json'),
    'utf-8'
  )
);

const NURSE_CONTEXT: CandidateContextSnapshot = JSON.parse(
  fs.readFileSync(
    path.resolve(__dirname, 'fixtures/clinical-nurse-manager.json'),
    'utf-8'
  )
);

const ELECTRICIAN_CONTEXT: CandidateContextSnapshot = JSON.parse(
  fs.readFileSync(
    path.resolve(__dirname, 'fixtures/master-electrician.json'),
    'utf-8'
  )
);

// Load empirical spike artifact for golden verification
const SPIKE_ARTIFACT = JSON.parse(
  fs.readFileSync(
    path.resolve(process.cwd(), 'evals/artifacts/step2-universal-spike.json'),
    'utf-8'
  )
);

interface GoldenScenario {
  context: CandidateContextSnapshot;
  listings: {
    category: 'direct' | 'adjacent' | 'mismatch';
    candidate: ListingCandidate;
    expectedAnswers: any;
    expectedScore: number;
    expectedQualified: boolean;
  }[];
}

function buildScenarios(): Record<string, GoldenScenario> {
  const result: Record<string, GoldenScenario> = {};

  for (const cand of SPIKE_ARTIFACT.candidates) {
    let context: CandidateContextSnapshot;
    if (cand.label === 'candidate-real-tpm') {
      context = TPM_CONTEXT;
    } else if (cand.label === 'candidate-fictional-nurse') {
      context = NURSE_CONTEXT;
    } else {
      context = ELECTRICIAN_CONTEXT;
    }

    const listings = cand.listings.map((l: any) => {
      // Reconstruct listing candidate
      let publishedSalary: any;
      let location: any = { isRemote: true, arrangement: 'remote' };

      if (cand.label === 'candidate-real-tpm') {
        if (l.category === 'direct') {
          publishedSalary = { raw: '$200,000 - $240,000', min: 200000, max: 240000, currency: 'USD' };
          location = { isRemote: true, arrangement: 'remote' };
        } else if (l.category === 'adjacent') {
          publishedSalary = { raw: '$185,000 - $215,000', min: 185000, max: 215000, currency: 'USD' };
          location = { isRemote: false, arrangement: 'hybrid', city: 'Austin', state: 'TX' };
        } else {
          publishedSalary = { raw: '$120,000', min: 120000, max: 120000, currency: 'USD' };
          location = { isRemote: false, arrangement: 'onsite', city: 'Denver', state: 'CO' };
        }
      } else if (cand.label === 'candidate-fictional-nurse') {
        if (l.category === 'direct') {
          publishedSalary = { raw: '$165,000 - $185,000', min: 165000, max: 185000, currency: 'USD' };
          location = { isRemote: false, arrangement: 'onsite', city: 'San Francisco', state: 'CA' };
        } else if (l.category === 'adjacent') {
          publishedSalary = { raw: '$145,000 - $165,000', min: 145000, max: 165000, currency: 'USD' };
          location = { isRemote: false, arrangement: 'hybrid', city: 'Sacramento', state: 'CA' };
        } else {
          publishedSalary = { raw: '$110,000', min: 110000, max: 110000, currency: 'USD' };
          location = { isRemote: false, arrangement: 'onsite', city: 'Chicago', state: 'IL' };
        }
      } else {
        // Electrician
        if (l.category === 'direct') {
          publishedSalary = { raw: '$155,000 - $180,000', min: 155000, max: 180000, currency: 'USD' };
          location = { isRemote: false, arrangement: 'onsite', city: 'San Jose', state: 'CA' };
        } else if (l.category === 'adjacent') {
          publishedSalary = { raw: '$140,000 - $165,000', min: 140000, max: 165000, currency: 'USD' };
          location = { isRemote: false, arrangement: 'onsite', city: 'Sacramento', state: 'CA' };
        } else {
          publishedSalary = { raw: '$100,000', min: 100000, max: 100000, currency: 'USD' };
          location = { isRemote: false, arrangement: 'onsite', city: 'New York', state: 'NY' };
        }
      }

      return {
        category: l.category,
        candidate: {
          title: l.jobTitle,
          company: l.company,
          url: `https://jobs.example.com/${l.company.toLowerCase().replace(/\s+/g, '-')}`,
          retrievedAt: new Date().toISOString(),
          publishedAt: new Date().toISOString(),
          location,
          publishedSalary,
          descriptionText: `${l.jobTitle} at ${l.company}`,
          source: { type: 'DIRECT_ATS' as const, sourcePlatform: 'greenhouse' },
        },
        expectedAnswers: l.answers,
        expectedScore: l.composite,
        expectedQualified: l.isQualified,
      };
    });

    result[cand.label] = { context, listings };
  }

  return result;
}

const mockLlmCaller = vi.fn().mockResolvedValue(
  JSON.stringify({
    evaluations: [
      {
        listingIndex: 0,
        companyMarketContext: { category: 'Industry', fundingContext: 'Public', hiringSignal: 'Active' },
        advisorTake: ['Strong direct alignment.', 'High market compensation.'],
      },
      {
        listingIndex: 1,
        companyMarketContext: { category: 'Industry', fundingContext: 'Growth', hiringSignal: 'Active' },
        advisorTake: ['Defensible adjacent domain expansion.', 'Transferable foundational leadership.'],
      },
      {
        listingIndex: 2,
        companyMarketContext: { category: 'Industry', fundingContext: 'Established', hiringSignal: 'Active' },
        advisorTake: ['Mismatched functional discipline.', 'Fundamentally distinct core requirements.'],
      },
    ],
  })
);

describe('ScoringEngine Golden Regression Suite (Hermetic Cross-Domain Verification)', () => {
  const scenarios = buildScenarios();

  it('Context 1 (Staff TPM): maintains monotonicity and rescues adjacent candidate via OR-gate', async () => {
    const tpmData = scenarios['candidate-real-tpm'];
    expect(tpmData).toBeDefined();

    const candidates = tpmData.listings.map((l) => l.candidate);
    const mockJevEvaluator: JevEvaluator = {
      evaluateListing: vi.fn(),
      evaluateListingsBatched: vi.fn().mockResolvedValue(
        tpmData.listings.map((l) => ({
          status: 'SCORED_JEV' as const,
          answers: l.expectedAnswers,
          latencyMs: 80,
        }))
      ),
    };

    const results = await evaluateListingCandidatesBatched(
      tpmData.context,
      candidates,
      mockLlmCaller,
      mockJevEvaluator
    );

    expect(results).toHaveLength(3);

    const [direct, adjacent, mismatch] = results;

    // 1. Strict Monotonicity: Direct > Adjacent > Mismatch
    expect(direct.scoringDetails.compositeScore).toBeGreaterThan(adjacent.scoringDetails.compositeScore);
    expect(adjacent.scoringDetails.compositeScore).toBeGreaterThan(mismatch.scoringDetails.compositeScore);

    // 2. Direct Match Verification (Staff TPM -> Cloud Infrastructure TPM)
    expect(direct.scoringDetails.compositeScore).toBeGreaterThanOrEqual(90);
    expect(direct.scoringDetails.isQualified).toBe(true);
    expect(direct.scoringDetails.jev?.defensibility).toBe('exceptional_direct_hire');
    expect(direct.presentationStatus).toBe('PENDING_PRESENTATION');
    expect(direct.scoringDetails.scoringStatus).toBe('SCORED_JEV');

    // 3. Adjacent Match Verification (Staff TPM -> Data Infrastructure TPM)
    // Lands < 70, but qualifies via native verdict (defensible_adjacent_hire)
    expect(adjacent.scoringDetails.compositeScore).toBeLessThan(70);
    expect(adjacent.scoringDetails.compositeScore).toBeGreaterThanOrEqual(55);
    expect(adjacent.scoringDetails.isQualified).toBe(true);
    expect(adjacent.scoringDetails.jev?.defensibility).toBe('defensible_adjacent_hire');
    expect(adjacent.presentationStatus).toBe('PENDING_PRESENTATION');
    expect(adjacent.scoringDetails.scoringStatus).toBe('SCORED_JEV');

    // 4. Mismatch Verification (Staff TPM -> SaaS Account Executive)
    expect(mismatch.scoringDetails.compositeScore).toBeLessThanOrEqual(30);
    expect(mismatch.scoringDetails.isQualified).toBe(false);
    expect(mismatch.scoringDetails.jev?.defensibility).toBe('indefensible_mismatch');
    expect(mismatch.presentationStatus).toBe('DISMISSED');
    expect((mismatch as any).stage).toBeUndefined(); // Dropped from persistence
    expect(mismatch.scoringDetails.scoringStatus).toBe('SCORED_JEV');
  });

  it('Context 2 (Clinical Nurse Manager): maintains monotonicity across non-technical healthcare domain', async () => {
    const nurseData = scenarios['candidate-fictional-nurse'];
    expect(nurseData).toBeDefined();

    const candidates = nurseData.listings.map((l) => l.candidate);
    const mockJevEvaluator: JevEvaluator = {
      evaluateListing: vi.fn(),
      evaluateListingsBatched: vi.fn().mockResolvedValue(
        nurseData.listings.map((l) => ({
          status: 'SCORED_JEV' as const,
          answers: l.expectedAnswers,
          latencyMs: 75,
        }))
      ),
    };

    const results = await evaluateListingCandidatesBatched(
      nurseData.context,
      candidates,
      mockLlmCaller,
      mockJevEvaluator
    );

    expect(results).toHaveLength(3);

    const [direct, adjacent, mismatch] = results;

    // 1. Strict Monotonicity: Direct > Adjacent > Mismatch
    expect(direct.scoringDetails.compositeScore).toBeGreaterThan(adjacent.scoringDetails.compositeScore);
    expect(adjacent.scoringDetails.compositeScore).toBeGreaterThan(mismatch.scoringDetails.compositeScore);

    // 2. Direct Match Verification (Charge Nurse -> Patient Flow Coordinator)
    expect(direct.scoringDetails.compositeScore).toBeGreaterThanOrEqual(90);
    expect(direct.scoringDetails.isQualified).toBe(true);
    expect(direct.presentationStatus).toBe('PENDING_PRESENTATION');

    // 3. Adjacent Match Verification (Charge Nurse -> Medical Device Specialist)
    // Lands < 70 (observed 58 in spike), rescued via OR-gate
    expect(adjacent.scoringDetails.compositeScore).toBeLessThan(70);
    expect(adjacent.scoringDetails.compositeScore).toBeGreaterThanOrEqual(50);
    expect(adjacent.scoringDetails.isQualified).toBe(true);
    expect(adjacent.presentationStatus).toBe('PENDING_PRESENTATION');

    // 4. Mismatch Verification (Charge Nurse -> Preclinical Toxicologist)
    expect(mismatch.scoringDetails.compositeScore).toBeLessThanOrEqual(30);
    expect(mismatch.scoringDetails.isQualified).toBe(false);
    expect(mismatch.presentationStatus).toBe('DISMISSED');
    expect((mismatch as any).stage).toBeUndefined();
  });

  it('Context 3 (Master Electrician): maintains monotonicity across skilled trades industrial domain', async () => {
    const elecData = scenarios['candidate-fictional-electrician'];
    expect(elecData).toBeDefined();

    const candidates = elecData.listings.map((l) => l.candidate);
    const mockJevEvaluator: JevEvaluator = {
      evaluateListing: vi.fn(),
      evaluateListingsBatched: vi.fn().mockResolvedValue(
        elecData.listings.map((l) => ({
          status: 'SCORED_JEV' as const,
          answers: l.expectedAnswers,
          latencyMs: 90,
        }))
      ),
    };

    const results = await evaluateListingCandidatesBatched(
      elecData.context,
      candidates,
      mockLlmCaller,
      mockJevEvaluator
    );

    expect(results).toHaveLength(3);

    const [direct, adjacent, mismatch] = results;

    // 1. Strict Monotonicity: Direct > Adjacent > Mismatch
    expect(direct.scoringDetails.compositeScore).toBeGreaterThan(adjacent.scoringDetails.compositeScore);
    expect(adjacent.scoringDetails.compositeScore).toBeGreaterThan(mismatch.scoringDetails.compositeScore);

    // 2. Direct Match Verification (Master Electrician -> Electrical Superintendent)
    expect(direct.scoringDetails.compositeScore).toBeGreaterThanOrEqual(90);
    expect(direct.scoringDetails.isQualified).toBe(true);
    expect(direct.presentationStatus).toBe('PENDING_PRESENTATION');

    // 3. Adjacent Match Verification (Master Electrician -> Critical Facilities Operations Lead)
    // In trades, exceptional adjacent lands at 72 (satisfies both score >= 70 and OR-gate)
    expect(adjacent.scoringDetails.compositeScore).toBeGreaterThanOrEqual(70);
    expect(adjacent.scoringDetails.isQualified).toBe(true);
    expect(adjacent.presentationStatus).toBe('PENDING_PRESENTATION');

    // 4. Mismatch Verification (Master Electrician -> Quant Trading Analyst)
    expect(mismatch.scoringDetails.compositeScore).toBeLessThanOrEqual(30);
    expect(mismatch.scoringDetails.isQualified).toBe(false);
    expect(mismatch.presentationStatus).toBe('DISMISSED');
    expect((mismatch as any).stage).toBeUndefined();
  });
});

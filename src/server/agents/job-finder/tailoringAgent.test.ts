import { describe, it, expect, vi } from 'vitest';
import {
  ATS_TRUTH_GUARDRAIL_NOTICE,
  DEFAULT_TAILORING_MAX_CONCURRENCY,
  synthesizeJobTailoring,
  synthesizeTailoringBatch,
  buildDeterministicTailoringOutput,
  candidateCorpusContainsTerm,
  type TailoringInput,
} from './tailoringAgent';
import {
  extractVerifiedCandidateFacts,
  buildSystem2TailoringPrompt,
} from './prompts';
import type { CandidateContextSnapshot, ListingCandidate } from './types';

function createMockContext(): CandidateContextSnapshot {
  return {
    candidateId: 'cand-tailor-test-01',
    snapshotTimestamp: '2026-10-17T09:00:00.000Z',
    searchBrief: {
      schemaVersion: 2,
      targetJobs: {
        exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }],
      },
      skillsAndTools: {
        wantsToWorkWith: [
          { text: 'TypeScript', provenance: 'user' },
          { text: 'Go', provenance: 'user' },
          { text: 'Kafka', provenance: 'user' },
        ],
      },
      location: {
        mustHave: [{ text: 'Remote', provenance: 'user' }],
      },
    } as any,
    careerMemories: [
      {
        id: 'mem-1',
        memory: 'Architected event-driven streaming pipeline at CloudSync handling 1.2M events/sec with Go and Kafka.',
        sentiment: 'positive',
        confidence: 0.96,
      },
      {
        id: 'mem-2',
        memory: 'Led platform reliability initiative at FinCore cutting deployment rollback rate by 65%.',
        sentiment: 'positive',
        confidence: 0.92,
      },
    ],
    resume: {
      role: 'Senior Platform Engineer',
      company: 'CloudSync',
      period: '2022 - 2026',
      bullets: [
        'Scaled event ingestion using Go and Kafka to 1.2M events/sec across 3 regions.',
        'Reduced deployment rollback rate by 65% at FinCore through automated canary analysis.',
      ],
    },
    statusFlags: {
      searchBrief: 'present',
      memories: 'present',
      resume: 'present',
    },
  };
}

function createTailoringInput(
  index: number,
  verdict: TailoringInput['verdict'] = 'stretch',
): TailoringInput {
  const candidate: ListingCandidate = {
    identityHash: `job-hash-${index}`,
    title: `Staff Streaming Platform Engineer #${index}`,
    normalizedTitle: 'staff streaming platform engineer',
    company: `StreamCorp-${index}`,
    url: `https://boards.greenhouse.io/streamcorp/jobs/${index}`,
    canonicalUrl: `https://boards.greenhouse.io/streamcorp/jobs/${index}`,
    location: { isRemote: true, arrangement: 'remote' },
    level: 'staff',
    publishedAt: new Date().toISOString(),
    retrievedAt: new Date().toISOString(),
    descriptionText:
      'StreamCorp is hiring a Staff Streaming Platform Engineer with deep expertise in Java, Apache Flink, and distributed event streaming at scale.',
    source: {
      type: 'DIRECT_ATS',
      atsProvider: 'greenhouse',
      sourcePlatform: 'greenhouse',
    },
  };

  return {
    jobId: `job-hash-${index}`,
    candidate,
    context: createMockContext(),
    verdict,
    substantiveScore: verdict === 'mismatch' ? 15 : verdict === 'stretch' ? 58 : 85,
    functionalDepthLevel: verdict === 'mismatch' ? 0 : 3,
    defensibility:
      verdict === 'mismatch'
        ? 'indefensible_mismatch'
        : verdict === 'stretch'
          ? 'moderate_stretch_hire'
          : 'exceptional_direct_hire',
    gapType:
      verdict === 'mismatch'
        ? 'unbridgeable_deficit'
        : verdict === 'stretch'
          ? 'terminology_or_tooling_only'
          : 'direct_fit_minimal_gap',
    atsVulnerabilityNoul: 0.78,
  };
}

describe('System 2 Generative Tailoring Agent (T018 / US2 / AGY-256)', () => {
  it('enforces bounded concurrency (maxConcurrency = 5) via Promise.allSettled and completes a batch within <3000ms', async () => {
    expect(DEFAULT_TAILORING_MAX_CONCURRENCY).toBe(5);

    let inFlight = 0;
    let peakInFlight = 0;

    const delayedLlmCaller = vi.fn().mockImplementation(async () => {
      inFlight++;
      peakInFlight = Math.max(peakInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 60));
      inFlight--;
      return JSON.stringify({
        boardPlacementReason:
          'Put on your board because your profile fits, but your current CV does not make a strong case for this role.',
        atsScreenDiagnosis: {
          isVulnerable: true,
          missingKeywords: ['Apache Flink', 'Java'],
          analogousBridges: ['Go & Kafka (1.2M events/sec at CloudSync) -> Java & Apache Flink'],
          guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
        },
        tailoringPunchlist: [
          {
            id: 'step-1',
            stepNumber: 1,
            title: 'Bridge CloudSync Go/Kafka streaming to Flink architecture',
            description: 'Frame your 1.2M events/sec pipeline at CloudSync around stateful stream processing.',
            suggestedContent:
              'Architected stateful event-streaming pipelines at CloudSync processing 1.2M events/sec.',
          },
          {
            id: 'step-2',
            stepNumber: 2,
            title: 'Lead with FinCore deployment reliability metrics',
            description: 'Highlight the 65% rollback reduction from automated canary analysis.',
            suggestedContent:
              'Spearheaded automated canary analysis at FinCore, cutting production rollbacks by 65%.',
          },
        ],
      });
    });

    // 12 qualifying inputs -> at maxConcurrency = 5 and 60ms each, takes ~3 waves (~180ms << 3000ms)
    const inputs = Array.from({ length: 12 }, (_, idx) => createTailoringInput(idx + 1, 'stretch'));

    const startMs = Date.now();
    const results = await synthesizeTailoringBatch(inputs, {
      maxConcurrency: 5,
      llmCaller: delayedLlmCaller,
    });
    const elapsedMs = Date.now() - startMs;

    expect(results.size).toBe(12);
    expect(peakInFlight).toBeLessThanOrEqual(5);
    expect(peakInFlight).toBeGreaterThanOrEqual(2);
    expect(elapsedMs).toBeLessThan(3000);
    expect(delayedLlmCaller).toHaveBeenCalledTimes(12);
  });

  it('forwards explicit primary and fallback model options to the LLM caller', async () => {
    const llmSpy = vi.fn().mockResolvedValue(
      JSON.stringify({
        boardPlacementReason:
          'Put on your board because your profile fits, but your current CV does not make a strong case for this role.',
        atsScreenDiagnosis: {
          isVulnerable: true,
          missingKeywords: ['Apache Flink'],
          analogousBridges: ['Kafka -> Apache Flink'],
          guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
        },
        tailoringPunchlist: [
          {
            id: 'step-1',
            stepNumber: 1,
            title: 'Reframe CloudSync streaming throughput in summary',
            description: 'Place 1.2M events/sec Kafka throughput in top summary.',
            suggestedContent: 'Senior Platform Engineer scaling event streaming to 1.2M events/sec at CloudSync.',
          },
          {
            id: 'step-2',
            stepNumber: 2,
            title: 'Surface FinCore canary reliability win',
            description: 'Add 65% rollback reduction metric to experience lead bullet.',
            suggestedContent: 'Reduced production rollbacks by 65% at FinCore via automated canary pipelines.',
          },
        ],
      }),
    );

    const input = createTailoringInput(1, 'stretch');
    const output = await synthesizeJobTailoring(input, {
      llmCaller: llmSpy,
      primaryModel: 'oc-test-primary',
      fallbackModel: 'oc-test-fallback',
    });

    expect(output.skippedSystem2).toBe(false);
    expect(output.boardPlacementReason).toContain(
      'Put on your board because your profile fits, but your current CV does not make a strong case for this role',
    );
    expect(output.atsScreenDiagnosis.guidance).toContain(ATS_TRUTH_GUARDRAIL_NOTICE);
    expect(output.tailoringPunchlist.length).toBeGreaterThanOrEqual(2);

    expect(llmSpy).toHaveBeenCalledTimes(1);
    const [, llmConfig] = llmSpy.mock.calls[0];
    expect(llmConfig.primaryModel).toBe('oc-test-primary');
    expect(llmConfig.fallbackModel).toBe('oc-test-fallback');
    expect(llmConfig.maxOutputTokens).toBe(8192);
  });

  it('bypasses System 2 LLM completely for mismatch verdicts and returns tailoringPunchlist: []', async () => {
    const llmSpy = vi.fn();
    const mismatchInput = createTailoringInput(99, 'mismatch');

    const output = await synthesizeJobTailoring(mismatchInput, { llmCaller: llmSpy });

    expect(llmSpy).not.toHaveBeenCalled();
    expect(output.skippedSystem2).toBe(true);
    expect(output.tailoringPunchlist).toEqual([]);
    expect(output.boardPlacementReason.length).toBeGreaterThan(10);
    expect(output.atsScreenDiagnosis.guidance).toBe(ATS_TRUTH_GUARDRAIL_NOTICE);
  });

  it('isolates individual LLM failures via Promise.allSettled without failing the rest of the batch', async () => {
    let callCount = 0;
    const flakyLlmCaller = vi.fn().mockImplementation(async () => {
      callCount++;
      if (callCount === 2) {
        throw new Error('Transient OpenCode 503 error on item 2');
      }
      return JSON.stringify({
        boardPlacementReason:
          'Put on your board because your core engineering depth transfers directly to this team.',
        atsScreenDiagnosis: {
          isVulnerable: false,
          missingKeywords: [],
          analogousBridges: [],
          guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
        },
        tailoringPunchlist: [
          {
            id: 'step-1',
            stepNumber: 1,
            title: 'Highlight CloudSync 1.2M events/sec architecture',
            description: 'Lead with verified CloudSync throughput.',
          },
          {
            id: 'step-2',
            stepNumber: 2,
            title: 'Cite FinCore 65% rollback reduction',
            description: 'Demonstrate platform reliability impact at FinCore.',
          },
        ],
      });
    });

    const inputs = [
      createTailoringInput(1, 'adjacent_match'),
      createTailoringInput(2, 'stretch'),
      createTailoringInput(3, 'direct_match'),
      createTailoringInput(4, 'mismatch'),
    ];

    const batchResults = await synthesizeTailoringBatch(inputs, {
      llmCaller: flakyLlmCaller,
    });

    expect(batchResults.size).toBe(4);
    // Only the 3 qualifying jobs invoke the LLM; mismatch bypasses System 2
    expect(flakyLlmCaller).toHaveBeenCalledTimes(3);
    // Item 2 gracefully degrades to deterministic synthesis with >= 2 verified punchlist items
    const item2 = batchResults.get('job-hash-2')!;
    expect(item2.boardPlacementReason.length).toBeGreaterThan(10);
    expect(item2.tailoringPunchlist.length).toBeGreaterThanOrEqual(2);
    // Item 4 is mismatch with empty punchlist
    const item4 = batchResults.get('job-hash-4')!;
    expect(item4.tailoringPunchlist).toEqual([]);
  });

  describe('Phase 5 US3: ATS Keyword Screen Reality Check & Vulnerability Diagnosis (T022 / AGY-260)', () => {
    it('maps Jev ats_keyword_vulnerability noul threshold: >= 0.5 is vulnerable, < 0.5 is not vulnerable (when no missing keywords)', async () => {
      const llmCaller = vi.fn().mockImplementation(async () =>
        JSON.stringify({
          boardPlacementReason: 'Put on your board because your track record directly matches.',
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
              title: 'Highlight CloudSync throughput',
              description: 'Demonstrate scale.',
              suggestedContent: 'Led distributed compute scaling.',
            },
            {
              id: 'p2',
              stepNumber: 2,
              title: 'Highlight FinCore canary wins',
              description: 'Demonstrate reliability.',
              suggestedContent: 'Cut rollbacks by 65%.',
            },
          ],
        }),
      );

      // Boundary test at 0.50
      const vulnerableInput = createTailoringInput(1, 'direct_match');
      vulnerableInput.atsVulnerabilityNoul = 0.5;
      const vulnerableOutput = await synthesizeJobTailoring(vulnerableInput, { llmCaller });
      expect(vulnerableOutput.atsScreenDiagnosis.isVulnerable).toBe(true);

      // High noul: 0.85
      const highNoulInput = createTailoringInput(2, 'stretch');
      highNoulInput.atsVulnerabilityNoul = 0.85;
      const highNoulOutput = await synthesizeJobTailoring(highNoulInput, { llmCaller });
      expect(highNoulOutput.atsScreenDiagnosis.isVulnerable).toBe(true);

      // Boundary test at 0.49 (below threshold, empty missing keywords)
      const safeBoundaryInput = createTailoringInput(3, 'direct_match');
      safeBoundaryInput.atsVulnerabilityNoul = 0.49;
      const safeBoundaryOutput = await synthesizeJobTailoring(safeBoundaryInput, { llmCaller });
      expect(safeBoundaryOutput.atsScreenDiagnosis.isVulnerable).toBe(false);

      // Low noul: 0.12 (Nurse Manager fixture level)
      const lowNoulInput = createTailoringInput(4, 'direct_match');
      lowNoulInput.atsVulnerabilityNoul = 0.12;
      const lowNoulOutput = await synthesizeJobTailoring(lowNoulInput, { llmCaller });
      expect(lowNoulOutput.atsScreenDiagnosis.isVulnerable).toBe(false);
    });

    it('flags isVulnerable = true when noul < 0.5 but screening keywords are missing from candidate CV', async () => {
      const llmCaller = vi.fn().mockResolvedValue(
        JSON.stringify({
          boardPlacementReason: 'Put on your board because your profile fits well.',
          atsScreenDiagnosis: {
            isVulnerable: true,
            missingKeywords: ['Apache Flink', 'Java', 'DynamoDB'],
            analogousBridges: ['Go & Kafka -> Java & Flink (distributed event streaming)'],
            guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
          },
          tailoringPunchlist: [
            {
              id: 'p1',
              stepNumber: 1,
              title: 'Bridge Kafka to Flink',
              description: 'Detail stream processing.',
              suggestedContent: 'Engineered 1.2M events/sec pipelines.',
            },
            {
              id: 'p2',
              stepNumber: 2,
              title: 'Surface Canary deployment impact',
              description: 'Cite 65% rollback reduction.',
              suggestedContent: 'Reduced rollbacks by 65%.',
            },
          ],
        }),
      );

      const input = createTailoringInput(10, 'adjacent_match');
      input.atsVulnerabilityNoul = 0.32; // below 0.5, but has missing keywords

      const output = await synthesizeJobTailoring(input, { llmCaller });
      expect(output.atsScreenDiagnosis.isVulnerable).toBe(true);
      expect(output.atsScreenDiagnosis.missingKeywords).toEqual(['Apache Flink', 'Java', 'DynamoDB']);
      expect(output.atsScreenDiagnosis.analogousBridges).toContain(
        'Go & Kafka -> Java & Flink (distributed event streaming)',
      );
    });

    it('enforces the exact verbatim ATS truth guardrail notice and sanitizes altered guidance strings', async () => {
      const llmWithAlteredGuidance = vi.fn().mockResolvedValue(
        JSON.stringify({
          boardPlacementReason: 'Put on your board because your track record aligns.',
          atsScreenDiagnosis: {
            isVulnerable: true,
            missingKeywords: ['Rust'],
            analogousBridges: ['C++ -> Rust'],
            guidance: 'You should add these keywords even if you only studied them once.', // Non-compliant guidance
          },
          tailoringPunchlist: [
            {
              id: 'p1',
              stepNumber: 1,
              title: 'Add Rust to headline',
              description: 'Mention systems programming.',
              suggestedContent: 'Systems programmer.',
            },
            {
              id: 'p2',
              stepNumber: 2,
              title: 'Cite reliability metrics',
              description: '65% rollback drop.',
              suggestedContent: 'Cut rollbacks by 65%.',
            },
          ],
        }),
      );

      const input = createTailoringInput(11, 'stretch');
      input.atsVulnerabilityNoul = 0.7;

      const output = await synthesizeJobTailoring(input, { llmCaller: llmWithAlteredGuidance });
      // MUST strictly enforce the exact verbatim truth guardrail notice
      expect(output.atsScreenDiagnosis.guidance).toBe(ATS_TRUTH_GUARDRAIL_NOTICE);
    });

    it('synthesizes missing keywords and strictly suppresses analogous bridges for mismatch listings (Finding #5)', async () => {
      const mismatchInput = createTailoringInput(12, 'mismatch');
      mismatchInput.jobId = 'mismatch-job-12';
      mismatchInput.candidate.title = 'Senior Streaming Platform Engineer';
      mismatchInput.candidate.company = 'StreamScale';
      mismatchInput.candidate.descriptionText =
        'StreamScale requires experience with Apache Flink, Java, and AWS Kinesis for real-time analytics.';
      mismatchInput.atsVulnerabilityNoul = 0.92;

      const output = await synthesizeJobTailoring(mismatchInput);
      expect(output.skippedSystem2).toBe(true);
      expect(output.atsScreenDiagnosis.isVulnerable).toBe(true);
      expect(output.atsScreenDiagnosis.missingKeywords.length).toBeGreaterThan(0);
      expect(output.atsScreenDiagnosis.analogousBridges).toEqual([]); // Finding #5: Mismatch must NEVER emit bridges!
      expect(output.atsScreenDiagnosis.guidance).toBe(ATS_TRUTH_GUARDRAIL_NOTICE);

      const fallbackOutput = buildDeterministicTailoringOutput(mismatchInput);
      expect(fallbackOutput.atsScreenDiagnosis.analogousBridges).toEqual([]);
    });

    it('enforces word-boundary matching so substrings do not falsely suppress or match keywords (Findings #1 & #3)', () => {
      const corpus = 'Experienced professional with deep background in JavaScript, corporate governance, and sorting algorithms following legal laws.';
      
      // Word boundary: java vs javascript
      expect(candidateCorpusContainsTerm(corpus, 'Java')).toBe(false);
      expect(candidateCorpusContainsTerm(corpus, 'JavaScript')).toBe(true);

      // Word boundary: go vs governance / algorithms
      expect(candidateCorpusContainsTerm(corpus, 'Go')).toBe(false);
      expect(candidateCorpusContainsTerm(corpus, 'governance')).toBe(true);
      expect(candidateCorpusContainsTerm(corpus, 'algorithms')).toBe(true);

      // Word boundary: aws vs laws / flaws
      expect(candidateCorpusContainsTerm(corpus, 'AWS')).toBe(false);
      expect(candidateCorpusContainsTerm(corpus, 'laws')).toBe(true);
    });

    it('extracts non-tech keywords without filler stopwords and strictly suppresses unearned bridges (Findings #1, Defect A & B)', async () => {
      const nurseCandidate = createTailoringInput(15, 'adjacent_match');
      nurseCandidate.candidate.title = 'Nurse Manager, Critical Care / ICU';
      nurseCandidate.candidate.company = 'Metro Health';
      // JD contains authentic requirements, potential collision targets (data center, Flink, Java), and filler phrases
      nurseCandidate.candidate.descriptionText =
        'We are looking for a candidate with 5+ years experience. Requirements: BSN or MSN, active RN license, ACLS certification. Experience with data center deployments, Apache Flink, and Java telemetry systems. 5+ years of acute care nursing and clinical leadership. Proven experience with staffing and quality improvement.';
      
      // Candidate resume mentions "go-kart" and "hospital infrastructure", which previously triggered false Go & Cloud bridges
      nurseCandidate.context = {
        ...nurseCandidate.context,
        resume: {
          role: 'Registered Nurse',
          company: 'County Hospital',
          period: '2020-2025',
          bullets: [
            'Coached go-kart racing teams during community outreach.',
            'Coordinated hospital infrastructure renovations across ICU wards.',
            'Participated in unit governance committees to evaluate patient triage algorithms.',
            'Complied with healthcare laws and patient safety standards.',
          ],
        },
      };

      const output = await synthesizeJobTailoring(nurseCandidate, {
        llmCaller: vi.fn().mockImplementation(async () => {
          throw new Error('LLM offline, use deterministic fallback');
        }),
      });

      // Defect A: Filler phrases like "We are", "looking for", "5+ years", "years experience" must NEVER be in missing keywords
      const missingLower = output.atsScreenDiagnosis.missingKeywords.map((k) => k.toLowerCase());
      expect(missingLower).not.toContain('we are');
      expect(missingLower).not.toContain('looking for');
      expect(missingLower).not.toContain('5+ years');
      expect(missingLower).not.toContain('years experience');
      expect(missingLower.every((k) => !k.includes('we are') && !k.includes('looking for'))).toBe(true);

      // Authentic missing credentials must be extracted exactly, in order of appearance
      expect(output.atsScreenDiagnosis.missingKeywords).toEqual(['BSN', 'MSN', 'RN', 'ACLS']);

      // Finding #1 & Defect B: Must NOT assert Go/Kafka or Cloud Infrastructure bridges on a nurse despite "go-kart" and "infrastructure" in CV!
      expect(output.atsScreenDiagnosis.analogousBridges).toEqual([]);
    });

    it('excludes aspirational searchBrief wantsToWorkWith from verified skills (Finding #4)', () => {
      const context = createTailoringInput(16, 'direct_match').context;
      // Candidate aspires to work with Flink and Rust, but has never used them
      context.searchBrief = {
        ...context.searchBrief,
        skillsAndTools: {
          wantsToWorkWith: [
            { text: 'Apache Flink', provenance: 'user' },
            { text: 'Rust', provenance: 'user' },
          ],
          exclusions: [],
        },
      } as any;
      (context.resume as any).skills = ['TypeScript', 'Node.js'];

      const facts = extractVerifiedCandidateFacts(context);
      expect(facts.verifiedSkills).toEqual(['TypeScript', 'Node.js']);
      expect(facts.verifiedSkills).not.toContain('Apache Flink');
      expect(facts.verifiedSkills).not.toContain('Rust');
    });

    it('uses domain-neutral examples in buildSystem2TailoringPrompt without priming software keywords (Finding #2)', () => {
      const input = createTailoringInput(17, 'stretch');
      const prompt = buildSystem2TailoringPrompt({
        jobId: input.jobId,
        candidate: input.candidate,
        context: input.context,
        verdict: input.verdict,
        substantiveScore: input.substantiveScore,
        functionalDepthLevel: input.functionalDepthLevel,
        defensibility: input.defensibility,
        gapType: input.gapType,
        atsVulnerabilityNoul: input.atsVulnerabilityNoul,
      });

      // Prompt must not prime Apache Flink, Java, or Go/Kafka in required response skeleton
      expect(prompt).not.toContain('"missingKeywords": ["Apache Flink", "Java"]');
      expect(prompt).not.toContain('"analogousBridges": ["Go & Kafka -> Java & Flink');
      expect(prompt).toContain('"missingKeywords": []');
      expect(prompt).toContain('"analogousBridges": []');
    });

    describe('Phase 6 US4: Interactive Tailoring Punchlist (T025 / AGY-263)', () => {
      it('generates >=2 verified-fact punchlist cards for qualifying roles citing verified profile memories', async () => {
        const mockLlm = vi.fn().mockResolvedValue(
          JSON.stringify({
            boardPlacementReason: 'Put on your board because your distributed streaming experience fits.',
            atsScreenDiagnosis: {
              isVulnerable: false,
              missingKeywords: [],
              analogousBridges: [],
              guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
            },
            tailoringPunchlist: [
              {
                id: 'punch-1',
                stepNumber: 1,
                title: 'Anchor summary in CloudSync streaming scale',
                description: 'Highlight real-time throughput metrics from CloudSync in your headline.',
                suggestedContent: 'Senior Platform Engineer with track record scaling event-driven streaming to 1.2M events/sec at CloudSync.',
              },
              {
                id: 'punch-2',
                stepNumber: 2,
                title: 'Lead with FinCore reliability impact',
                description: 'Showcase automated canary deployment achievements from FinCore.',
                suggestedContent: 'Cut deployment rollback rate by 65% at FinCore through automated canary analysis.',
              },
            ],
          }),
        );

        const input = createTailoringInput(20, 'direct_match');
        const output = await synthesizeJobTailoring(input, { llmCaller: mockLlm });

        expect(output.tailoringPunchlist.length).toBeGreaterThanOrEqual(2);
        for (const item of output.tailoringPunchlist) {
          expect(item.id).toBeTruthy();
          expect(item.stepNumber).toBeGreaterThanOrEqual(1);
          expect(item.title).toBeTruthy();
          expect(item.description).toBeTruthy();
          expect(item.suggestedContent).toBeTruthy();
        }

        // Grounding checks: verified companies and metrics must be cited
        const contentCorpus = output.tailoringPunchlist
          .map((item) => `${item.title} ${item.description} ${item.suggestedContent}`)
          .join(' ');
        expect(contentCorpus).toContain('CloudSync');
        expect(contentCorpus).toContain('FinCore');
        expect(contentCorpus).toContain('1.2M events/sec');
        expect(contentCorpus).toContain('65%');

        // Zero hallucination: fictitious companies, degrees, or metrics must NOT appear
        expect(contentCorpus).not.toContain('Google');
        expect(contentCorpus).not.toContain('Netflix');
        expect(contentCorpus).not.toContain('PhD');
        expect(contentCorpus).not.toContain('99.999%');
      });

      it('strictly returns empty tailoringPunchlist for mismatch listings (FR-011, FR-014)', async () => {
        const mismatchInput = createTailoringInput(21, 'mismatch');
        const output = await synthesizeJobTailoring(mismatchInput);

        expect(output.skippedSystem2).toBe(true);
        expect(output.tailoringPunchlist).toEqual([]);
      });

      it('produces >=2 verified-fact cards in deterministic fallback when LLM fails or is offline', async () => {
        const input = createTailoringInput(22, 'adjacent_match');
        const failingLlm = vi.fn().mockRejectedValue(new Error('LLM rate limit'));

        const output = await synthesizeJobTailoring(input, { llmCaller: failingLlm });

        expect(output.tailoringPunchlist.length).toBeGreaterThanOrEqual(2);
        const card1 = output.tailoringPunchlist[0];
        const card2 = output.tailoringPunchlist[1];

        expect(card1.stepNumber).toBe(1);
        expect(card2.stepNumber).toBe(2);
        expect(card1.suggestedContent).toBeTruthy();
        expect(card2.suggestedContent).toBeTruthy();

        // Must cite verified primaryCompany and facts
        expect(card1.suggestedContent).toContain('CloudSync');
        expect(card1.description).toContain('CloudSync');
      });

      it('rejects LLM responses with fewer than 2 punchlist cards and falls back to deterministic cards', async () => {
        const incompleteLlm = vi.fn().mockResolvedValue(
          JSON.stringify({
            boardPlacementReason: 'Valid reason here.',
            atsScreenDiagnosis: {
              isVulnerable: false,
              missingKeywords: [],
              analogousBridges: [],
              guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
            },
            tailoringPunchlist: [
              {
                id: 'single-punch',
                stepNumber: 1,
                title: 'Only one step provided',
                description: 'This is invalid because schema requires at least 2 items.',
                suggestedContent: 'Single suggested rewrite.',
              },
            ],
          }),
        );

        const input = createTailoringInput(23, 'stretch');
        const output = await synthesizeJobTailoring(input, { llmCaller: incompleteLlm });

        // SafeParse on .min(2) fails -> triggers fallback producing >=2 cards
        expect(output.tailoringPunchlist.length).toBeGreaterThanOrEqual(2);
        expect(output.tailoringPunchlist[0].suggestedContent).toContain('CloudSync');
      });

      it('repairs blank suggestedContent per-card from deterministic drafts without discarding the System 2 response', async () => {
        const blankDraftLlm = vi.fn().mockResolvedValue(
          JSON.stringify({
            boardPlacementReason: 'Valid reason here.',
            atsScreenDiagnosis: {
              isVulnerable: false,
              missingKeywords: ['Flink'],
              analogousBridges: ['Go Distributed Systems -> Java Streaming'],
              guidance: ATS_TRUTH_GUARDRAIL_NOTICE,
            },
            tailoringPunchlist: [
              {
                id: 'p1',
                stepNumber: 1,
                title: 'Headline card',
                description: 'Valid desc',
                suggestedContent: 'Valid rewrite for card 1',
              },
              {
                id: 'p2',
                stepNumber: 2,
                title: 'Lead with reliability impact',
                description: 'Valid desc',
                suggestedContent: '   ',
              },
              {
                id: 'p3',
                stepNumber: 3,
                title: 'Third card',
                description: 'Valid desc',
                suggestedContent: '      ',
              },
            ],
          }),
        );

        const input = createTailoringInput(24, 'stretch');
        const output = await synthesizeJobTailoring(input, { llmCaller: blankDraftLlm });

        // One blank draft must not discard the whole System 2 response
        expect(output.skippedSystem2).toBe(false);
        expect(output.atsScreenDiagnosis.missingKeywords).toEqual(['Flink']);
        expect(output.atsScreenDiagnosis.analogousBridges).toContain(
          'Go Distributed Systems -> Java Streaming',
        );

        const [card1, card2, card3] = output.tailoringPunchlist;
        expect(card1.suggestedContent).toBe('Valid rewrite for card 1');
        // Blank and whitespace-only drafts on the first two cards are repaired from the
        // verified-fact deterministic list (strict 1:1 positional correspondence)
        expect(card2.suggestedContent).toContain('FinCore');
        // Cards beyond the deterministic list's two drafts omit theirs instead of
        // receiving a mismatched duplicate of another card's draft
        expect(card3.suggestedContent).toBeUndefined();
        expect(card2.suggestedContent).not.toBe(card1.suggestedContent);
      });
    });
  });
});

/**
 * AGY-235 round 4: deterministic missing-keyword extraction is conservative and domain-neutral.
 * Rule under test: admit 2-6 letter all-caps acronyms (credentials, certifications, tools), in order
 * of first appearance, de-duplicated, excluding boilerplate and roman numerals, excluding anything the
 * candidate's CV already contains (word-boundary match), capped at six. A posting that is mostly
 * uppercase yields nothing. Expected values below are derived from that rule, not from the code.
 */
describe('Deterministic ATS keyword extraction is domain-neutral and conservative (AGY-235 round 4)', () => {
  const posting = (title: string, company: string, descriptionText: string): ListingCandidate => ({
    identityHash: `hash-${company}`,
    title,
    normalizedTitle: title.toLowerCase(),
    company,
    url: `https://example.com/jobs/${company.toLowerCase().replace(/\s+/g, '-')}`,
    canonicalUrl: `https://example.com/jobs/${company.toLowerCase().replace(/\s+/g, '-')}`,
    location: { isRemote: false, arrangement: 'onsite' },
    level: 'senior',
    publishedAt: new Date().toISOString(),
    retrievedAt: new Date().toISOString(),
    descriptionText,
    source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
  });

  const mismatchInput = (
    title: string,
    company: string,
    descriptionText: string,
    resumeRole: string,
    bullets: string[] = [],
  ): TailoringInput => {
    const base = createTailoringInput(99, 'mismatch');
    return {
      ...base,
      candidate: posting(title, company, descriptionText),
      atsVulnerabilityNoul: 0.1,
      context: {
        ...base.context,
        searchBrief: {} as any,
        careerMemories: [],
        resume: { role: resumeRole, bullets, skills: [] } as any,
      },
    };
  };

  const missingFor = async (input: TailoringInput): Promise<string[]> =>
    (await synthesizeJobTailoring(input)).atsScreenDiagnosis.missingKeywords;

  it('nursing prose posting yields its credentials in order of appearance', async () => {
    const input = mismatchInput(
      'Nurse Manager, Critical Care',
      'Metro Health',
      'The successful candidate will have 5+ years of acute care nursing experience and demonstrated clinical leadership. Credentials: BSN or MSN, active RN license, ACLS certification. Familiar with quality improvement methodologies.',
      'Staff Accountant',
      ['Reconciled monthly ledgers for a 40-person firm.'],
    );
    expect(await missingFor(input)).toEqual(['BSN', 'MSN', 'RN', 'ACLS']);
  });

  it('teaching posting yields certification acronyms and reports no English filler', async () => {
    const input = mismatchInput(
      'High School Science Teacher',
      'Riverside Academy',
      'Teachers deliver instruction across grades 6 to 8 and manage a classroom. Requirements: state teaching certificate, PRAXIS II passing scores, and SPED endorsement preferred. Familiar with Google Classroom and the IEP process.',
      'Warehouse Supervisor',
      ['Supervised a 30-person shipping floor.'],
    );
    const missing = await missingFor(input);
    expect(missing).toEqual(['PRAXIS', 'SPED', 'IEP']);
    expect(missing).not.toContain('II');
  });

  it('legal posting yields bar and rules acronyms', async () => {
    const input = mismatchInput(
      'Commercial Litigation Associate',
      'Hartwell LLP',
      'Attorney to support commercial litigation. Must be admitted to the State Bar of California (CA). Familiarity with FRCP and ABA Model Rules preferred. Requires a JD and active bar membership.',
      'Litigation Paralegal',
      ['Managed document review for federal court matters.'],
    );
    expect(await missingFor(input)).toEqual(['CA', 'FRCP', 'ABA', 'JD']);
  });

  it('logistics posting is capped at six terms, kept in order of appearance', async () => {
    const input = mismatchInput(
      'Operations Manager, Distribution',
      'Northline Logistics',
      'Manage warehouse operations and WMS implementation. Certified in Six Sigma Green Belt or CSCP preferred. Hands-on with SAP EWM and OSHA 10 compliance. Minimum experience required. Familiar with FIFO and LIFO inventory methods.',
      'Retail Store Lead',
      ['Ran a 12-person sales floor.'],
    );
    expect(await missingFor(input)).toEqual(['WMS', 'CSCP', 'SAP', 'EWM', 'OSHA', 'FIFO']);
  });

  it('does not report a credential the CV already contains (word-boundary match)', async () => {
    const input = mismatchInput(
      'Nurse Manager, Critical Care',
      'Metro Health',
      'Credentials: BSN or MSN, active RN license, ACLS certification.',
      'Registered Nurse, BSN, ACLS',
    );
    expect(await missingFor(input)).toEqual(['MSN', 'RN']);
  });

  it('prose with no credentials reports nothing rather than filler', async () => {
    const input = mismatchInput(
      'Nurse Manager, Critical Care',
      'Metro Health',
      'The successful candidate will have 5+ years of acute care nursing experience and demonstrated clinical leadership. Familiar with quality improvement methodologies.',
      'Registered Nurse',
    );
    expect(await missingFor(input)).toEqual([]);
  });

  it('a mostly-uppercase posting reports nothing rather than role words', async () => {
    const input = mismatchInput(
      'Nurse Manager, Critical Care',
      'Metro Health',
      'NURSE MANAGER - CRITICAL CARE UNIT. REQUIRES BSN AND ACLS. MUST HAVE FIVE YEARS EXPERIENCE LEADING CLINICAL STAFF.',
      'Registered Nurse',
    );
    expect(await missingFor(input)).toEqual([]);
  });

  it('mismatch cards keep credential chips and still carry the guardrail (FR-009, FR-014)', async () => {
    const input = mismatchInput(
      'Nurse Manager, Critical Care',
      'Metro Health',
      'Credentials: BSN or MSN, active RN license, ACLS certification.',
      'Staff Accountant',
    );
    const output = await synthesizeJobTailoring(input);
    expect(output.atsScreenDiagnosis.missingKeywords.length).toBeGreaterThan(0);
    expect(output.atsScreenDiagnosis.isVulnerable).toBe(true);
    expect(output.atsScreenDiagnosis.analogousBridges).toEqual([]);
    expect(output.atsScreenDiagnosis.guidance).toBe(ATS_TRUTH_GUARDRAIL_NOTICE);
    expect(output.tailoringPunchlist).toEqual([]);
  });

  it('does not report the employer name when it is multi-word and contains an acronym', async () => {
    const input = mismatchInput(
      'Clinical Informatics Lead',
      'NHS England',
      'Credentials: BSN and NHS-approved ACLS. Familiar with EPR systems.',
      'Staff Accountant',
    );
    // NHS is the employer's own word and is excluded; EPR is a real tool acronym absent from the CV.
    expect(await missingFor(input)).toEqual(['BSN', 'ACLS', 'EPR']);
  });

  it('treats numbered levels above XIII as numerals, not credentials', async () => {
    const input = mismatchInput(
      'Principal Clinical Lead, Level XV',
      'Metro Health',
      'Band XIV and above. Credentials: BSN required, MSN preferred.',
      'Staff Accountant',
    );
    expect(await missingFor(input)).toEqual(['BSN', 'MSN']);
  });
});


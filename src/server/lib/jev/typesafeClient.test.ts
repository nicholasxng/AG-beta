import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  UNIVERSAL_JEV_SCREENING_RUBRICS,
  ROLE_ALIGNMENT_POINTS_BY_DEFENSIBILITY,
  computeFunctionalDepthPoints,
} from './rubrics';
import {
  createTypeSafeClient,
  createStubJevEvaluator,
  GOLDEN_JEV_FIXTURES,
  TYPESAFE_BASE_URL,
  TYPESAFE_SYSTEMONE_ENDPOINT,
  JevTimeoutError,
  JevRequestError,
  JevStubFixtureMissingError,
  type JevEvaluationInput,
  type JevResponse,
} from './typesafeClient';

describe('TypeSafe AI Jev Client & Golden Fixtures (T008 / T009 / AGY-246 / AGY-247)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const baseInput: JevEvaluationInput = {
    jobId: 'crusoe-staff-tpm',
    state: {
      candidate: {
        targetDiscipline: 'Staff Technical Program Manager',
        location: {
          city: 'San Francisco',
          state: 'CA',
          country: 'USA',
          isRemote: true,
        },
        compensationExpectations: {
          target: 220000,
          currency: 'USD',
        },
        resumeText:
          'STAFF TECHNICAL PROGRAM MANAGER\nLed multi-region cloud cluster provisioning, distributed infrastructure programs, and capacity governance at Stripe and Anthropic.',
        careerMemories: [
          {
            id: 'mem-1',
            memory: 'Delivered 10,000+ GPU cluster readiness and cross-functional infra roadmaps.',
            confidence: 0.96,
          },
        ],
      },
      job: {
        title: 'Staff Technical Program Manager, AI Data Center Infrastructure',
        company: 'Crusoe',
        level: 'staff',
        location: {
          city: 'San Francisco',
          state: 'CA',
          country: 'USA',
          isRemote: false,
        },
        publishedSalary: '$210,000 - $250,000',
        descriptionText:
          'Crusoe is seeking a Staff Technical Program Manager to coordinate AI data center construction, MEP commissioning, and GPU cluster deployment schedules.',
      },
    },
  };

  describe('Universal Jev Screening Rubrics (T007 / AGY-245)', () => {
    it('defines all 4 required System 1 rubrics per contract', () => {
      expect(UNIVERSAL_JEV_SCREENING_RUBRICS.hiring_manager_defensibility.type).toBe('choice');
      expect(Object.keys(UNIVERSAL_JEV_SCREENING_RUBRICS.hiring_manager_defensibility.criteria)).toEqual([
        'exceptional_direct_hire',
        'defensible_adjacent_hire',
        'moderate_stretch_hire',
        'indefensible_mismatch',
      ]);

      expect(UNIVERSAL_JEV_SCREENING_RUBRICS.functional_depth_level.type).toBe('score');
      expect(UNIVERSAL_JEV_SCREENING_RUBRICS.functional_depth_level.criteria).toHaveLength(5);

      expect(UNIVERSAL_JEV_SCREENING_RUBRICS.ats_keyword_vulnerability.type).toBe('noul');

      expect(UNIVERSAL_JEV_SCREENING_RUBRICS.bridgeable_gap_type.type).toBe('choice');
      expect(Object.keys(UNIVERSAL_JEV_SCREENING_RUBRICS.bridgeable_gap_type.criteria)).toEqual([
        'direct_fit_minimal_gap',
        'terminology_or_tooling_only',
        'domain_or_context_adaptation',
        'seniority_or_scope_stretch',
        'unbridgeable_deficit',
      ]);
    });
  });

  describe('createStubJevEvaluator & SC-005 Golden Calibration Fixtures', () => {
    it('returns calibrated responses for all 4 SC-005 golden fixtures', async () => {
      const stub = createStubJevEvaluator();

      // 1. Crusoe Staff TPM -> moderate_stretch_hire (20) + Level 3 (38) = 58 (stretch)
      const crusoeRes = await stub.evaluate({
        ...baseInput,
        jobId: 'crusoe-staff-tpm',
      });
      expect(crusoeRes.answers.hiring_manager_defensibility.choice).toBe('moderate_stretch_hire');
      expect(crusoeRes.answers.functional_depth_level.score).toBe(3);
      const crusoeScore =
        ROLE_ALIGNMENT_POINTS_BY_DEFENSIBILITY[crusoeRes.answers.hiring_manager_defensibility.choice] +
        computeFunctionalDepthPoints(crusoeRes.answers.functional_depth_level.score);
      expect(crusoeScore).toBe(58);

      // 2. Nurse Manager ICU -> exceptional_direct_hire (50) + Level 4 (50) = 100 (direct_match)
      const nurseRes = await stub.evaluate({
        ...baseInput,
        jobId: 'nurse-manager-icu',
      });
      expect(nurseRes.answers.hiring_manager_defensibility.choice).toBe('exceptional_direct_hire');
      expect(nurseRes.answers.functional_depth_level.score).toBe(4);
      const nurseScore =
        ROLE_ALIGNMENT_POINTS_BY_DEFENSIBILITY[nurseRes.answers.hiring_manager_defensibility.choice] +
        computeFunctionalDepthPoints(nurseRes.answers.functional_depth_level.score);
      expect(nurseScore).toBe(100);

      // 3. Industrial Trades Lead -> defensible_adjacent_hire (35) + Level 3 (38) = 73 (adjacent_match)
      const tradesRes = await stub.evaluate({
        ...baseInput,
        jobId: 'industrial-trades-lead',
      });
      expect(tradesRes.answers.hiring_manager_defensibility.choice).toBe('defensible_adjacent_hire');
      expect(tradesRes.answers.functional_depth_level.score).toBe(3);
      const tradesScore =
        ROLE_ALIGNMENT_POINTS_BY_DEFENSIBILITY[tradesRes.answers.hiring_manager_defensibility.choice] +
        computeFunctionalDepthPoints(tradesRes.answers.functional_depth_level.score);
      expect(tradesScore).toBe(73);

      // 4. Unrelated Mismatch -> indefensible_mismatch (0) + Level 0 (0) = 0 (mismatch)
      const mismatchRes = await stub.evaluate({
        ...baseInput,
        jobId: 'unrelated-mismatch',
      });
      expect(mismatchRes.answers.hiring_manager_defensibility.choice).toBe('indefensible_mismatch');
      expect(mismatchRes.answers.functional_depth_level.score).toBe(0);
      const mismatchScore =
        ROLE_ALIGNMENT_POINTS_BY_DEFENSIBILITY[mismatchRes.answers.hiring_manager_defensibility.choice] +
        computeFunctionalDepthPoints(mismatchRes.answers.functional_depth_level.score);
      expect(mismatchScore).toBe(0);
    });

    it('supports custom fixture overrides in createStubJevEvaluator', async () => {
      const customResponse: JevResponse = {
        ...GOLDEN_JEV_FIXTURES['nurse-manager-icu'],
      };
      const customMap = new Map<string, JevResponse>([['custom-job-99', customResponse]]);
      const stub = createStubJevEvaluator(customMap);

      const res = await stub.evaluate({
        ...baseInput,
        jobId: 'custom-job-99',
      });
      expect(res.answers.hiring_manager_defensibility.choice).toBe('exceptional_direct_hire');
      expect(res.answers.functional_depth_level.score).toBe(4);
    });

    it('throws JevStubFixtureMissingError instead of fabricating a verdict for unmatched jobs', async () => {
      const stub = createStubJevEvaluator();

      await expect(
        stub.evaluate({
          ...baseInput,
          jobId: 'unlisted-job-123',
          state: {
            ...baseInput.state,
            job: {
              ...baseInput.state.job,
              company: 'Acme Widgets',
              title: 'Regional Sales Coordinator',
              descriptionText: 'Coordinate regional widget sales pipelines and CRM hygiene.',
            },
          },
        }),
      ).rejects.toThrow(JevStubFixtureMissingError);
    });
  });

  describe('createTypeSafeClient HTTP & 1500ms Timeout Enforcement (T009 / T047 / AGY-294)', () => {
    it('exports official baseURL and /v1/systemone endpoint constants', () => {
      expect(TYPESAFE_BASE_URL).toBe('https://api.typesafe.ai');
      expect(TYPESAFE_SYSTEMONE_ENDPOINT).toBe('https://api.typesafe.ai/v1/systemone');
    });

    it('sends POST request to https://api.typesafe.ai/v1/systemone via @typesafe-ai/sdk and preserves model and usage metadata', async () => {
      const responsePayload = {
        model: 'jev-1.14.0',
        usage: {
          input_tokens: 1334,
          output_tokens: 206,
        },
        ...GOLDEN_JEV_FIXTURES['crusoe-staff-tpm'],
      };

      const mockFetch = vi.fn().mockImplementation(async () => {
        return new Response(JSON.stringify(responsePayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });
      vi.stubGlobal('fetch', mockFetch);

      const client = createTypeSafeClient({
        apiKey: 'ts-live-test-key',
        model: 'jev-latest',
        timeoutMs: 1500,
      });

      const result = await client.evaluate(baseInput);
      expect(result.model).toBe('jev-1.14.0');
      expect(result.usage).toEqual({
        input_tokens: 1334,
        output_tokens: 206,
      });
      expect(result.answers.hiring_manager_defensibility.choice).toBe('moderate_stretch_hire');
      expect(result.answers.functional_depth_level.score).toBe(3);

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, init] = mockFetch.mock.calls[0];
      expect(url).toBe('https://api.typesafe.ai/v1/systemone');
      expect(url).toBe(TYPESAFE_SYSTEMONE_ENDPOINT);
      expect(init.method).toBe('POST');
      expect(init.headers).toMatchObject({
        'Content-Type': 'application/json',
        Authorization: 'Bearer ts-live-test-key',
      });
      expect(init.signal).toBeInstanceOf(AbortSignal);

      const parsedBody = JSON.parse(init.body);
      expect(parsedBody.model).toBe('jev-latest');
      expect(parsedBody.state.job.company).toBe('Crusoe');
      expect(parsedBody.questions.hiring_manager_defensibility.type).toBe('choice');
      expect(parsedBody.questions.functional_depth_level.type).toBe('score');
      expect(parsedBody.questions.ats_keyword_vulnerability.type).toBe('noul');
      expect(parsedBody.questions.bridgeable_gap_type.type).toBe('choice');
    });

    it('enforces the hard timeout and throws JevTimeoutError when request exceeds SLA', async () => {
      const mockFetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          const signal = init?.signal;
          if (signal) {
            if (signal.aborted) {
              const err = new DOMException('The operation was aborted due to timeout', 'TimeoutError');
              reject(err);
              return;
            }
            signal.addEventListener('abort', () => {
              const err = new DOMException('The operation was aborted due to timeout', 'TimeoutError');
              reject(err);
            });
          }
        });
      });
      vi.stubGlobal('fetch', mockFetch);

      const client = createTypeSafeClient({
        apiKey: 'ts-live-test-key',
        timeoutMs: 50,
      });

      await expect(client.evaluate(baseInput)).rejects.toThrow(JevTimeoutError);
    });

    it('throws JevRequestError with statusCode when API returns non-2xx HTTP status (401, 404, 503)', async () => {
      for (const [status, statusText, bodyText] of [
        [401, 'Unauthorized', 'Invalid API key'],
        [404, 'Not Found', 'Endpoint not found'],
        [503, 'Service Unavailable', 'Upstream overloaded'],
      ] as const) {
        const mockFetch = vi.fn().mockImplementation(async () => {
          return new Response(JSON.stringify({ message: bodyText }), {
            status,
            statusText,
            headers: { 'Content-Type': 'application/json' },
          });
        });
        vi.stubGlobal('fetch', mockFetch);

        const client = createTypeSafeClient({
          apiKey: 'ts-live-test-key',
        });

        await expect(client.evaluate(baseInput)).rejects.toMatchObject({
          name: 'JevRequestError',
          statusCode: status,
        });
      }
    });

    it('throws JevRequestError (422) when API returns 200 with malformed response schema', async () => {
      const mockFetch = vi.fn().mockImplementation(async () => {
        return new Response(JSON.stringify({ model: 'jev-1.14.0', answers: { invalid: true } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });
      vi.stubGlobal('fetch', mockFetch);

      const client = createTypeSafeClient({
        apiKey: 'ts-live-test-key',
      });

      await expect(client.evaluate(baseInput)).rejects.toMatchObject({
        name: 'JevRequestError',
        statusCode: 422,
      });
    });

    it('throws JevRequestError (401) when API key is missing', async () => {
      delete (process.env as any).JEV_API_KEY;
      delete (process.env as any).TYPESAFE_API_KEY;

      const client = createTypeSafeClient({ apiKey: '' });
      await expect(client.evaluate(baseInput)).rejects.toMatchObject({
        name: 'JevRequestError',
        statusCode: 401,
      });
    });
  });
});

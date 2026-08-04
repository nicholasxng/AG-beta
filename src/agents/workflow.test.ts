/**
 * AGY-76: Integration tests for the LangGraph workflow in src/agents/workflow.ts
 *
 * Tests cover:
 * - Full pipeline execution (recruiter → writer → applier)
 * - Interrupt/resume cycles (breakpoints before writer and applier)
 * - Thread isolation across concurrent workflow instances
 * - Edge cases: empty jobs, inactive jobs, partial data
 * - Zod schema validation fallback with malformed LLM JSON
 * - Error recovery in each node
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createWorkflow, AssessmentsResponseZodSchema, ApplicationMappingZodSchema } from './workflow';
import { MemorySaver } from '@langchain/langgraph';

// ---------------------------------------------------------------------------
// Mock callLLM to simulate various LLM behaviors
// ---------------------------------------------------------------------------
vi.mock('../lib/llm.ts', () => ({
  callLLM: vi.fn(),
}));

import { callLLM } from '../lib/llm';

function mockCallLLM() {
  return vi.mocked(callLLM);
}

function threadConfig(threadId: string) {
  return { configurable: { thread_id: `agy76-${threadId}-${Date.now()}` } };
}

describe('AGY-76: Workflow Graph Integration', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  // -----------------------------------------------------------------------
  // Full Pipeline: recruiter → writer → applier
  // -----------------------------------------------------------------------
  describe('Full pipeline execution', () => {
    it('executes the complete recruiter → writer → applier flow with interrupts', async () => {
      const mockLLM = mockCallLLM();
      mockLLM
        .mockResolvedValueOnce(
          JSON.stringify({
            assessments: [
              { match_score: 85, pros: ['Strong fit'], cons: ['None'], verdict: 'Good match', proceed: true },
            ],
          }),
        )
        .mockResolvedValueOnce('Generated Resume Content')
        .mockResolvedValueOnce(
          JSON.stringify({
            work_experience_summaries: ['Summary 1'],
            screening_questions: [{ question: 'Q1', answer: 'A1' }],
            personal_info: { linkedin: 'https://linkedin.com/in/test', github: '', portfolio: '' },
            skills_list: 'TypeScript, React',
            education_specifics: 'BSc CS',
          }),
        );

      const cp = new MemorySaver();
      const workflow = createWorkflow(cp);
      const config = threadConfig('full-pipeline');

      await workflow.invoke(
        { background: 'Senior Engineer', jobs: [{ title: 'Frontend Engineer', company: 'TechCorp' }], logs: [] },
        config,
      );

      let state = await workflow.getState(config);
      expect(state.next).toEqual(['writer']);
      expect(state.values.assessments).toHaveLength(1);
      expect(state.values.assessments[0].match_score).toBe(85);

      await workflow.updateState(config, { selectedJobIndex: 0 });
      await workflow.invoke(null, config);

      state = await workflow.getState(config);
      expect(state.next).toEqual(['applier']);
      expect(state.values.generatedResume).toBe('Generated Resume Content');

      await workflow.invoke(null, config);

      state = await workflow.getState(config);
      expect(state.next).toEqual([]);
      expect(state.values.applicationMapping.skills_list).toBe('TypeScript, React');
    });

    it('handles multiple jobs and generates assessments for each', async () => {
      const mockLLM = mockCallLLM();
      mockLLM
        .mockResolvedValueOnce(
          JSON.stringify({
            assessments: [
              { match_score: 90, pros: ['Great fit'], cons: [], verdict: 'Excellent', proceed: true },
              { match_score: 45, pros: [], cons: ['Underqualified'], verdict: 'Weak', proceed: false },
            ],
          }),
        )
        .mockResolvedValueOnce('Resume for job 0')
        .mockResolvedValueOnce(
          JSON.stringify({
            work_experience_summaries: ['Summary A'],
            screening_questions: [],
            personal_info: {},
            skills_list: '',
            education_specifics: '',
          }),
        );

      const cp = new MemorySaver();
      const workflow = createWorkflow(cp);
      const config = threadConfig('multi-job');

      await workflow.invoke(
        { background: 'Full-stack developer', jobs: [{ title: 'Senior Dev' }, { title: 'Junior Dev' }], logs: [] },
        config,
      );

      const state = await workflow.getState(config);
      expect(state.values.assessments).toHaveLength(2);
      expect(state.values.assessments[0].match_score).toBe(90);
      expect(state.values.assessments[1].match_score).toBe(45);
    });
  });

  // -----------------------------------------------------------------------
  // Interrupt/Resume Cycles
  // -----------------------------------------------------------------------
  describe('Interrupt and resume cycles', () => {
    it('supports multiple interrupt/resume cycles across all breakpoints', async () => {
      const mockLLM = mockCallLLM();
      mockLLM
        .mockResolvedValueOnce(
          JSON.stringify({
            assessments: [{ match_score: 75, pros: ['Decent'], cons: [], verdict: 'Ok', proceed: true }],
          }),
        )
        .mockResolvedValueOnce('Mock Resume')
        .mockResolvedValueOnce(
          JSON.stringify({
            work_experience_summaries: [],
            screening_questions: [],
            personal_info: {},
            skills_list: '',
            education_specifics: '',
          }),
        );

      const cp = new MemorySaver();
      const workflow = createWorkflow(cp);
      const config = threadConfig('multi-cycle');

      await workflow.invoke({ background: 'Engineer', jobs: [{ title: 'Job 1' }], logs: [] }, config);
      let state = await workflow.getState(config);
      expect(state.next).toEqual(['writer']);

      await workflow.updateState(config, { selectedJobIndex: 0 });
      await workflow.invoke(null, config);

      state = await workflow.getState(config);
      expect(state.next).toEqual(['applier']);

      await workflow.invoke(null, config);
      state = await workflow.getState(config);
      expect(state.next).toEqual([]);
    });

    it('resumes correctly after updating selectedJobIndex', async () => {
      const mockLLM = mockCallLLM();
      mockLLM
        .mockResolvedValueOnce(
          JSON.stringify({
            assessments: [{ match_score: 80, pros: ['Good'], cons: [], verdict: 'Good', proceed: true }],
          }),
        )
        .mockResolvedValueOnce('Resume for Job B')
        .mockResolvedValueOnce(
          JSON.stringify({
            work_experience_summaries: [],
            screening_questions: [],
            personal_info: {},
            skills_list: '',
            education_specifics: '',
          }),
        );

      const cp = new MemorySaver();
      const workflow = createWorkflow(cp);
      const config = threadConfig('resume-after-update');

      await workflow.invoke(
        { background: 'Engineer', jobs: [{ title: 'Job A' }, { title: 'Job B' }], logs: [] },
        config,
      );

      await workflow.updateState(config, { selectedJobIndex: 1 });
      await workflow.invoke(null, config);

      const state = await workflow.getState(config);
      expect(state.values.generatedResume).toBe('Resume for Job B');
    });
  });

  // -----------------------------------------------------------------------
  // Thread Isolation
  // -----------------------------------------------------------------------
  describe('Thread isolation', () => {
    it('maintains separate state for concurrent workflow threads', async () => {
      const mockLLM = mockCallLLM();
      mockLLM
        .mockResolvedValueOnce(
          JSON.stringify({
            assessments: [{ match_score: 50, pros: ['Average'], cons: [], verdict: 'OK', proceed: true }],
          }),
        )
        .mockResolvedValueOnce('Resume A')
        .mockResolvedValueOnce(
          JSON.stringify({
            work_experience_summaries: [],
            screening_questions: [],
            personal_info: {},
            skills_list: '',
            education_specifics: '',
          }),
        )
        .mockResolvedValueOnce(
          JSON.stringify({
            assessments: [{ match_score: 60, pros: ['Good'], cons: [], verdict: 'OK', proceed: true }],
          }),
        )
        .mockResolvedValueOnce('Resume B')
        .mockResolvedValueOnce(
          JSON.stringify({
            work_experience_summaries: [],
            screening_questions: [],
            personal_info: {},
            skills_list: '',
            education_specifics: '',
          }),
        );

      const cp = new MemorySaver();
      const workflow = createWorkflow(cp);
      const configA = threadConfig('thread-A');
      const configB = threadConfig('thread-B');

      await workflow.invoke({ background: 'Thread A background', jobs: [{ title: 'Job A' }], logs: [] }, configA);
      await workflow.invoke({ background: 'Thread B background', jobs: [{ title: 'Job B' }], logs: [] }, configB);

      const stateA = await workflow.getState(configA);
      const stateB = await workflow.getState(configB);
      expect(stateA.values.background).toBe('Thread A background');
      expect(stateB.values.background).toBe('Thread B background');
    });
  });

  // -----------------------------------------------------------------------
  // Edge Cases
  // -----------------------------------------------------------------------
  describe('Edge cases', () => {
    it('handles an empty jobs array gracefully', async () => {
      const cp = new MemorySaver();
      const workflow = createWorkflow(cp);
      const config = threadConfig('empty-jobs');

      await workflow.invoke({ background: 'Engineer', jobs: [], logs: [] }, config);

      const state = await workflow.getState(config);
      expect(state.values.assessments).toHaveLength(0);
    });

    it('marks inactive jobs with zero-score assessments', async () => {
      const mockLLM = mockCallLLM();
      mockLLM.mockResolvedValueOnce(
        JSON.stringify({
          assessments: [{ match_score: 95, pros: ['Perfect'], cons: [], verdict: 'Excellent', proceed: true }],
        }),
      );

      const cp = new MemorySaver();
      const workflow = createWorkflow(cp);
      const config = threadConfig('inactive-jobs');

      await workflow.invoke(
        {
          background: 'Engineer',
          jobs: [
            { title: 'Active Job', link: 'https://example.com/active' },
            { title: 'Inactive Job', inactive: true, inactiveReason: '404 Not Found' },
            { title: 'Another Inactive', inactive: true, inactiveReason: '410 Gone' },
          ],
          logs: [],
        },
        config,
      );

      const assessments = (await workflow.getState(config)).values.assessments;
      expect(assessments).toHaveLength(3);
      expect(assessments[0].match_score).toBe(95);
      expect(assessments[0].proceed).toBe(true);
      expect(assessments[1].match_score).toBe(0);
      expect(assessments[1].proceed).toBe(false);
      expect(assessments[1].cons).toContain('Link Inactive');
    });

    it('handles missing selectedJobIndex gracefully in writer and applier nodes', async () => {
      const mockLLM = mockCallLLM();
      mockLLM.mockResolvedValueOnce(
        JSON.stringify({
          assessments: [{ match_score: 70, pros: ['OK'], cons: [], verdict: 'Decent', proceed: true }],
        }),
      );

      const cp = new MemorySaver();
      const workflow = createWorkflow(cp);
      const config = threadConfig('no-selection');

      await workflow.invoke({ background: 'Engineer', jobs: [{ title: 'Job 1' }], logs: [] }, config);

      await workflow.invoke(null, config);
      let state = await workflow.getState(config);
      expect(state.values.generatedResume).toBeUndefined();
      expect(state.values.logs).toContain('No job selected for resume writing.');

      await workflow.invoke(null, config);
      state = await workflow.getState(config);
      expect(state.values.applicationMapping).toBeUndefined();
    });
  });

  // -----------------------------------------------------------------------
  // Zod Schema Validation & Error Recovery
  // -----------------------------------------------------------------------
  describe('Zod validation and error recovery', () => {
    it('recovers from malformed LLM JSON in recruiter via Zod fallback', async () => {
      const mockLLM = mockCallLLM();
      mockLLM.mockResolvedValueOnce(JSON.stringify({ results: [{ score: 85 }] }));

      const cp = new MemorySaver();
      const workflow = createWorkflow(cp);
      const config = threadConfig('malformed-recruiter');

      await workflow.invoke({ background: 'Engineer', jobs: [{ title: 'Job 1' }], logs: [] }, config);

      const state = await workflow.getState(config);
      expect(state.values.assessments).toBeDefined();
      expect(Array.isArray(state.values.assessments)).toBe(true);
    });

    it('recovers from invalid JSON string in recruiter with zero-score fallback', async () => {
      const mockLLM = mockCallLLM();
      mockLLM.mockResolvedValueOnce('I cannot process this request right now.');

      const cp = new MemorySaver();
      const workflow = createWorkflow(cp);
      const config = threadConfig('invalid-recruiter');

      await workflow.invoke({ background: 'Engineer', jobs: [{ title: 'Job 1' }], logs: [] }, config);

      const state = await workflow.getState(config);
      expect(state.values.assessments).toHaveLength(1);
      expect(state.values.assessments[0].match_score).toBe(0);
      expect(state.values.assessments[0].proceed).toBe(false);
    });

    it('falls back to raw parsed JSON when applier JSON fails Zod validation', async () => {
      const mockLLM = mockCallLLM();
      mockLLM
        .mockResolvedValueOnce(
          JSON.stringify({
            assessments: [{ match_score: 80, pros: ['Good'], cons: [], verdict: 'Good', proceed: true }],
          }),
        )
        .mockResolvedValueOnce('Some resume content')
        .mockResolvedValueOnce(JSON.stringify({ wrong_key: 'data' }));

      const cp = new MemorySaver();
      const workflow = createWorkflow(cp);
      const config = threadConfig('malformed-applier');

      await workflow.invoke({ background: 'Engineer', jobs: [{ title: 'Job 1' }], logs: [] }, config);
      await workflow.updateState(config, { selectedJobIndex: 0 });
      await workflow.invoke(null, config);
      await workflow.invoke(null, config);

      const state = await workflow.getState(config);
      expect(state.values.applicationMapping).toBeDefined();
    });

    it('recovers from non-JSON applier output with raw error object', async () => {
      const mockLLM = mockCallLLM();
      mockLLM
        .mockResolvedValueOnce(
          JSON.stringify({
            assessments: [{ match_score: 80, pros: ['Good'], cons: [], verdict: 'Good', proceed: true }],
          }),
        )
        .mockResolvedValueOnce('Some resume content')
        .mockResolvedValueOnce('Completely invalid output');

      const cp = new MemorySaver();
      const workflow = createWorkflow(cp);
      const config = threadConfig('invalid-applier');

      await workflow.invoke({ background: 'Engineer', jobs: [{ title: 'Job 1' }], logs: [] }, config);
      await workflow.updateState(config, { selectedJobIndex: 0 });
      await workflow.invoke(null, config);
      await workflow.invoke(null, config);

      const state = await workflow.getState(config);
      expect(state.values.applicationMapping).toBeDefined();
    });
  });

  // -----------------------------------------------------------------------
  // Zod Schema Unit Tests
  // -----------------------------------------------------------------------
  describe('Zod schema validation', () => {
    it('AssessmentsResponseZodSchema validates correct data', () => {
      const valid = {
        assessments: [{ match_score: 85, pros: ['A'], cons: ['B'], verdict: 'Good', proceed: true }],
      };
      expect(AssessmentsResponseZodSchema.parse(valid).assessments).toHaveLength(1);
    });

    it('AssessmentsResponseZodSchema rejects invalid match_score', () => {
      expect(() =>
        AssessmentsResponseZodSchema.parse({
          assessments: [{ match_score: 'high', pros: [], cons: [], verdict: 'Bad', proceed: false }],
        }),
      ).toThrow();
    });

    it('ApplicationMappingZodSchema validates correct data', () => {
      const valid = {
        work_experience_summaries: ['Summary'],
        screening_questions: [{ question: 'Q?', answer: 'A.' }],
        personal_info: { linkedin: 'https://linkedin.com/in/test' },
        skills_list: 'TypeScript',
        education_specifics: 'BSc',
      };
      const result = ApplicationMappingZodSchema.parse(valid);
      expect(result.skills_list).toBe('TypeScript');
    });

    it('ApplicationMappingZodSchema rejects invalid screening_questions', () => {
      expect(() =>
        ApplicationMappingZodSchema.parse({
          work_experience_summaries: [],
          screening_questions: [{ missing_answer: true }],
          personal_info: {},
          skills_list: '',
          education_specifics: '',
        }),
      ).toThrow();
    });
  });
});

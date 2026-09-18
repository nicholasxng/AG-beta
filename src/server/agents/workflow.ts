import { StateGraph, Annotation } from '@langchain/langgraph';
import { callLLM, LLMConfig } from '../lib/llm';
import { FirestoreSaver } from './firestoreSaver';
import { RECRUITING_AGENT_PROMPT, RESUME_WRITER_PROMPT, APPLICATION_AGENT_PROMPT } from './prompts';
import { Job, Assessment, ApplicationMapping } from '../types';
import {
  AssessmentZodSchema,
  AssessmentsResponseZodSchema,
  ApplicationMappingZodSchema,
  RecruitingResponseSchema,
  ApplicationResponseSchema,
} from './schemas';
export {
  AssessmentZodSchema,
  AssessmentsResponseZodSchema,
  ApplicationMappingZodSchema,
  RecruitingResponseSchema,
  ApplicationResponseSchema,
};

/**
 * Define the state of our graph.
 */
const GraphState = Annotation.Root({
  background: Annotation<string>(),
  jobs: Annotation<Job[]>(),
  assessments: Annotation<Assessment[]>(),
  selectedJobIndex: Annotation<number>(),
  generatedResume: Annotation<string>(),
  applicationMapping: Annotation<ApplicationMapping>(),
  llmConfig: Annotation<LLMConfig>(),
  logs: Annotation<string[]>(),
});

/**
 * Recruiting Node: Analyzes jobs against background.
 */
const recruitingNode = async (state: typeof GraphState.State) => {
  const activeJobs = state.jobs.filter((j) => !j.inactive);
  const prompt = RECRUITING_AGENT_PROMPT.replace('{background}', state.background).replace(
    '{jobs}',
    JSON.stringify(activeJobs),
  );

  let activeAssessments = [];
  if (activeJobs.length > 0) {
    try {
      const result = await callLLM(prompt, {
        ...state.llmConfig,
        responseMimeType: 'application/json',
        responseSchema: RecruitingResponseSchema,
      });

      const parsed = JSON.parse(result);

      try {
        activeAssessments = AssessmentsResponseZodSchema.parse(parsed).assessments;
      } catch (zodError) {
        console.warn('[Recruiter] Zod validation warned, falling back to parsed JSON:', zodError);
        activeAssessments = parsed.assessments || parsed;
      }
    } catch (e: any) {
      console.error(`[Recruiter] FAILED to parse assessments. Error: ${e.message}`);
      console.error(`[Recruiter] Error stack:`, e.stack);
      activeAssessments = activeJobs.map(() => ({
        match_score: 0,
        pros: ['Could not parse LLM output'],
        cons: [],
        verdict: 'Failed to parse JSON. System fell back to zero scoring.',
        proceed: false,
      }));
    }
  }

  // Re-map assessments to original job indices
  let activeIdx = 0;
  const assessments = state.jobs.map((job) => {
    if (job.inactive) {
      return {
        match_score: 0,
        pros: [],
        cons: ['Link Inactive'],
        verdict: `This job link is no longer active or returned a 404 error. Reason: ${job.inactiveReason || 'Unknown'}`,
        proceed: false,
      };
    }
    const assessment = activeAssessments[activeIdx] || {
      match_score: 0,
      pros: [],
      cons: ['Assessment Missing'],
      verdict: 'AI failed to assess this job.',
      proceed: false,
    };
    activeIdx++;
    return assessment;
  });

  return {
    assessments,
    logs: [...state.logs, 'Recruiting assessment completed.'],
  };
};

/**
 * Writer Node: Drafts a resume for the selected job.
 */
const writerNode = async (state: typeof GraphState.State) => {
  const selectedJobIndex = state.selectedJobIndex;
  if (selectedJobIndex === undefined || selectedJobIndex === null) {
    return { logs: [...state.logs, 'No job selected for resume writing.'] };
  }

  const job = state.jobs[selectedJobIndex];
  const assessment = state.assessments ? state.assessments[selectedJobIndex] : null;

  if (!job) {
    return { logs: [...state.logs, 'Selected job not found.'] };
  }

  const prompt = RESUME_WRITER_PROMPT.replace('{background}', state.background)
    .replace('{job_details}', JSON.stringify(job))
    .replace('{assessment}', JSON.stringify(assessment));

  const resume = await callLLM(prompt, state.llmConfig);

  return {
    generatedResume: resume,
    logs: [...state.logs, `Resume generated for ${job.title || 'Unknown'}.`],
  };
};

/**
 * Application Node: Prepares application data.
 */
const applicationNode = async (state: typeof GraphState.State) => {
  const selectedJobIndex = state.selectedJobIndex;
  if (selectedJobIndex === undefined || selectedJobIndex === null) {
    return { logs: [...state.logs, 'No job selected for application prep.'] };
  }
  const job = state.jobs[selectedJobIndex];
  if (!job) {
    return { logs: [...state.logs, 'Selected job not found for app prep.'] };
  }

  const prompt = APPLICATION_AGENT_PROMPT.replace('{job}', JSON.stringify(job)).replace(
    '{resume}',
    state.generatedResume,
  );

  let applicationMapping = {};
  let result = '';
  try {
    result = await callLLM(prompt, {
      ...state.llmConfig,
      responseMimeType: 'application/json',
      responseSchema: ApplicationResponseSchema,
    });
    const parsed = JSON.parse(result);
    try {
      applicationMapping = ApplicationMappingZodSchema.parse(parsed);
    } catch (zodError) {
      console.warn('Zod validation warned on application mapping, falling back directly to parsed JSON:', zodError);
      applicationMapping = parsed;
    }
  } catch (e) {
    console.error('Failed to parse application mapping JSON completely', e);
    applicationMapping = { raw: result || 'Error during generation' };
  }

  return {
    applicationMapping,
    logs: [...state.logs, 'Application prep completed.'],
  };
};

/**
 * Create the Graph
 */
// Persistent checkpointer so application threads survive restarts / multi-instance
export const checkpointer = new FirestoreSaver();

export function createWorkflow(cp: any = checkpointer) {
  const workflow = new StateGraph(GraphState)
    .addNode('recruiter', recruitingNode)
    .addNode('writer', writerNode)
    .addNode('applier', applicationNode);

  // Sequential flow: recruiter -> writer -> applier
  workflow.addEdge('__start__', 'recruiter');
  workflow.addEdge('recruiter', 'writer');
  workflow.addEdge('writer', 'applier');
  workflow.addEdge('applier', '__end__');

  return workflow.compile({
    checkpointer: cp,
    interruptBefore: ['writer', 'applier'],
  });
}

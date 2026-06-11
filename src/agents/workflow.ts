import { StateGraph, Annotation, MemorySaver } from "@langchain/langgraph";
import { callLLM, LLMConfig } from "../lib/llm.ts";
import { 
  RECRUITING_AGENT_PROMPT, 
  RESUME_WRITER_PROMPT, 
  APPLICATION_AGENT_PROMPT 
} from "./prompts.ts";
import { Job, Assessment, ApplicationMapping } from "../types.ts";
import { z } from "zod";
import { Type } from "@google/genai";

// Zod schemas for structured output validation
export const AssessmentZodSchema = z.object({
  match_score: z.number().min(0).max(100),
  pros: z.array(z.string()),
  cons: z.array(z.string()),
  verdict: z.string(),
  proceed: z.boolean(),
});

export const AssessmentsResponseZodSchema = z.object({
  assessments: z.array(AssessmentZodSchema)
});

export const ApplicationMappingZodSchema = z.object({
  work_experience_summaries: z.array(z.string()),
  screening_questions: z.array(z.object({
    question: z.string(),
    answer: z.string(),
  })),
  personal_info: z.object({
    linkedin: z.string().optional().nullable(),
    github: z.string().optional().nullable(),
    portfolio: z.string().optional().nullable(),
  }),
  skills_list: z.string(),
  education_specifics: z.string(),
});

// Gemini structured schemas using Type
export const RecruitingResponseSchema = {
  type: Type.OBJECT,
  properties: {
    assessments: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          match_score: { 
            type: Type.INTEGER, 
            description: "The calibration match score from 0 to 100." 
          },
          pros: { 
            type: Type.ARRAY, 
            items: { type: Type.STRING }, 
            description: "List of pros/reasons why this job matches or why it is a good fit." 
          },
          cons: { 
            type: Type.ARRAY, 
            items: { type: Type.STRING }, 
            description: "List of cons or hidden gaps/risk concerns." 
          },
          verdict: { 
            type: Type.STRING, 
            description: "Detailed summary explanation of why this is or isn't a strategic career move." 
          },
          proceed: { 
            type: Type.BOOLEAN, 
            description: "Verdict flag on whether to proceed with this application." 
          },
        },
        required: ["match_score", "pros", "cons", "verdict", "proceed"],
      }
    }
  },
  required: ["assessments"]
};

export const ApplicationResponseSchema = {
  type: Type.OBJECT,
  properties: {
    work_experience_summaries: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "2-3 sentence summaries for each major role that specifically fit into 'Describe your duties' textboxes."
    },
    screening_questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          answer: { type: Type.STRING }
        },
        required: ["question", "answer"]
      },
      description: "Anticipated screening questions and drifted high-conversion answers based on the tailored resume."
    },
    personal_info: {
      type: Type.OBJECT,
      properties: {
        linkedin: { type: Type.STRING },
        github: { type: Type.STRING },
        portfolio: { type: Type.STRING }
      },
      description: "Extracted personal links like LinkedIn, GitHub, and portfolio."
    },
    skills_list: {
      type: Type.STRING,
      description: "Comma-separated skills list for tagged inputs."
    },
    education_specifics: {
      type: Type.STRING,
      description: "Education summary, GPA, or relevant coursework."
    }
  },
  required: ["work_experience_summaries", "screening_questions", "personal_info", "skills_list", "education_specifics"]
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
  console.log("--- STARTING RECRUITING ASSESSMENT ---");
  
  const activeJobs = state.jobs.filter(j => !j.inactive);
  const prompt = RECRUITING_AGENT_PROMPT
    .replace("{background}", state.background)
    .replace("{jobs}", JSON.stringify(activeJobs));
  
  let activeAssessments = [];
  if (activeJobs.length > 0) {
    try {
      console.log(`[Recruiter] Sending ${activeJobs.length} active job(s) for assessment. Prompt length: ${prompt.length} chars`);
      
      const result = await callLLM(prompt, {
        ...state.llmConfig,
        responseMimeType: "application/json",
        responseSchema: RecruitingResponseSchema,
      });
      
      console.log(`[Recruiter] Raw LLM result (first 500 chars): ${result.substring(0, 500)}`);
      console.log(`[Recruiter] Raw LLM result length: ${result.length}`);
      
      const parsed = JSON.parse(result);
      console.log(`[Recruiter] Parsed JSON successfully. Keys: ${Object.keys(parsed).join(', ')}. Assessments count: ${parsed.assessments?.length ?? 'N/A'}`);
      
      try {
        activeAssessments = AssessmentsResponseZodSchema.parse(parsed).assessments;
        console.log(`[Recruiter] Zod validation passed. ${activeAssessments.length} assessment(s) validated.`);
      } catch (zodError) {
        console.warn("[Recruiter] Zod validation warned, falling back to parsed JSON:", zodError);
        activeAssessments = parsed.assessments || parsed;
      }
    } catch (e: any) {
      console.error(`[Recruiter] FAILED to parse assessments. Error: ${e.message}`);
      console.error(`[Recruiter] Error stack:`, e.stack);
      activeAssessments = activeJobs.map(() => ({ 
        match_score: 0, 
        pros: ["Could not parse LLM output"], 
        cons: [], 
        verdict: "Failed to parse JSON. System fell back to zero scoring.", 
        proceed: false 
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
        cons: ["Link Inactive"],
        verdict: `This job link is no longer active or returned a 404 error. Reason: ${job.inactiveReason || 'Unknown'}`,
        proceed: false
      };
    }
    const assessment = activeAssessments[activeIdx] || { match_score: 0, pros: [], cons: ["Assessment Missing"], verdict: "AI failed to assess this job.", proceed: false };
    activeIdx++;
    return assessment;
  });

  return {
    assessments,
    logs: [...state.logs, "Recruiting assessment completed."],
  };
};

/**
 * Writer Node: Drafts a resume for the selected job.
 */
const writerNode = async (state: typeof GraphState.State) => {
  const selectedJobIndex = state.selectedJobIndex;
  if (selectedJobIndex === undefined || selectedJobIndex === null) {
    return { logs: [...state.logs, "No job selected for resume writing."] };
  }

  const job = state.jobs[selectedJobIndex];
  const assessment = state.assessments ? state.assessments[selectedJobIndex] : null;

  if (!job) {
    return { logs: [...state.logs, "Selected job not found."] };
  }

  console.log(`--- WRITING RESUME FOR: ${job.title || 'Unknown'} ---`);
  
  const prompt = RESUME_WRITER_PROMPT
    .replace("{background}", state.background)
    .replace("{job_details}", JSON.stringify(job))
    .replace("{assessment}", JSON.stringify(assessment));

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
     return { logs: [...state.logs, "No job selected for application prep."] };
  }
  const job = state.jobs[selectedJobIndex];
  if (!job) {
    return { logs: [...state.logs, "Selected job not found for app prep."] };
  }
  
  console.log("--- PREPARING APPLICATION DATA ---");
  
  const prompt = APPLICATION_AGENT_PROMPT
    .replace("{job}", JSON.stringify(job))
    .replace("{resume}", state.generatedResume);

  let applicationMapping = {};
  let result = "";
  try {
    result = await callLLM(prompt, {
      ...state.llmConfig,
      responseMimeType: "application/json",
      responseSchema: ApplicationResponseSchema,
    });
    const parsed = JSON.parse(result);
    try {
      applicationMapping = ApplicationMappingZodSchema.parse(parsed);
    } catch (zodError) {
      console.warn("Zod validation warned on application mapping, falling back directly to parsed JSON:", zodError);
      applicationMapping = parsed;
    }
  } catch (e) {
    console.error("Failed to parse application mapping JSON completely", e);
    applicationMapping = { raw: result || "Error during generation" };
  }

  return {
    applicationMapping,
    logs: [...state.logs, "Application prep completed."],
  };
};

/**
 * Create the Graph
 */
// Global checkpointer for the server
export const checkpointer = new MemorySaver();

export function createWorkflow(cp: any = checkpointer) {
  const workflow = new StateGraph(GraphState)
    .addNode("recruiter", recruitingNode)
    .addNode("writer", writerNode)
    .addNode("applier", applicationNode);

  // Sequential flow: recruiter -> writer -> applier
  workflow.addEdge("__start__", "recruiter");
  workflow.addEdge("recruiter", "writer");
  workflow.addEdge("writer", "applier");
  workflow.addEdge("applier", "__end__");

  return workflow.compile({
    checkpointer: cp,
    interruptBefore: ["writer", "applier"]
  });
}

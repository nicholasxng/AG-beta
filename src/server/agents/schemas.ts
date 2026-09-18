import { z } from 'zod';
import { Type } from '@google/genai';

// Zod schemas for structured output validation
export const AssessmentZodSchema = z.object({
  match_score: z.number().min(0).max(100),
  pros: z.array(z.string()),
  cons: z.array(z.string()),
  verdict: z.string(),
  proceed: z.boolean(),
});

export const AssessmentsResponseZodSchema = z.object({
  assessments: z.array(AssessmentZodSchema),
});

export const ApplicationMappingZodSchema = z.object({
  work_experience_summaries: z.array(z.string()),
  screening_questions: z.array(
    z.object({
      question: z.string(),
      answer: z.string(),
    }),
  ),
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
            description: 'The calibration match score from 0 to 100.',
          },
          pros: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'List of pros/reasons why this job matches or why it is a good fit.',
          },
          cons: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'List of cons or hidden gaps/risk concerns.',
          },
          verdict: {
            type: Type.STRING,
            description: "Detailed summary explanation of why this is or isn't a strategic career move.",
          },
          proceed: {
            type: Type.BOOLEAN,
            description: 'Verdict flag on whether to proceed with this application.',
          },
        },
        required: ['match_score', 'pros', 'cons', 'verdict', 'proceed'],
      },
    },
  },
  required: ['assessments'],
};

export const ApplicationResponseSchema = {
  type: Type.OBJECT,
  properties: {
    work_experience_summaries: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "2-3 sentence summaries for each major role that specifically fit into 'Describe your duties' textboxes.",
    },
    screening_questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          answer: { type: Type.STRING },
        },
        required: ['question', 'answer'],
      },
      description: 'Anticipated screening questions and drifted high-conversion answers based on the tailored resume.',
    },
    personal_info: {
      type: Type.OBJECT,
      properties: {
        linkedin: { type: Type.STRING },
        github: { type: Type.STRING },
        portfolio: { type: Type.STRING },
      },
      description: 'Extracted personal links like LinkedIn, GitHub, and portfolio.',
    },
    skills_list: {
      type: Type.STRING,
      description: 'Comma-separated skills list for tagged inputs.',
    },
    education_specifics: {
      type: Type.STRING,
      description: 'Education summary, GPA, or relevant coursework.',
    },
  },
  required: ['work_experience_summaries', 'screening_questions', 'personal_info', 'skills_list', 'education_specifics'],
};

import { z } from 'zod';
import { CandidateContextSnapshot, ListingCandidate } from './types';

export const CompanyMarketContextZodSchema = z.object({
  category: z.string().optional(),
  fundingContext: z.string().optional(),
  hiringSignal: z.string().optional(),
});

export type CompanyMarketContext = z.infer<typeof CompanyMarketContextZodSchema>;

export const ListingNarrativeZodSchema = z.object({
  listingIndex: z.number(),
  companyMarketContext: CompanyMarketContextZodSchema.optional(),
  advisorTake: z.array(z.string()).optional(),
});

export type ListingNarrative = z.infer<typeof ListingNarrativeZodSchema>;

// Backward-compatible alias for existing imports
export const ListingEvaluationZodSchema = ListingNarrativeZodSchema;
export type ListingEvaluation = ListingNarrative;

export const BatchedNarrativeResponseZodSchema = z.object({
  evaluations: z.array(ListingNarrativeZodSchema),
});

export type BatchedNarrativeResponse = z.infer<typeof BatchedNarrativeResponseZodSchema>;

// Backward-compatible alias for existing imports
export const BatchedEvaluationResponseZodSchema = BatchedNarrativeResponseZodSchema;
export type BatchedEvaluationResponse = BatchedNarrativeResponse;

/**
 * Builds the structured prompt for batched LLM qualitative narrative generation
 * (companyMarketContext and advisorTake). Numerical fit scoring is handled exclusively
 * by TypeSafe AI Jev (System 1).
 */
export function buildBatchedScoringPrompt(
  context: CandidateContextSnapshot,
  candidates: ListingCandidate[]
): string {
  const brief = context.searchBrief || {};
  const memories = context.careerMemories || [];
  const resume = context.resume;

  const serializedContext = {
    searchBrief: {
      targetJobs: {
        exampleRoleTitles: (brief.targetJobs?.exampleRoleTitles || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
        levelFloor: brief.targetJobs?.levelFloor?.value || '',
        exclusions: (brief.targetJobs?.exclusions || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
      },
      skillsAndTools: {
        wantsToWorkWith: (brief.skillsAndTools?.wantsToWorkWith || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
        exclusions: (brief.skillsAndTools?.exclusions || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
      },
      location: {
        mustHave: (brief.location?.mustHave || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
        wouldLike: (brief.location?.wouldLike || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
        exclusions: (brief.location?.exclusions || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
      },
      compensation: {
        minimum: brief.compensation?.minimum?.value || '',
        expected: (brief.compensation?.expected || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
      },
      fitCalibration: {
        excellent: (brief.fitCalibration?.excellent || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
        good: (brief.fitCalibration?.good || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
        borderline: (brief.fitCalibration?.borderline || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
        notAFit: (brief.fitCalibration?.notAFit || []).map((s: any) =>
          typeof s === 'string' ? s : s.text
        ),
      },
    },
    careerMemories: memories.map((m) => ({
      id: m.id,
      memory: m.memory,
      category: m.category,
      sentiment: m.sentiment,
    })),
    resume: resume
      ? {
          role: resume.role,
          company: resume.company,
          period: resume.period,
          bullets: resume.bullets || [],
        }
      : null,
  };

  const serializedListings = candidates.map((c, idx) => {
    const hasPublishedSalary = Boolean(
      c.publishedSalary &&
        (c.publishedSalary.min !== undefined ||
          c.publishedSalary.max !== undefined ||
          (c.publishedSalary.raw && c.publishedSalary.raw.trim().length > 0))
    );

    return {
      listingIndex: idx,
      title: c.title,
      normalizedTitle: c.normalizedTitle,
      company: c.company,
      level: c.level,
      location: c.location,
      hasPublishedSalary,
      publishedSalary: hasPublishedSalary ? c.publishedSalary : null,
      descriptionSnippet: c.descriptionText ? c.descriptionText.slice(0, 1000) : '',
    };
  });

  return `You are the Atlas Job Market Intelligence & Advisor Narrative Engine.
Analyze each of the following job listings against the candidate's profile context.
Generate qualitative company market context and personalized strategic advisor takes for each listing.

### CANDIDATE CONTEXT SNAPSHOT
\`\`\`json
${JSON.stringify(serializedContext, null, 2)}
\`\`\`

### CANDIDATE LISTINGS TO EVALUATE (${candidates.length} total)
\`\`\`json
${JSON.stringify(serializedListings, null, 2)}
\`\`\`

### INSTRUCTIONS:
1. **companyMarketContext**:
   - \`category\`: Business sector / industry vertical (e.g. "AI Cloud / GPU Compute", "Enterprise Security", "FinTech Infrastructure", "Clinical Healthcare").
   - \`fundingContext\`: Funding round, valuation, public/bootstrapped status, or enterprise health indicator extracted from listing text or employer knowledge.
   - \`hiringSignal\`: Key organizational growth indicator (e.g. "Scaling out compute cluster engineering post-round").
2. **advisorTake** (array of 2 to 4 concise strings):
   - Personalized strategic take-aways for the candidate.
   - Compare candidate's career memories / resume directly to this specific company and role.
   - Highlight leverage points, risks, or interview positioning themes.

### RESPONSE FORMAT
Respond ONLY with a valid JSON object matching this schema:
\`\`\`json
{
  "evaluations": [
    {
      "listingIndex": 0,
      "companyMarketContext": {
        "category": "AI Cloud / GPU Compute",
        "fundingContext": "Raised $305M Series B ($3.3B valuation)",
        "hiringSignal": "Scaling out compute cluster engineering post-round"
      },
      "advisorTake": [
        "Your prior track record scaling distributed compute directly matches their post-Series B buildout.",
        "The team's growth pace provides strong scope for technical leadership and architectural autonomy.",
        "Highlight your experience navigating vendor reliability and multi-datacenter latency in early chats."
      ]
    }
  ]
}
\`\`\`
`;
}

export const buildBatchedNarrativePrompt = buildBatchedScoringPrompt;

import { z } from 'zod';
import { CandidateContextSnapshot, ListingCandidate } from './types';

export const ScoredDimensionZodSchema = z.object({
  score: z.number().min(0).max(20),
  rationale: z.string(),
  evidenceFieldRefs: z.array(z.string()).default([]),
});

export type ScoredDimension = z.infer<typeof ScoredDimensionZodSchema>;

export const CompanyMarketContextZodSchema = z.object({
  category: z.string().optional(),
  fundingContext: z.string().optional(),
  hiringSignal: z.string().optional(),
});

export type CompanyMarketContext = z.infer<typeof CompanyMarketContextZodSchema>;

export const ListingEvaluationZodSchema = z.object({
  listingIndex: z.number(),
  dimensions: z.object({
    roleAlignment: ScoredDimensionZodSchema,
    technicalCompetencies: ScoredDimensionZodSchema,
    locationArrangement: ScoredDimensionZodSchema,
    compensationFit: ScoredDimensionZodSchema,
    culturalFit: ScoredDimensionZodSchema,
  }),
  companyMarketContext: CompanyMarketContextZodSchema.optional(),
  advisorTake: z.array(z.string()).optional(),
});

export type ListingEvaluation = z.infer<typeof ListingEvaluationZodSchema>;

export const BatchedEvaluationResponseZodSchema = z.object({
  evaluations: z.array(ListingEvaluationZodSchema),
});

export type BatchedEvaluationResponse = z.infer<typeof BatchedEvaluationResponseZodSchema>;

/**
 * Builds the structured prompt for batched LLM evaluation across 5 dimensions.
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

  return `You are the Atlas Job Evaluation Scoring Engine.
Evaluate each of the following job listings against the candidate's profile context.

### CANDIDATE CONTEXT SNAPSHOT
\`\`\`json
${JSON.stringify(serializedContext, null, 2)}
\`\`\`

### CANDIDATE LISTINGS TO EVALUATE (${candidates.length} total)
\`\`\`json
${JSON.stringify(serializedListings, null, 2)}
\`\`\`

### SCORING INSTRUCTIONS (5 Equal-Weight Dimensions, 0-20 Points Each):
1. **roleAlignment** (0-20): Closeness of fit with target roles and seniority levels.
   - Reference field: \`targetJobs.exampleRoleTitles\` or \`targetJobs.levelFloor\`.
2. **technicalCompetencies** (0-20): Overlap of required vs. demonstrated technical skills.
   - Reference field: \`skillsAndTools.wantsToWorkWith\` or \`resume.bullets\`.
3. **locationArrangement** (0-20): Alignment with remote/hybrid/location preferences.
   - Reference field: \`location.mustHave\` or \`location.wouldLike\`.
4. **compensationFit** (0-20): Alignment with candidate salary minimum and expectations when published.
   - If \`hasPublishedSalary\` is true: Evaluate against \`compensation.minimum\` and cite \`compensation.minimum\`.
   - If \`hasPublishedSalary\` is false (salary omitted by employer): Assign score 0 with empty \`evidenceFieldRefs: []\` (the scoring engine will proportionally drop and renormalize this dimension per A8).
5. **culturalFit** (0-20): Alignment with candidate career trajectory and working styles from career memories.
   - If \`careerMemories\` are present: Evaluate and cite \`careerMemories\`.
   - If \`careerMemories\` are absent/empty: Assign score 0 with empty \`evidenceFieldRefs: []\` (the scoring engine will proportionally drop and renormalize this dimension per A8).

### MARKET INTELLIGENCE & ADVISOR TAKE INSTRUCTIONS:
6. **companyMarketContext** (optional object):
   - \`category\`: Business sector / industry vertical (e.g. "AI Cloud / GPU Compute", "Enterprise Security", "FinTech Infrastructure").
   - \`fundingContext\`: Funding round, valuation, or public/bootstrapped status extracted from listing text or employer knowledge (e.g. "Raised $305M Series B ($3.3B valuation)").
   - \`hiringSignal\`: Key organizational growth indicator (e.g. "Scaling out compute cluster engineering post-round").
7. **advisorTake** (optional array of exactly 3 strings):
   - 3 concise, highly personalized strategic take-aways for the candidate.
   - Compare candidate's career memories / resume directly to this specific company and role.
   - Highlight leverage points, risks, or interview positioning themes.

### CALIBRATION GUIDANCE:
- Score each dimension from 0 to 20 strictly based on demonstrated evidence.
- Reserve 18–20 for direct, flawless, verified alignment (do not default to 20; strong matches typically land around 17–19 as full alignment cannot be verified from a job posting alone).
- For adjacent, partial, or unverified skills, deduct points proportionally according to the depth of the gap.
- Genuinely weak, mismatched, or conflicting dimensions must be scored low (<8).
- Differentiate clearly between strong, moderate, and weak alignment; avoid inflating scores.

### RESPONSE FORMAT
Respond ONLY with a valid JSON object matching this schema:
\`\`\`json
{
  "evaluations": [
    {
      "listingIndex": 0,
      "dimensions": {
        "roleAlignment": {
          "score": 16,
          "rationale": "Direct match with target Staff Platform Engineer role.",
          "evidenceFieldRefs": ["targetJobs.exampleRoleTitles"]
        },
        "technicalCompetencies": {
          "score": 12,
          "rationale": "Moderate overlap with TypeScript, but lacks required Rust systems experience.",
          "evidenceFieldRefs": ["skillsAndTools.wantsToWorkWith"]
        },
        "locationArrangement": {
          "score": 19,
          "rationale": "Remote work arrangement aligns with candidate preference.",
          "evidenceFieldRefs": ["location.mustHave"]
        },
        "compensationFit": {
          "score": 14,
          "rationale": "Published salary range meets baseline but is slightly below target expectation.",
          "evidenceFieldRefs": ["compensation.minimum"]
        },
        "culturalFit": {
          "score": 8,
          "rationale": "Heavy on-call duty and rigid hierarchy conflicts with candidate preference for autonomy.",
          "evidenceFieldRefs": ["careerMemories"]
        }
      },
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

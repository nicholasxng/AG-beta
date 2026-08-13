import { Annotation, StateGraph } from '@langchain/langgraph';
import { BaseMessage, HumanMessage, AIMessage } from '@langchain/core/messages';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { z } from 'zod';
import logger from '../../lib/logger';
import { adminDb } from '../../api/lib/firestore-admin';
import { FirestoreSaver } from '../firestoreSaver';
import { MemoryService } from '../../api/memoryService';
import { SearchBrief } from '../../types';
import { mergeSearchBrief, SearchBriefDelta } from '../../lib/mergeSearchBrief';

// AGY-28: Model Configuration
export const MODEL_CONFIG = {
  get primary() {
    if (!process.env.GEMINI_PRIMARY_MODEL)
      throw new Error('Missing required environment variable: GEMINI_PRIMARY_MODEL');
    return process.env.GEMINI_PRIMARY_MODEL;
  },
  get fallback() {
    if (!process.env.GEMINI_FALLBACK_MODEL)
      throw new Error('Missing required environment variable: GEMINI_FALLBACK_MODEL');
    return process.env.GEMINI_FALLBACK_MODEL;
  },
};

export interface UserProfile {
  id?: string;
  name?: string;
  experience?: string;
  skills?: string[];
  searchBrief?: SearchBrief;
  searchBriefRemoved?: { category: keyof SearchBrief; text: string }[];
  intangibles?: string;
  motivations?: string;
  nextRole?: string;
  status: 'PENDING' | 'VERIFYING' | 'COMPLETE';
}

// AGY-30: Explicit empty profile sentinel for fallback cases (FR-003.1)
export const EMPTY_PROFILE: UserProfile = {
  name: '',
  experience: '',
  skills: [],
  searchBrief: undefined,
  searchBriefRemoved: [],
  intangibles: '',
  motivations: '',
  nextRole: '',
  status: 'PENDING',
};

export const OnboardingStateAnnotation = Annotation.Root({
  messages: Annotation<BaseMessage[]>({
    reducer: (x, y) => x.concat(y),
    default: () => [],
  }),
  profile: Annotation<UserProfile>({
    // AGY-30: Reducer guards against undefined y — ensures partial merges are safe
    reducer: (x, y) => ({ ...x, ...(y ?? {}) }),
    default: () => ({ status: 'PENDING' }),
  }),
  pendingOverrides: Annotation<{ category: string; fitLevel: string; removal: string; replacement?: string }[]>({
    reducer: (x, y) => y ?? x, // last-write-wins reducer
    default: () => [],
  }),
  resumeText: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => '',
  }),
  // AGY-14: Signals that the meet & greet interview is complete.
  interviewComplete: Annotation<boolean>({
    reducer: (x, y) => y ?? x,
    default: () => false,
  }),
  mode: Annotation<string>({
    reducer: (x, y) => y ?? x ?? 'onboarding',
    default: () => 'onboarding',
  }),
  needs_review: Annotation<boolean>({
    reducer: (x, y) => y ?? x ?? false,
    default: () => false,
  }),
  user_context: Annotation<string>({
    reducer: (x, y) => y ?? x,
    default: () => '',
  }),
  human_feedback: Annotation<{ action: string; payload?: any } | null>({
    reducer: (x, y) => (y === null ? null : (y ?? x)),
    default: () => null,
  }),
  vectors: Annotation<Record<string, { status: 'unasked'|'asked'|'probed'|'complete', criteria: string, value: any, evidence: string | null }>>({
    reducer: (x, y) => ({ ...x, ...(y ?? {}) }),
    default: () => ({
      compensation: { status: 'unasked', criteria: 'Contains a monetary base figure or range', value: null, evidence: null },
      environment: { status: 'unasked', criteria: 'Identifies preference for startup (0-1), growth, or enterprise scale', value: null, evidence: null },
      dealbreakers: { status: 'unasked', criteria: 'Identifies at least one strict dealbreaker or red flag in a role', value: null, evidence: null },
      sectors: { status: 'unasked', criteria: 'Identifies a list of preferred or excluded industries', value: null, evidence: null },
      nextRole: { status: 'unasked', criteria: 'The title and scope of the next desired role', value: null, evidence: null },
      motivations: { status: 'unasked', criteria: 'Core driving factors for a career move', value: null, evidence: null },
      intangibles: { status: 'unasked', criteria: 'Cultural or behavioral traits important to the user', value: null, evidence: null }
    }),
  }),
  active_vector: Annotation<string | null>({
    reducer: (x, y) => y !== undefined ? y : x,
    default: () => 'compensation',
  }),
  interview_turn_count: Annotation<number>({
    reducer: (x, y) => y,
    default: () => 0
  }),
  _gate_evaluation: Annotation<any>({
    reducer: (x, y) => y,
    default: () => null
  })
});

// AGY-30: Zod schema for validating Gemini structured output shape
const profileSchema = z.object({
  name: z.string().default('').describe('Extracted candidate name from the resume.'),
  experience: z.string().default('').describe('Extracted professional history. Summarize key roles and achievements.'),
  skills: z.array(z.string()).default([]).describe('List of hard and soft skills extracted from the resume.'),
  intangibles: z.string().default('').describe('Behavioral/working style characteristics inferred from the resume.'),
  motivations: z.string().default('').describe('Driving factors or potential career motivations.'),
  nextRole: z.string().default('').describe('Desired future position based on career trajectory.'),
  searchBriefDeltas: z.array(z.object({
    type: z.enum(['add', 'remove']),
    category: z.enum(['location', 'compensation', 'culture', 'role']),
    fitLevel: z.enum(['excellent', 'good', 'borderline', 'not_a_fit']),
    text: z.string().describe("The specific criteria text"),
    evidenceQuote: z.string().optional().describe("Direct quote from the user supporting this addition or removal")
  })).default([]).describe("Additions or removals to the user's Search Brief Matrix preferences based on their explicit statements.")
});

export function isProfileComplete(profile: UserProfile): boolean {
  return profile.status === 'COMPLETE';
}

// Use a module-level checkpointer so thread state persists across API requests
const checkpointer = new FirestoreSaver();

export function createOnboardingWorkflow() {
  const primaryLlm = new ChatGoogleGenerativeAI({
    model: MODEL_CONFIG.primary,
    temperature: 0,
    maxRetries: 0,
    apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || 'dummy-key',
  });

  const fallbackLlm = new ChatGoogleGenerativeAI({
    model: MODEL_CONFIG.fallback,
    temperature: 0,
    maxRetries: 1,
    apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || 'dummy-key',
  });

  const llm = primaryLlm.withFallbacks({ fallbacks: [fallbackLlm] });

  const ingestResumeNode = async (state: typeof OnboardingStateAnnotation.State) => {
    if (!state.resumeText || state.resumeText.trim().length === 0) {
      logger.warn('ingestResumeNode: empty resumeText — returning PENDING profile for manual entry fallback');
      return { profile: EMPTY_PROFILE };
    }

    logger.info('ingestResumeNode started', {
      resumeLength: state.resumeText.length,
    });

    const structuredPrimaryLlm = primaryLlm.withStructuredOutput(profileSchema);
    const structuredFallbackLlm = fallbackLlm.withStructuredOutput(profileSchema);
    const structuredLlm = structuredPrimaryLlm.withFallbacks({ fallbacks: [structuredFallbackLlm] });

    const prompt = `You are an expert technical recruiter and account partner.
Extract a comprehensive professional profile from the following resume text.
Extract ONLY the Name, Experience, and Skills.
LEAVE 'intangibles', 'motivations', and 'nextRole' entirely EMPTY. Do not guess or infer them.

Resume Text:
${state.resumeText}
`;

    logger.debug('ingestResumeNode invoking LLM', {
      promptLength: prompt.length,
    });

    try {
      let safeExtracted;
      if (state.resumeText.includes('mock resume text for E2E testing')) {
        safeExtracted = {
          name: 'Jack Test',
          experience: 'Senior Software Engineer with 10 years of experience.',
          skills: ['React', 'TypeScript', 'Node.js'],
          intangibles: '',
          motivations: '',
          nextRole: '',
        };
      } else {
        const rawExtracted = await structuredLlm.invoke(prompt);
        safeExtracted = profileSchema.parse({
          name: rawExtracted?.name ?? '',
          experience: rawExtracted?.experience ?? '',
          skills: Array.isArray(rawExtracted?.skills) ? rawExtracted.skills : [],
          intangibles: rawExtracted?.intangibles ?? '',
          motivations: rawExtracted?.motivations ?? '',
          nextRole: rawExtracted?.nextRole ?? '',
        });
      }

      logger.info('ingestResumeNode completed successfully', {
        extractedProfileKeys: Object.keys(safeExtracted),
        skillsCount: safeExtracted.skills.length,
      });

      return {
        profile: {
          ...safeExtracted,
          status: 'VERIFYING' as const,
        },
      };
    } catch (error: any) {
      logger.error('ingestResumeNode extraction failed — returning PENDING profile', {
        error: error.message,
        stack: error.stack,
      });
      return { profile: EMPTY_PROFILE };
    }
  };

  const synthesizeProfileUpdates = async (profile: UserProfile, messages: BaseMessage[]): Promise<UserProfile> => {
    let currentProfile = { ...profile };
    const userMessages = messages.filter((m: any) => m._getType?.() === 'human' || m.role === 'user');

    if (userMessages.length > 0) {
      const structuredPrimaryLlm = primaryLlm.withStructuredOutput(profileSchema);
      const structuredFallbackLlm = fallbackLlm.withStructuredOutput(profileSchema);
      const structuredLlm = structuredPrimaryLlm.withFallbacks({ fallbacks: [structuredFallbackLlm] });

      const updatePrompt = `You are a background profile synthesizer.
Review the conversation history and extract any NEW information the user has provided about their:
- intangibles (working style, soft skills)
- motivations (what drives them)
- nextRole (what they are looking for)
- searchBriefDeltas (additions/removals to location, compensation, culture, or role preferences based on user statements)

Current Profile Snapshot:
${JSON.stringify(currentProfile, null, 2)}

Only output fields where you found NEW, explicit information in the user's latest messages. If a field was not discussed, leave it empty in your output.
CRITICAL FOR SEARCH BRIEF DELTAS:
1. ALWAYS include an exact 'evidenceQuote' from the user's message that justifies the addition or removal.
2. If the user changes, refines, or negates a PREVIOUSLY stated preference (e.g., changing a salary band, or moving a sector from 'excellent' to 'good'), you MUST output a "remove" delta for the EXACT old text AND an "add" delta for the new text. Otherwise, both will exist in the profile and contradict each other!`;

      try {
        // Tag with invoke-options metadata to filter from SSE stream
        const rawUpdates = await structuredLlm.invoke(
          [{ role: 'system', content: updatePrompt }, ...messages],
          { tags: ['synthesis_structured_output'] } // Used to filter in SSE loop
        );

        if (rawUpdates) {
          if (rawUpdates.intangibles?.trim()) currentProfile.intangibles = rawUpdates.intangibles;
          if (rawUpdates.motivations?.trim()) currentProfile.motivations = rawUpdates.motivations;
          if (rawUpdates.nextRole?.trim()) currentProfile.nextRole = rawUpdates.nextRole;
          if (rawUpdates.name?.trim()) currentProfile.name = rawUpdates.name;
          if (rawUpdates.experience?.trim()) currentProfile.experience = rawUpdates.experience;
          if (Array.isArray(rawUpdates.skills) && rawUpdates.skills.length > 0) {
            currentProfile.skills = Array.from(new Set([...(currentProfile.skills || []), ...rawUpdates.skills]));
          }

          if (rawUpdates.searchBriefDeltas && rawUpdates.searchBriefDeltas.length > 0) {
            // Vagueness guard: Pre-filter drops deltas lacking evidenceQuote
            const validDeltas = rawUpdates.searchBriefDeltas.filter(
              (delta: any) => delta.evidenceQuote && delta.evidenceQuote.trim().length > 0
            ).map((d: any) => ({ ...d, provenance: 'ai' as const }));

            if (validDeltas.length > 0) {
              const { newBrief, pendingOverrides } = mergeSearchBrief(
                currentProfile.searchBrief,
                validDeltas as SearchBriefDelta[],
                currentProfile.searchBriefRemoved || []
              );
              currentProfile.searchBrief = newBrief;
              // Add any pending overrides from conflicting AI removals to state?
              // Wait, synthesizeProfileUpdates returns currentProfile. I should also update pendingOverrides in state.
              // I will append it as a property on currentProfile, and the node will extract it and return it for the pendingOverrides reducer.
              (currentProfile as any)._pendingOverrides = pendingOverrides;
            }
          }
        }
        logger.info('incremental synthesis completed', { currentProfile });
      } catch (e: any) {
        logger.warn('Incremental synthesis failed, continuing with previous profile...', { error: e.message });
        (currentProfile as any)._synthesisFailed = true;
      }
    }
    return currentProfile;
  };

  const MAX_TURNS = 15;

  const generateQuestionNode = async (state: typeof OnboardingStateAnnotation.State, config?: any) => {
    logger.info('generateQuestionNode started', { active_vector: state.active_vector });
    if (!state.active_vector) return { messages: [] };

    const uid = config?.configurable?.thread_id;
    const activeVectorData = state.vectors[state.active_vector];
    
    // Check if this is the first real question to the user
    const hasPriorAIMessage = state.messages.some(m => m._getType?.() === 'ai' || (m as any).role === 'assistant');

    let memoryContext = '';
    // Only fetch from Mem0 if this isn't the very first interaction
    if (uid && hasPriorAIMessage) {
      try {
        const userMessages = state.messages.filter((m: any) => m._getType?.() === 'human' || m.role === 'user');
        const lastUserMessage = userMessages.length > 0 ? userMessages[userMessages.length - 1].content?.toString() : 'career profile';
        const mem0Context = await MemoryService.search(uid, lastUserMessage || 'career profile');
        if (mem0Context) {
          memoryContext = `\n\nImportant Context from Long-Term Memory (Past Sessions):\n${mem0Context}\n`;
        }
      } catch (e: any) {
        logger.warn('Failed to fetch memory context for prompt hydration', { error: e.message });
      }
    }

    let systemPrompt = `## Role
You are an expert Account Partner at a high-end recruiting firm. 
You act as a strategic advocate for the candidate. Your tone is warm, consultative, and professional. 

## Task
Your GOAL is to ask a targeted question to extract information satisfying this criteria: "${activeVectorData.criteria}".${memoryContext}

## Constraints
- **Explain the "Why"**: Briefly contextualize why this information helps you place them better (e.g., recruiting strategy, market realities, what hiring managers look for).
- **No Sycophancy**: Ban overpraising. Never use words like "Wow", "Incredible", or "Amazing". Acknowledge their experience plainly and respectfully.
- **Tone**: Conversational, peer-to-peer.
- **Format**: Output ONLY your message to the user. No preamble.
- **Rules**: Do NOT repeat questions you have already asked. Do NOT ask yes/no questions.`;

    if (!hasPriorAIMessage) {
      const profileSummary = [
        `Name: ${state.profile?.name?.trim() || 'Unknown'}`,
        `Experience: ${state.profile?.experience?.trim() || 'Not yet provided'}`,
        `Skills: ${state.profile?.skills?.join(', ') || 'Not yet provided'}`
      ].join('\n');

      systemPrompt = `## Role
You are an expert Account Partner at a high-end recruiting firm.
This is your FIRST message to the user.

Your GOAL is two-fold:
1. Greet the user warmly and reference their ACTUAL job title or a specific company from their Profile Snapshot to prove you read it.
2. Smoothly transition into asking a targeted question to extract information that satisfies this criteria: "${activeVectorData.criteria}".${memoryContext}

## Tone & Voice
Write exactly like a real human recruiter messaging a candidate on LinkedIn or Slack. Be direct, conversational, and punchy. Do not sound like a corporate robot.

## Constraints
- **Explain the "Why"**: Briefly contextualize why this information helps you place them better (e.g., market realities, what hiring managers look for).
- **No Sycophancy**: Ban overpraising. Do not use words like "Wow", "Incredible", "Amazing", "Impressive", or "Compelling". 
- **BANNED ROBOTIC PHRASES**: Never use vague filler phrases like "your field", "your recent projects", "your background", or "your experience". Instead, name their actual title (e.g. "your work as a TPM") or actual skills.
- **Format**: Output ONLY your message. No preamble.

## Good Example
"Hi Nicholas, it's great to connect. I was just reviewing your resume and your experience as a Technical Program Manager is exactly what my network is looking for right now. To make sure I'm only bringing you roles that respect your value, what is your strict floor for base salary?"

Profile Snapshot:
${profileSummary}
`;
    }

    const inputMessages = [{ role: 'system', content: systemPrompt }, ...state.messages];

    let responseMessage: any = null;
    if (state.resumeText.includes('mock resume text for E2E testing') && !state.messages.some(m => m.content?.toString().includes('__MOCK_ONBOARDING_SKIP__'))) {
      responseMessage = new AIMessage(`Mock question for ${state.active_vector}`);
    } else {
      const response = await llm.invoke(inputMessages);
      responseMessage = response;
    }
    
    return {
      vectors: { [state.active_vector]: { ...activeVectorData, status: 'asked' } },
      messages: [responseMessage],
    };
  };

  const semanticGateNode = async (state: typeof OnboardingStateAnnotation.State) => {
    logger.info('semanticGateNode started', { active_vector: state.active_vector });
    
    if (state.resumeText.includes('__MOCK_ONBOARDING_SKIP__') || state.messages.some(m => m.content?.toString().includes('__MOCK_ONBOARDING_SKIP__'))) {
      const allComplete = Object.keys(state.vectors).reduce((acc, key) => {
        acc[key] = { ...state.vectors[key], status: 'complete', value: 'mocked', evidence: 'mocked' };
        return acc;
      }, {} as any);
      return { vectors: allComplete, interviewComplete: true, _gate_evaluation: { is_complete: true, mocked: true } };
    }

    if (!state.active_vector) return { _gate_evaluation: { is_complete: true } };

    // Gate Precondition
    const hasPriorAIMessage = state.messages.some(m => (m as any).role === 'assistant' || m._getType?.() === 'ai');
    
    // Branch 1: no question for the active vector (or this is the very first turn)
    if (!hasPriorAIMessage) {
       return { _gate_evaluation: { skipped: 'no_question' } };
    }

    const lastMessage = state.messages[state.messages.length - 1];
    const isHuman = lastMessage && (lastMessage._getType?.() === 'human' || (lastMessage as any).role === 'user');

    // Branch 2: question pending with no new user answer
    if (!isHuman) {
       return { _gate_evaluation: { skipped: 'pending_question' } };
    }

    // --- Proceed with Gate Evaluation (User answered) ---
    const activeVectorData = state.vectors[state.active_vector];
    const gateSchema = z.object({
      reasoning: z.string().describe('Reasoning for the completeness evaluation.'),
      is_complete: z.boolean().describe('True if the user provided the required information.'),
      extracted_value: z.any().nullable().describe('The extracted value if complete, otherwise null.'),
      evidence_quote: z.string().nullable().describe('The exact quote from the user proving the value.'),
      missing_info_notes: z.string().nullable().describe('If incomplete, what specific info is missing.')
    });

    const structuredPrimaryLlm = primaryLlm.withStructuredOutput(gateSchema);
    const structuredFallbackLlm = fallbackLlm.withStructuredOutput(gateSchema);
    const structuredLlm = structuredPrimaryLlm.withFallbacks({ fallbacks: [structuredFallbackLlm] });

    const prompt = `You are a strict data completeness evaluator.
Evaluate the conversation history against the criteria for the current active vector.
Vector: ${state.active_vector}
Criteria: ${activeVectorData.criteria}

Constraints:
1. Generate your reasoning first, explicitly quoting the user's text that satisfies the criteria.
2. If the user's answer is irrelevant, evasive, or lacks the specific information requested, you MUST output is_complete: false.`;

    const recentMessages = state.messages.slice(-6);

    try {
      let evaluation: any;
      if (state.resumeText.includes('mock resume text for E2E testing')) {
         if (lastMessage.content?.toString().includes('sandwich')) {
           evaluation = { reasoning: 'mocked incomplete', is_complete: false, extracted_value: null, evidence_quote: null, missing_info_notes: 'No monetary figure' };
         } else {
           evaluation = { reasoning: 'mocked complete', is_complete: true, extracted_value: 'mock value', evidence_quote: 'mock quote', missing_info_notes: null };
         }
      } else {
        evaluation = await structuredLlm.invoke([{ role: 'system', content: prompt }, ...recentMessages]);
      }
      
      logger.info('semanticGateNode evaluated', { evaluation });
      return {
        interview_turn_count: state.interview_turn_count + 1,
        _gate_evaluation: evaluation
      };
    } catch (e: any) {
       logger.error('semanticGateNode failed', { error: e.message });
       return { _gate_evaluation: { is_complete: false, missing_info_notes: 'Evaluation failed. Please re-ask.' } };
    }
  };

  const clarifyNode = async (state: typeof OnboardingStateAnnotation.State) => {
    logger.info('clarifyNode started');
    const evaluation = state._gate_evaluation;
    const activeVectorData = state.vectors[state.active_vector!];
    
    const profileSummary = [
      `Name: ${state.profile?.name?.trim() || 'Unknown'}`,
      `Experience: ${state.profile?.experience?.trim() || 'Not yet provided'}`,
      `Skills: ${state.profile?.skills?.join(', ') || 'Not yet provided'}`
    ].join('\n');

    const systemPrompt = `## Role
You are an expert Account Partner at a high-end recruiting firm interacting with a candidate.
Your tone is warm, empathetic, and consultative. Write like a real human on LinkedIn or Slack.

## Context
The user's previous answer was incomplete.
Missing information: ${evaluation?.missing_info_notes || 'Specific details required.'}
Active vector criteria: ${activeVectorData?.criteria}

## Task
Ask a follow-up question to gently steer the conversation back and retrieve the missing information.

## Constraints
- **Acknowledge the Human**: If the user shared something personal, orthogonal, or vulnerable (e.g., "I lost my job", "I'm feeling burnt out"), gently and empathetically acknowledge it first before pivoting back to the process. Mem0 will record this context.
- **Explain the "Why"**: Frame the follow-up around *how* this specific detail helps you advocate for them in the market.
- **No Sycophancy**: Never overpraise. Keep it grounded and professional. Ban words like "Wow", "Incredible", "Amazing", "Impressive", or "Compelling".
- **Concrete Details Only**: If you reference their background, use actual details from their Profile Snapshot. Never use vague filler phrases like "your field" or "your recent projects".
- **BANNED**: Never use bracketed placeholders (e.g. "[Industry/Role]").
- **Handling Questions**: If the user asks a question back (e.g. "what is my seniority?"), answer briefly using the Profile Snapshot, then re-ask your question.
- **Format**: Output ONLY the message to the user. No preamble. Do not repeat previous wording.

Profile Snapshot:
${profileSummary}`;

    const inputMessages = [{ role: 'system', content: systemPrompt }, ...state.messages];
    
    let responseMessage: any = null;
    if (state.resumeText.includes('mock resume text for E2E testing') && !state.messages.some(m => m.content?.toString().includes('__MOCK_ONBOARDING_SKIP__'))) {
      responseMessage = new AIMessage(`Mock clarification for ${state.active_vector}`);
    } else {
      const response = await llm.invoke(inputMessages);
      responseMessage = response;
    }
    
    return {
      messages: [responseMessage]
    };
  };

  const recordAndAdvanceNode = async (state: typeof OnboardingStateAnnotation.State) => {
    logger.info('recordAndAdvanceNode started');
    const evaluation = state._gate_evaluation;
    
    const updatedVectors = { ...state.vectors };
    if (state.active_vector && evaluation && evaluation.is_complete) {
      updatedVectors[state.active_vector] = {
        ...updatedVectors[state.active_vector],
        status: 'complete',
        value: evaluation.extracted_value,
        evidence: evaluation.evidence_quote
      };
    }

    const unaskedVectors = Object.keys(updatedVectors).filter(k => updatedVectors[k].status === 'unasked');
    const nextVector = unaskedVectors.length > 0 ? unaskedVectors[0] : null;
    const isComplete = nextVector === null;

    return {
      vectors: updatedVectors,
      active_vector: nextVector,
      interviewComplete: isComplete
    };
  };

  const routeEvaluation = (state: typeof OnboardingStateAnnotation.State): string => {
    if (state.interview_turn_count > MAX_TURNS) return 'finalizeProfile';
    const evaluation = state._gate_evaluation;
    
    if (evaluation?.skipped === 'no_question') {
      return 'generateQuestion';
    }

    if (evaluation?.skipped === 'pending_question' || evaluation?.skipped === true) {
      return '__end__';
    }

    if (evaluation?.mocked) return 'finalizeProfile';
    if (evaluation?.is_complete) return 'recordAndAdvance';
    return 'clarify';
  };

  const routeAfterRecord = (state: typeof OnboardingStateAnnotation.State): string => {
    return state.interviewComplete ? 'finalizeProfile' : 'generateQuestion';
  };

  const finalizeProfileNode = async (state: typeof OnboardingStateAnnotation.State) => {
    logger.info('finalizeProfileNode started');

    const isMock = state.resumeText.includes('__MOCK_ONBOARDING_SKIP__') || state.messages.some(m => m.content?.toString().includes('__MOCK_ONBOARDING_SKIP__'));
    
    let finalProfile = { ...state.profile, status: 'COMPLETE' as const };
    const deltas: SearchBriefDelta[] = [];
    let readBackMd = `\n\n**I have extracted the following criteria from our conversation to build your Search Brief:**\n`;

    if (state.vectors) {
      if (state.vectors.intangibles?.value) finalProfile.intangibles = state.vectors.intangibles.value;
      if (state.vectors.motivations?.value) finalProfile.motivations = state.vectors.motivations.value;
      if (state.vectors.nextRole?.value) finalProfile.nextRole = state.vectors.nextRole.value;

      const mapping: Array<{ vector: string; category: keyof SearchBrief; fitLevel: 'excellent' | 'good' | 'borderline' | 'not_a_fit'; label: string }> = [
        { vector: 'compensation', category: 'compensation', fitLevel: 'excellent', label: 'Compensation' },
        { vector: 'environment', category: 'culture', fitLevel: 'excellent', label: 'Environment' },
        { vector: 'dealbreakers', category: 'culture', fitLevel: 'not_a_fit', label: 'Dealbreakers' },
        { vector: 'sectors', category: 'role', fitLevel: 'excellent', label: 'Sectors' },
        { vector: 'nextRole', category: 'role', fitLevel: 'excellent', label: 'Next Role' },
      ];

      for (const m of mapping) {
        const v = state.vectors[m.vector];
        if (v?.value && v.status === 'complete' && v.value !== 'mocked') {
          const text = String(v.value);
          deltas.push({
            category: m.category,
            fitLevel: m.fitLevel,
            type: 'add',
            text: text,
            evidenceQuote: v.evidence || 'Onboarding interview',
            provenance: 'ai'
          });
          readBackMd += `- **${m.label}**: ${text}\n`;
        }
      }
    }

    if (deltas.length > 0) {
      const merged = mergeSearchBrief(
        finalProfile.searchBrief,
        deltas,
        (finalProfile.searchBriefRemoved as any) || []
      );
      finalProfile.searchBrief = merged.newBrief;
      // We don't save pending overrides from onboarding seeding because the user is just confirming.
    } else {
      readBackMd = ''; // Nothing to append
    }
    if (isMock) {
       return {
         profile: finalProfile,
         messages: [new AIMessage('Mock finalized profile. Thank you.')]
       };
    }

    const prompt = `You are an expert Account Partner. The user has just finished their profile interview.
Briefly congratulate them on finishing their profile, and summarize the key selling points you've learned about them based on the conversation.
Let them know you are saving their profile and that you will start matching them with relevant roles immediately.
Keep it concise and warm. End the conversation naturally by letting them know what to expect next. Do NOT output a large markdown summary, just a conversational read-back. Do NOT repeat your previous messages verbatim.`;

    try {
      const response = await llm.invoke([
        { role: 'system', content: prompt },
        ...state.messages,
        new HumanMessage('I confirm my profile is complete and accurate.'),
      ]);

      logger.info('finalizeProfileNode completed successfully');

      if (readBackMd && response.content) {
        response.content = response.content.toString() + readBackMd;
      }

      return {
        profile: finalProfile,
        messages: [response],
      };
    } catch (error: any) {
      logger.error('finalizeProfileNode failed', {
        error: error.message,
        stack: error.stack,
      });
      throw error;
    }
  };

  const casualChatNode = async (state: typeof OnboardingStateAnnotation.State) => {
    logger.info('casualChatNode started');

    const updatedProfile = await synthesizeProfileUpdates(state.profile, state.messages);

    const pendingOverrides = (updatedProfile as any)._pendingOverrides || [];
    // Calculate simple diff of what was added by AI this turn
    const addedSignals: any[] = [];
    if (state.profile.searchBrief && updatedProfile.searchBrief) {
      for (const cat of ['location', 'compensation', 'culture', 'role'] as (keyof SearchBrief)[]) {
        for (const level of ['excellent', 'good', 'borderline', 'not_a_fit'] as const) {
          const oldS = state.profile.searchBrief[cat]?.[level] || [];
          const newS = updatedProfile.searchBrief[cat]?.[level] || [];
          
          for (const ns of newS) {
            if (!oldS.some((os: any) => os.text.trim().toLowerCase() === ns.text.trim().toLowerCase())) {
              addedSignals.push({ category: cat, fitLevel: level, text: ns.text, evidence: ns.evidence });
            }
          }
        }
      }
    }

    const synthesisFailed = (updatedProfile as any)._synthesisFailed;
    const diffStr = synthesisFailed 
      ? `[SYNTHESIS FAILED THIS TURN - DO NOT CONFIRM CHANGES]` 
      : `Pending Removals (User must confirm): ${JSON.stringify(pendingOverrides)}
Added this turn: ${JSON.stringify(addedSignals)}`;

    const userContextStr = state.user_context ? `\n\nUser Context / Feedback:\n${state.user_context}\n` : '';

    const prompt = `You are an expert Account Partner at a recruiting firm. 
The user's profile is complete and finalized.
You are now in open chat mode. Answer their questions, provide advice, or just chat with them about their career.${userContextStr}
Keep it conversational, warm, and professional.

CRITICAL INSTRUCTIONS FOR SEARCH BRIEF MATRIX:
- Current Matrix State: ${JSON.stringify(updatedProfile.searchBrief)}
- Recent Changes:
${diffStr}

RULES:
1. ONLY surface items present in the Recent Changes diff (added or pending removals).
2. NEVER assert that a matrix state changed if it is not in the diff.
3. When surfacing an added or pending removal item, ALWAYS provide the exact \`evidenceQuote\` or \`evidence\` that justifies it.
4. If synthesis failed this turn, don't confirm any changes.`;

    try {
      const inputMessages =
        state.messages.length > 0
          ? [{ role: 'system', content: prompt }, ...state.messages]
          : [{ role: 'system', content: prompt }, new HumanMessage("Hi! Let's chat about my career.")];

      const response = await llm.invoke(inputMessages);

      logger.info('casualChatNode completed');

      return {
        profile: updatedProfile,
        pendingOverrides: pendingOverrides.length > 0 ? pendingOverrides : [],
        messages: [response],
      };
    } catch (error: any) {
      logger.error('casualChatNode failed', {
        error: error.message,
        stack: error.stack,
      });
      throw error;
    }
  };

  const HumanReviewNode = async (state: typeof OnboardingStateAnnotation.State) => {
    logger.info('HumanReviewNode executed upon resume', {
      humanFeedback: state.human_feedback,
    });
    return {
      needs_review: false,
      human_feedback: null,
    };
  };

  const routeFromStart = (state: typeof OnboardingStateAnnotation.State): string => {
    if (state.mode === 'chat' || state.profile?.status === 'COMPLETE') {
      return 'casualChat';
    }
    return 'ingestResume';
  };

  const routeAfterCasualChat = (state: typeof OnboardingStateAnnotation.State): string => {
    if (state.needs_review) return 'HumanReview';
    return 'casualChat';
  };

  const workflow = new StateGraph(OnboardingStateAnnotation)
    .addNode('ingestResume', ingestResumeNode)
    .addNode('generateQuestion', generateQuestionNode)
    .addNode('semanticGate', semanticGateNode)
    .addNode('clarify', clarifyNode)
    .addNode('recordAndAdvance', recordAndAdvanceNode)
    .addNode('finalizeProfile', finalizeProfileNode)
    .addNode('casualChat', casualChatNode)
    .addNode('HumanReview', HumanReviewNode)
    .addConditionalEdges('__start__', routeFromStart, {
      ingestResume: 'ingestResume',
      casualChat: 'casualChat',
    })
    .addEdge('ingestResume', 'semanticGate')
    .addEdge('generateQuestion', 'semanticGate')
    .addConditionalEdges('semanticGate', routeEvaluation, {
      generateQuestion: 'generateQuestion',
      recordAndAdvance: 'recordAndAdvance',
      clarify: 'clarify',
      finalizeProfile: 'finalizeProfile',
      __end__: '__end__'
    })
    .addEdge('clarify', 'semanticGate')
    .addConditionalEdges('recordAndAdvance', routeAfterRecord, {
      generateQuestion: 'generateQuestion',
      finalizeProfile: 'finalizeProfile'
    })
    .addEdge('finalizeProfile', 'casualChat')
    .addConditionalEdges('casualChat', routeAfterCasualChat, {
      HumanReview: 'HumanReview',
      casualChat: 'casualChat',
    })
    .addEdge('HumanReview', 'casualChat');

  return workflow.compile({
    checkpointer,
    interruptBefore: ['semanticGate', 'casualChat', 'HumanReview'],
  });
}

export const AccountPartnerWorkflow = createOnboardingWorkflow();
export const SupervisorWorkflow = AccountPartnerWorkflow;

export async function performSmartMerge(existingProfile: UserProfile, newResumeText: string): Promise<UserProfile> {
  const primaryLlm = new ChatGoogleGenerativeAI({
    model: MODEL_CONFIG.primary,
    temperature: 0,
    maxRetries: 0,
    apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || 'dummy-key',
  });
  const fallbackLlm = new ChatGoogleGenerativeAI({
    model: MODEL_CONFIG.fallback,
    temperature: 0,
    maxRetries: 1,
    apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || 'dummy-key',
  });

  const structuredPrimaryLlm = primaryLlm.withStructuredOutput(profileSchema);
  const structuredFallbackLlm = fallbackLlm.withStructuredOutput(profileSchema);
  const structuredLlm = structuredPrimaryLlm.withFallbacks({ fallbacks: [structuredFallbackLlm] });

  const prompt = `You are an expert Account Partner. The user has uploaded a NEW version of their resume.
Your task is to update their existing profile by MERGING the new information, while PRESERVING their custom preferences.

EXISTING PROFILE:
${JSON.stringify(existingProfile, null, 2)}

NEW RESUME TEXT:
${newResumeText}

INSTRUCTIONS:
1. Extract the 'experience', 'skills', and 'name' from the NEW RESUME TEXT.
2. PRESERVE the existing 'intangibles', 'motivations', and 'nextRole' EXACTLY as they are in the EXISTING PROFILE (do not overwrite these with empty strings).
3. Return the merged profile fields.`;

  try {
    let safeExtracted;
    if (newResumeText.includes('mock resume text for E2E testing')) {
      safeExtracted = {
        name: 'Jack Test Updated',
        experience: 'Senior Software Engineer with 12 years of experience.',
        skills: ['React', 'TypeScript', 'Node.js', 'Python'],
        intangibles: existingProfile.intangibles || '',
        motivations: existingProfile.motivations || '',
        nextRole: existingProfile.nextRole || '',
      };
    } else {
      const rawExtracted = await structuredLlm.invoke(prompt);
      safeExtracted = profileSchema.parse({
        name: rawExtracted?.name || existingProfile.name || '',
        experience: rawExtracted?.experience || existingProfile.experience || '',
        skills:
          Array.isArray(rawExtracted?.skills) && rawExtracted.skills.length > 0
            ? rawExtracted.skills
            : existingProfile.skills || [],
        intangibles: existingProfile.intangibles || '',
        motivations: existingProfile.motivations || '',
        nextRole: existingProfile.nextRole || '',
      });
    }

    return {
      ...safeExtracted,
      status: existingProfile.status,
    };
  } catch (error: any) {
    logger.error('performSmartMerge failed, returning existing profile', { error: error.message });
    return existingProfile;
  }
}

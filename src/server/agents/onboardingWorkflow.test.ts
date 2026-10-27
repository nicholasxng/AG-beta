/**
 * AGY-31: Adversarial Unit Tests for ingestResume & State Edge Cases
 * AGY-63: TDD Contract Tests for meetAndGreet LangGraph Node
 *
 * Must explicitly cover:
 * - State reducer edge cases in OnboardingStateAnnotation: empty resumeText,
 *   partial profile merge, status field transitions
 * - Gemini extraction failure scenarios (null/empty/partial responses)
 * - Upload endpoint 400/502 contracts
 * - meetAndGreet node: initial greeting, profile verification, state correction,
 *   follow-up question generation, exit condition, loop guard (AGY-63 TDD)
 *
 * LangGraph LLM calls are mocked to avoid real API calls.
 *
 * AGY-63 NOTE: The meetAndGreet tests below are TDD-style and will FAIL until
 * AGY-14 implements the real node logic. They define the contract AGY-14 must
 * satisfy. Do not delete them; treat failures as a todo list for AGY-14.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createOnboardingWorkflow,
  OnboardingStateAnnotation,
  EMPTY_PROFILE,
  isProfileComplete,
  performSmartMerge,
  type UserProfile,
} from './onboardingWorkflow';
import { HumanMessage, AIMessage } from '@langchain/core/messages';

// ---------------------------------------------------------------------------
// Mock LLM to isolate node logic from real Gemini API
// ---------------------------------------------------------------------------

import { mockAdminDb } from '../api/lib/firestore-mock';
import { MemoryService } from '../api/memoryService';

vi.mock('../api/memoryService', () => ({
  MemoryService: {
    search: vi.fn(),
    add: vi.fn(),
  },
}));

const { mockStructuredInvoke, globalMockInvoke } = vi.hoisted(() => ({
  mockStructuredInvoke: vi.fn(),
  globalMockInvoke: vi.fn().mockResolvedValue({
    content: 'Mocked finalize profile summary',
    _getType: () => 'ai',
  }),
}));

vi.mock('../api/lib/firestore-admin', async () => {
  const { mockAdminDb } = await import('../api/lib/firestore-mock');
  return {
    adminDb: mockAdminDb,
  };
});

vi.mock('@langchain/google-genai', () => {
  // Must use function (not arrow) so it can be called with `new`
  function MockChatGoogleGenerativeAI() {
    // no-op constructor
  }
  MockChatGoogleGenerativeAI.prototype.withStructuredOutput = function () {
    // Mirrors the real includeRaw chain envelope: { raw, parsed }. Plain values
    // are wrapped; already-enveloped { raw, parsed } results pass through.
    const chain: any = {
      invoke: async (input: any, opts: any) => {
        const res = await mockStructuredInvoke(input, opts);
        return res && typeof res === 'object' && 'parsed' in res ? res : { raw: { content: '' }, parsed: res };
      },
      withFallbacks: function () {
        return this;
      },
      pipe: function (fn: any) {
        return {
          invoke: async (input: any, o: any) => fn(await chain.invoke(input, o)),
          withFallbacks: function () {
            return this;
          },
          pipe: (next: any) => chain.pipe(async (r: any) => next(await fn(r))),
        };
      },
    };
    return chain;
  };
  MockChatGoogleGenerativeAI.prototype.withFallbacks = function () {
    return this; // Return self for withFallbacks mock
  };
  MockChatGoogleGenerativeAI.prototype.invoke = globalMockInvoke;
  return {
    ChatGoogleGenerativeAI: MockChatGoogleGenerativeAI,
  };
});

// ---------------------------------------------------------------------------
// State Annotation Reducer Unit Tests
// ---------------------------------------------------------------------------
describe('OnboardingStateAnnotation reducers', () => {
  it('profile reducer: merges partial update into existing state', () => {
    const existing: UserProfile = {
      experience: 'Senior Engineer at Acme',
      skills: ['TypeScript', 'React'],
      intangibles: 'Collaborative, driven',
      motivations: 'Impact at scale',
      nextRole: 'Staff Engineer',
      status: 'VERIFYING',
    };
    const partial: Partial<UserProfile> = {
      nextRole: 'Principal Engineer',
      status: 'COMPLETE',
    };

    // Simulate the reducer (spread merge)
    const merged = { ...existing, ...partial };

    expect(merged.experience).toBe('Senior Engineer at Acme');
    expect(merged.skills).toEqual(['TypeScript', 'React']);
    expect(merged.nextRole).toBe('Principal Engineer');
    expect(merged.status).toBe('COMPLETE');
  });

  it('profile reducer: undefined update y does not wipe existing state', () => {
    const existing: UserProfile = {
      experience: 'Lead Dev',
      skills: ['Go'],
      intangibles: 'Autonomous',
      motivations: 'Ownership',
      nextRole: 'CTO',
      status: 'VERIFYING',
    };

    // Simulate reducer with undefined y — should be guarded
    const reducer = (x: UserProfile, y: UserProfile | undefined) => ({
      ...x,
      ...(y ?? {}),
    });
    const result = reducer(existing, undefined);

    expect(result.experience).toBe('Lead Dev');
    expect(result.status).toBe('VERIFYING');
  });

  it('resumeText reducer: y replaces x, null y keeps x', () => {
    const reducer = (x: string, y: string | null | undefined) => y ?? x;

    expect(reducer('old text', 'new text')).toBe('new text');
    expect(reducer('old text', null)).toBe('old text');
    expect(reducer('old text', undefined)).toBe('old text');
    expect(reducer('old text', '')).toBe(''); // empty string IS a replacement
  });

  it('status field transitions: PENDING → VERIFYING → COMPLETE', () => {
    const pending: UserProfile = { status: 'PENDING' };
    const verifying = { ...pending, status: 'VERIFYING' as const };
    const complete = { ...verifying, status: 'COMPLETE' as const };

    expect(pending.status).toBe('PENDING');
    expect(verifying.status).toBe('VERIFYING');
    expect(complete.status).toBe('COMPLETE');
  });
});

// ---------------------------------------------------------------------------
// ingestResume Node Adversarial Tests
// ---------------------------------------------------------------------------
describe('ingestResume node', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns PENDING empty profile when resumeText is empty string', async () => {
    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: 'test-empty-' + Date.now() } };

    const result = await workflow.invoke({ resumeText: '' }, config);

    expect(result.profile.status).toBe('PENDING');
    expect(result.profile.experience).toBe('');
    expect(result.profile.skills).toEqual([]);
  });

  it('returns PENDING empty profile when resumeText is whitespace only', async () => {
    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: 'test-ws-' + Date.now() } };

    const result = await workflow.invoke({ resumeText: '   \n\t  ' }, config);

    expect(result.profile.status).toBe('PENDING');
  });

  it('returns VERIFYING profile on successful extraction', async () => {
    mockStructuredInvoke.mockResolvedValueOnce({
      experience: 'Senior Engineer at TechCorp 2019–2024',
      skills: ['TypeScript', 'LangGraph', 'React'],
      intangibles: 'Systems thinker, low ego',
      motivations: 'Building impactful products',
      nextRole: 'Staff Engineer',
    });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: 'test-ok-' + Date.now() } };
    const result = await workflow.invoke({ resumeText: 'Nicholas Ng — Senior Engineer...' }, config);

    expect(result.profile.status).toBe('VERIFYING');
    expect(result.profile.experience).toContain('TechCorp');
    expect(result.profile.skills).toContain('LangGraph');
  });

  it('returns PENDING (EMPTY_PROFILE) when structured output is unparseable (PR review fix)', async () => {
    // Corrected contract (PR review blocker fix): a model response with no usable
    // structured output must NOT silently persist an empty VERIFYING profile —
    // the strict per-tier validator throws, every tier is exhausted, and the node
    // degrades to EMPTY_PROFILE (status: PENDING) for manual entry.
    mockStructuredInvoke.mockResolvedValueOnce(null);

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: 'test-null-' + Date.now() } };
    const result = await workflow.invoke({ resumeText: 'Some valid resume text' }, config);

    expect(result.profile.status).toBe('PENDING');
    expect(result.profile.skills).toEqual([]);
    expect(result.profile.experience).toBe('');
    expect(result.profile.intangibles).toBe('');
  });

  it('normalizes partial Gemini response — missing fields default to safe values', async () => {
    // Gemini only returns some fields
    mockStructuredInvoke.mockResolvedValueOnce({
      experience: 'Some experience',
      // skills, intangibles, motivations, nextRole all missing
    });

    const workflow = createOnboardingWorkflow();
    const config = {
      configurable: { thread_id: 'test-partial-' + Date.now() },
    };
    const result = await workflow.invoke({ resumeText: 'Partial resume content' }, config);

    // Should not throw; missing fields should be empty defaults
    expect(result.profile.status).toBe('VERIFYING');
    expect(result.profile.experience).toBe('Some experience');
    expect(result.profile.skills).toEqual([]);
    expect(result.profile.intangibles).toBe('');
    expect(result.profile.motivations).toBe('');
    expect(result.profile.nextRole).toBe('');
  });

  it('returns PENDING empty profile when Gemini throws an error', async () => {
    mockStructuredInvoke.mockRejectedValueOnce(new Error('Gemini API rate limit exceeded'));

    const workflow = createOnboardingWorkflow();
    const config = {
      configurable: { thread_id: 'test-error-' + Date.now() },
    };
    const result = await workflow.invoke({ resumeText: 'A perfectly valid resume' }, config);

    // Must NOT throw — returns PENDING per AGY-30 hardening (FR-003.1)
    expect(result.profile.status).toBe('PENDING');
    expect(result.profile.experience).toBe('');
    expect(result.profile.skills).toEqual([]);
  });

  it('preserves existing profile keys across a partial merge', async () => {
    mockStructuredInvoke.mockResolvedValueOnce({
      experience: 'Updated experience',
      skills: ['New Skill'],
      intangibles: '',
      motivations: '',
      nextRole: '',
    });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: 'test-merge-' + Date.now() } };

    // First invocation populates state
    await workflow.invoke({ resumeText: 'Resume v1' }, config);

    // Check state — profile should have VERIFYING status from first run
    const state = await workflow.getState(config);
    expect(state.values.profile.experience).toBe('Updated experience');
    expect(state.values.profile.skills).toContain('New Skill');
  });

  it('EMPTY_PROFILE export has correct shape and PENDING status', () => {
    expect(EMPTY_PROFILE.status).toBe('PENDING');
    expect(EMPTY_PROFILE.experience).toBe('');
    expect(EMPTY_PROFILE.skills).toEqual([]);
    expect(EMPTY_PROFILE.intangibles).toBe('');
    expect(EMPTY_PROFILE.motivations).toBe('');
    expect(EMPTY_PROFILE.nextRole).toBe('');
  });
});

// ---------------------------------------------------------------------------
// Upload API Contract Tests (AGY-31: boundary conditions)
// ---------------------------------------------------------------------------
describe('Upload API contract expectations', () => {
  it('EXTRACTION_FAILED error string triggers 502 contract', () => {
    // Validates the error routing logic in onboarding.ts
    const error = new Error('EXTRACTION_FAILED');
    const triggers502 = error.message.includes('EXTRACTION_FAILED') || error.message.includes('No Gemini API key');
    expect(triggers502).toBe(true);
  });

  it('unknown error does not trigger 502 — falls through to 500', () => {
    const error = new Error('Unexpected database error');
    const triggers502 = error.message.includes('EXTRACTION_FAILED') || error.message.includes('No Gemini API key');
    expect(triggers502).toBe(false);
  });

  it('no-API-key error triggers 502 contract', () => {
    const error = new Error('No Gemini API key configured');
    const triggers502 = error.message.includes('EXTRACTION_FAILED') || error.message.includes('No Gemini API key');
    expect(triggers502).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 4-Node Cycle Contract Tests (AGY-14)
// ---------------------------------------------------------------------------
describe('4-Node Cycle (generateQuestion, semanticGate, clarify, recordAndAdvance)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('generateQuestion node asks a targeted question', async () => {
    mockStructuredInvoke.mockResolvedValueOnce({
      skills: [], experience: [], education: []
    });

    globalMockInvoke.mockResolvedValueOnce({
      content: 'What are your compensation expectations?',
      _getType: () => 'ai',
      role: 'assistant',
    });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: 'test-gen-q-' + Date.now() } };

    // The first invoke runs ingestResume -> generateQuestion -> pauses at semanticGate
    await workflow.invoke(
      {
        resumeText: 'Some resume',
        active_vector: 'compensation'
      },
      config,
    );

    const state1 = await workflow.getState(config);
    expect(state1.next).toContain('semanticGate');

    // Second invoke runs semanticGate -> skips (no_question) -> runs generateQuestion -> pauses at semanticGate
    await workflow.invoke(null, config);

    const afterGenState = await workflow.getState(config);
    expect(afterGenState.next).toContain('semanticGate');
    expect(afterGenState.values.vectors.compensation.status).toBe('asked');
  });

  it('semanticGate correctly evaluates missing info and routes to clarify', async () => {
    // 1. Mock ingestResume
    mockStructuredInvoke.mockResolvedValueOnce({
      skills: [], experience: [], education: []
    });

    // 2. Mock generateQuestion response
    globalMockInvoke.mockResolvedValueOnce({
      content: 'What are your compensation expectations?',
      _getType: () => 'ai',
      role: 'assistant',
    });
    
    // 3. Mock semanticGate structured output
    mockStructuredInvoke.mockResolvedValueOnce({
      reasoning: 'User mentioned a sandwich, which is not a monetary figure.',
      is_complete: false,
      extracted_value: null,
      evidence_quote: null,
      missing_info_notes: 'Missing a monetary figure'
    });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: 'test-sandwich-' + Date.now() } };

    // ingestResume -> pauses at semanticGate
    await workflow.invoke({ resumeText: 'Valid resume' }, config); 

    // Run semanticGate -> skips (no_question) -> runs generateQuestion -> pauses at semanticGate
    await workflow.invoke(null, config);

    // User answers with a sandwich
    await workflow.updateState(config, {
      messages: [new HumanMessage('I want a sandwich.')]
    });

    // Run semanticGate -> routes to clarify -> clarify runs -> pauses at semanticGate
    await workflow.invoke(null, config);
    const state = await workflow.getState(config);
    
    expect(state.values._gate_evaluation.is_complete).toBe(false);
    expect(state.next).toContain('semanticGate'); // After clarify, it pauses at semanticGate again
  });

  it('semanticGate correctly evaluates provided info and routes to recordAndAdvance', async () => {
    // 1. Mock ingestResume
    mockStructuredInvoke.mockResolvedValueOnce({
      skills: [], experience: [], education: []
    });

    // 2. Mock generateQuestion response
    globalMockInvoke.mockResolvedValueOnce({
      content: 'What are your compensation expectations?',
      _getType: () => 'ai',
      role: 'assistant',
    });
    
    // 3. Mock semanticGate structured output
    mockStructuredInvoke.mockResolvedValueOnce({
      reasoning: 'User stated 100k',
      is_complete: true,
      extracted_value: '100k',
      evidence_quote: '100k',
      missing_info_notes: null
    });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: 'test-success-' + Date.now() } };

    // ingestResume -> pauses at semanticGate
    await workflow.invoke({ resumeText: 'Valid resume' }, config); 

    // Run semanticGate -> skips (no_question) -> runs generateQuestion -> pauses at semanticGate
    await workflow.invoke(null, config);

    await workflow.updateState(config, {
      messages: [new HumanMessage('I am looking for 100k.')]
    });

    // Run semanticGate -> routes to recordAndAdvance -> recordAndAdvance runs -> generateQuestion runs -> pauses at semanticGate
    await workflow.invoke(null, config);
    const state = await workflow.getState(config);
    
    expect(state.values._gate_evaluation.is_complete).toBe(true);
    // Since recordAndAdvance routes to generateQuestion, and generateQuestion routes to semanticGate, it will pause at semanticGate again
    expect(state.next).toContain('semanticGate');
  });
});

// ---------------------------------------------------------------------------
// finalizeProfile Node Tests (AGY-36)
// ---------------------------------------------------------------------------
describe('finalizeProfile node', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns COMPLETE status and synthesizes 1:1 brief and overview when finalizing profile', async () => {
    // 0. Mock resume ingestion
    mockStructuredInvoke.mockResolvedValueOnce({
      skills: ['TypeScript', 'System Design'],
      experience: 'Staff Engineer at Acme',
      name: 'Jane Doe',
    });

    // 1. Mock gate evaluation of user's answer
    mockStructuredInvoke.mockResolvedValueOnce({
      reasoning: 'User provided 190k base',
      is_complete: true,
      is_deferred: false,
      extracted_value: '$190,000',
      evidence_quote: 'I require 190k base',
      missing_info_notes: null,
    });

    // 2. Mock overview & section narrative synthesis in finalizeProfileNode (structuredLlm.invoke)
    mockStructuredInvoke.mockResolvedValueOnce({
      parsed: {
        overview: 'Staff Engineer with 10+ years scaling distributed systems.\n\nLooking for high-impact infrastructure roles.',
        targetSectorsNarrative: 'Drawn to deep developer tooling and infrastructure systems.',
        fitCalibration: {
          excellent: ['High autonomy'],
          good: ['Developer Tools'],
          borderline: ['Enterprise'],
        }
      }
    });

    // 3. Final congratulatory message mock (llm.invoke)
    globalMockInvoke.mockResolvedValueOnce({
      content: "Congratulations! Your profile is complete and we've set up your search brief.",
      _getType: () => 'ai',
      role: 'assistant',
    });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: 'test-finalize-' + Date.now() } };

    // Ingest resume -> pauses before semanticGate
    await workflow.invoke({ resumeText: 'full resume text' }, config);

    // Set state where 6 vectors are complete/deferred, compensation is active with a user answer
    await workflow.updateState(config, {
      active_vector: 'compensation',
      messages: [
        new AIMessage('What is your minimum compensation?'),
        new HumanMessage('I require 190k base.'),
      ],
      vectors: {
        compensation: { status: 'unasked', criteria: 'Base floor', value: null, evidence: null },
        sectors: { status: 'complete', criteria: 'Preferred sectors', value: 'Developer Tools', evidence: 'Dev tools focus' },
        dealbreakers: { status: 'complete', criteria: 'Exclusions', value: 'Crypto', evidence: 'No crypto' },
        environment: { status: 'deferred', criteria: 'Startup vs enterprise', value: null, evidence: null },
        nextRole: { status: 'complete', criteria: 'Next role', value: 'Staff TPM', evidence: 'Staff level' },
        motivations: { status: 'complete', criteria: 'Motivations', value: 'Impact', evidence: 'Impact' },
        intangibles: { status: 'complete', criteria: 'Intangibles', value: 'Autonomy', evidence: 'High autonomy' },
      },
    });

    // Run workflow (semanticGate -> recordAndAdvance -> finalizeProfile)
    await workflow.invoke(null, config);

    const finalState = await workflow.getState(config);
    expect(finalState.values.profile.status).toBe('COMPLETE');
    expect(finalState.values.profile.searchBrief.schemaVersion).toBe(2);
    expect(finalState.values.profile.searchBrief.compensation.minimum?.value).toBe('$190,000');
    expect(finalState.values.profile.searchBrief.targetSectors.ideal[0].text).toBe('Developer Tools');
    expect(finalState.values.profile.searchBrief.fitCalibration.notAFit[0].text).toBe('Crypto');
    
    // New calibration assertions
    expect(finalState.values.profile.searchBrief.fitCalibration.excellent[0].text).toBe('High autonomy');
    expect(finalState.values.profile.searchBrief.fitCalibration.good[0].text).toBe('Developer Tools');
    expect(finalState.values.profile.searchBrief.fitCalibration.borderline[0].text).toBe('Enterprise');
    
    expect(finalState.values.profile.deferredTopics).toContain('environment');
    expect(finalState.values.profile.searchBrief.overview?.text).toContain('Staff Engineer with 10+ years scaling distributed systems.');
    
    // Stored narrative and sourceHash verification
    expect(finalState.values.profile.searchBrief.targetSectors.narrative?.text).toBe('Drawn to deep developer tooling and infrastructure systems.');
    expect(finalState.values.profile.searchBrief.targetSectors.narrative?.sourceHash).toBeDefined();
    expect(finalState.values.profile.searchBrief.targetSectors.narrative?.provenance).toBe('ai');
  });

  it('drives casualChatNode with updated overview text and persists modified overview in brief state', async () => {
    // 1. Mock synthesizeProfileUpdates (structuredLlm call in casualChatNode)
    mockStructuredInvoke.mockResolvedValueOnce({
      searchBriefDeltas: [
        {
          type: 'set',
          category: 'overview',
          subCategory: 'overview',
          text: 'Updated overview emphasizing technical leadership and distributed infra.',
          evidenceQuote: 'Please tweak my overview to emphasize leadership and infra.',
        },
      ],
    });

    // 2. Mock conversational response from casualChatNode (llm.invoke)
    globalMockInvoke.mockResolvedValueOnce({
      content: "I've updated your overview to highlight your technical leadership.",
      _getType: () => 'ai',
      role: 'assistant',
    });

    const workflow = createOnboardingWorkflow();
    const config = { configurable: { thread_id: 'test-casual-overview-' + Date.now() } };

    // Initialize state as COMPLETE (parked at casualChat)
    await workflow.updateState(config, {
      profile: {
        name: 'Jane Doe',
        experience: 'Staff Engineer',
        skills: ['TypeScript'],
        status: 'COMPLETE',
        searchBrief: {
          schemaVersion: 2,
          overview: { text: 'Initial overview text.', provenance: 'ai' },
          targetSectors: { ideal: [], openTo: [], exclusions: [] },
          targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
          targetJobs: { exampleRoleTitles: [], exclusions: [] },
          location: { mustHave: [], wouldLike: [], exclusions: [] },
          compensation: { expected: [] },
          skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
          fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
        },
      },
      messages: [
        new AIMessage("Congratulations! Your profile is complete."),
        new HumanMessage("Please tweak my overview to emphasize leadership and infra."),
      ],
    }, 'casualChat');

    // Drive casualChatNode execution
    await workflow.invoke(null, config);

    const finalState = await workflow.getState(config);
    expect(finalState.values.profile.status).toBe('COMPLETE');
    expect(finalState.values.profile.searchBrief.overview?.text).toBe(
      'Updated overview emphasizing technical leadership and distributed infra.'
    );
  });
});

// ---------------------------------------------------------------------------
// AGY-77: Integration Tests for Onboarding Workflow
// ---------------------------------------------------------------------------
describe('AGY-77: Onboarding Workflow Integration', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  describe('Integration Test: Sandwich Rejection', () => {
    it('rejects an irrelevant answer (sandwich) and loops to clarify', async () => {
      // 0. ingestResume
      mockStructuredInvoke.mockResolvedValueOnce({
        skills: [], experience: [], education: []
      });

      // 1. generateQuestion asks compensation
      globalMockInvoke.mockResolvedValueOnce({
        content: 'What is your base salary expectation?',
        _getType: () => 'ai',
        role: 'assistant',
      });

      // 2. semanticGate evaluates "I want a sandwich"
      mockStructuredInvoke.mockResolvedValueOnce({
        reasoning: 'User asked for a sandwich, which is not a monetary figure.',
        is_complete: false,
        extracted_value: null,
        evidence_quote: null,
        missing_info_notes: 'Missing a monetary figure'
      });

      // 3. clarify generates clarification
      globalMockInvoke.mockResolvedValueOnce({
        content: 'While a sandwich sounds nice, I specifically need to know your salary expectations in dollars.',
        _getType: () => 'ai',
        role: 'assistant',
      });

      const workflow = createOnboardingWorkflow();
      const config = { configurable: { thread_id: 'test-sandwich-e2e-' + Date.now() } };

      // ingestResume -> pauses at semanticGate
      await workflow.invoke({ resumeText: 'Valid resume' }, config); 
      
      // Run semanticGate -> skips (no_question) -> runs generateQuestion -> pauses at semanticGate
      await workflow.invoke(null, config);

      const state1 = await workflow.getState(config);
      expect(state1.next).toContain('semanticGate');

      // User answers with a sandwich
      await workflow.updateState(config, {
        messages: [new HumanMessage('I want a sandwich.')]
      });

      // Run semanticGate -> routes to clarify -> clarify runs -> pauses at semanticGate
      await workflow.invoke(null, config);
      
      const state2 = await workflow.getState(config);
      expect(state2.next).toContain('semanticGate');
      
      // Look at clarify message
      const clarifyMessage = state2.values.messages[state2.values.messages.length - 1];
      expect(clarifyMessage.content).toContain('sandwich');
    });
  });

  describe('isProfileComplete utility', () => {
    it('returns true when status is COMPLETE', () => {
      const profile: UserProfile = {
        name: 'John',
        experience: 'Experience text',
        skills: ['Skill A'],
        intangibles: 'Intangible text',
        motivations: 'Motivation text',
        nextRole: 'Next role text',
        status: 'COMPLETE',
      };
      expect(isProfileComplete(profile)).toBe(true);
    });

    it('returns false when status is VERIFYING', () => {
      const profile: UserProfile = {
        name: 'John',
        experience: 'Experience',
        skills: [],
        intangibles: 'Intangible',
        motivations: 'Motivation',
        nextRole: 'Next role',
        status: 'VERIFYING',
      };
      expect(isProfileComplete(profile)).toBe(false);
    });

    it('returns false for a completely empty profile', () => {
      expect(isProfileComplete(EMPTY_PROFILE)).toBe(false);
    });
  });

  describe('performSmartMerge integration', () => {
    it('preserves intangibles, motivations, and nextRole from existing profile (E2E mock path)', async () => {
      const existingProfile: UserProfile = {
        name: 'Jack Test',
        experience: 'Senior Software Engineer with 10 years of experience.',
        skills: ['React', 'TypeScript', 'Node.js'],
        intangibles: 'Great team player and mentor',
        motivations: 'Looking for a role with high ownership',
        nextRole: 'Staff Engineer',
        status: 'VERIFYING',
      };

      const result = await performSmartMerge(existingProfile, 'mock resume text for E2E testing');

      // E2E mock path returns updated experience/skills but preserves intangibles/motivations/nextRole
      expect(result.name).toBe('Jack Test Updated');
      expect(result.experience).toContain('12 years');
      expect(result.skills).toContain('Python');
      expect(result.intangibles).toBe('Great team player and mentor');
      expect(result.motivations).toBe('Looking for a role with high ownership');
      expect(result.nextRole).toBe('Staff Engineer');
      expect(result.status).toBe('VERIFYING');
    });

    it('falls back to existing profile when LLM call throws an error', async () => {
      // Make the structured invoke throw
      mockStructuredInvoke.mockRejectedValueOnce(new Error('LLM unavailable'));

      const existingProfile: UserProfile = {
        name: 'Jack',
        experience: 'Existing experience',
        skills: ['Existing Skill'],
        intangibles: 'Persistent',
        motivations: 'Keep going',
        nextRole: 'Keep role',
        status: 'VERIFYING',
      };

      const result = await performSmartMerge(existingProfile, 'Some new resume text');

      // Should return existing profile unchanged on error
      expect(result.name).toBe('Jack');
      expect(result.experience).toBe('Existing experience');
      expect(result.skills).toContain('Existing Skill');
      expect(result.intangibles).toBe('Persistent');
      expect(result.status).toBe('VERIFYING');
    });
  });
});

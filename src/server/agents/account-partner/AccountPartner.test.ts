/**
 * AccountPartner.test.ts
 * T016 / US3 (AGY-174): Unit and workflow tests for job_context state reducer and prompt injection
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HumanMessage } from '@langchain/core/messages';
import { JobContextPayload } from '@/shared/types';
import { OnboardingStateAnnotation } from './AccountPartner';

// Mock dependencies
vi.mock('../../api/lib/firestore-admin', async () => {
  const { mockAdminDb } = await import('../../api/lib/firestore-mock');
  return { adminDb: mockAdminDb };
});

vi.mock('../../api/memoryService', () => ({
  MemoryService: {
    search: vi.fn().mockResolvedValue(''),
    add: vi.fn(),
  },
}));

const { mockLlmInvoke, mockStructuredInvoke } = vi.hoisted(() => ({
  mockLlmInvoke: vi.fn().mockResolvedValue({
    content: "I'd be glad to discuss the Principal Distributed Systems Engineer position at Temporal with you.",
    _getType: () => 'ai',
  }),
  mockStructuredInvoke: vi.fn().mockResolvedValue({
    parsed: null,
  }),
}));

vi.mock('@langchain/google-genai', () => {
  function MockChatGoogleGenerativeAI() {}
  MockChatGoogleGenerativeAI.prototype.invoke = mockLlmInvoke;
  MockChatGoogleGenerativeAI.prototype.withStructuredOutput = function () {
    return {
      invoke: mockStructuredInvoke,
      withFallbacks: function () {
        return this;
      },
    };
  };
  MockChatGoogleGenerativeAI.prototype.withFallbacks = function () {
    return this;
  };
  return {
    ChatGoogleGenerativeAI: MockChatGoogleGenerativeAI,
  };
});

describe('AccountPartner job_context State Annotation & Reducer (US3 / T016)', () => {
  const sampleJobContext: JobContextPayload = {
    identityHash: 'hash-temporal-101',
    title: 'Principal Distributed Systems Engineer',
    company: 'Temporal',
    location: 'Seattle, WA (Remote)',
    salaryBand: '$250,000 - $300,000',
    compositeScore: 94,
    keyRequirements: [
      '10+ years distributed systems experience',
      'Production consensus (Raft, Paxos)',
    ],
    keyRationales: [
      'Exceptional staff-level systems background matching core requirements.',
    ],
    backgroundFit: {
      strengths: [
        'Extensive distributed consensus experience with Go and Raft',
        'Demonstrated leadership across high-throughput streaming systems',
      ],
      gaps: [
        'No direct prior experience with Temporal TypeScript SDK internals',
      ],
    },
    descriptionSnippet: 'Temporal is looking for a Principal Engineer to scale workflow engines.',
  };

  it('job_context reducer: defaults to null when not provided', () => {
    const spec = (OnboardingStateAnnotation.spec as any).job_context;
    expect(spec).toBeDefined();
    const defaultVal = spec.initialValueFactory ? spec.initialValueFactory() : spec.default();
    expect(defaultVal).toBeNull();
  });

  it('job_context reducer: sets jobContext and preserves it across subsequent turns', () => {
    const spec = (OnboardingStateAnnotation.spec as any).job_context;
    const reducer = spec.operator || spec.reducer;

    // Initial turn with jobContext provided
    const turn1 = reducer(null, sampleJobContext);
    expect(turn1).toEqual(sampleJobContext);

    // Subsequent turn where jobContext is undefined (not sent)
    const turn2 = reducer(turn1, undefined);
    expect(turn2).toEqual(sampleJobContext);
  });

  it('job_context reducer: clears context when explicitly set to null', () => {
    const spec = (OnboardingStateAnnotation.spec as any).job_context;
    const reducer = spec.operator || spec.reducer;

    const active = reducer(null, sampleJobContext);
    expect(active).toEqual(sampleJobContext);

    const cleared = reducer(active, null);
    expect(cleared).toBeNull();
  });

  it('job_context reducer: replaces existing context when new role is selected', () => {
    const spec = (OnboardingStateAnnotation.spec as any).job_context;
    const reducer = spec.operator || spec.reducer;

    const role1 = reducer(null, sampleJobContext);
    const role2Payload: JobContextPayload = {
      identityHash: 'hash-figma-202',
      title: 'Staff Infrastructure Engineer',
      company: 'Figma',
      compositeScore: 88,
    };

    const updated = reducer(role1, role2Payload);
    expect(updated).toEqual(role2Payload);
    expect(updated.title).toBe('Staff Infrastructure Engineer');
    expect(updated.company).toBe('Figma');
  });
});

describe('casualChatNode deterministic <ACTIVE_JOB_CONTEXT> prompt injection (US3 / T016)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('injects immutable <ACTIVE_JOB_CONTEXT> block when job_context is present', async () => {
    const { AccountPartnerWorkflow } = await import('./AccountPartner');

    const jobContext: JobContextPayload = {
      identityHash: 'temporal-101',
      title: 'Principal Distributed Systems Engineer',
      company: 'Temporal',
      location: 'Remote',
      salaryBand: '$250,000 - $300,000',
      compositeScore: 94,
      keyRequirements: ['Raft consensus', 'High-throughput pipelines'],
      keyRationales: ['Matches distributed systems background'],
      backgroundFit: {
        strengths: ['10+ years systems engineering', 'Expert Go/C++'],
        gaps: ['No direct Temporal internals experience'],
      },
      descriptionSnippet: 'Scaling distributed orchestration systems.',
    };

    const state = {
      mode: 'chat',
      profile: {
        name: 'Alice Developer',
        status: 'COMPLETE' as const,
        experience: 'Staff Engineer at Stripe',
      },
      messages: [new HumanMessage("Let's discuss the Temporal role!")],
      job_context: jobContext,
    };

    // Invoke the workflow or graph directly (state routes to casualChat which is interrupted before)
    await AccountPartnerWorkflow.invoke(state, { configurable: { thread_id: 'test-thread-jc-1' } });
    // Resume execution into casualChat
    await AccountPartnerWorkflow.invoke(null, { configurable: { thread_id: 'test-thread-jc-1' } });

    // Assert that the LLM was invoked with the active job context block in the system prompt
    expect(mockLlmInvoke).toHaveBeenCalled();
    const callArgs = mockLlmInvoke.mock.calls[0][0];
    const systemPromptMsg = callArgs.find((m: any) => m.role === 'system');
    expect(systemPromptMsg).toBeDefined();

    const promptText = systemPromptMsg.content as string;
    expect(promptText).toContain('<ACTIVE_JOB_CONTEXT>');
    expect(promptText).toContain('Principal Distributed Systems Engineer');
    expect(promptText).toContain('Temporal');
    expect(promptText).toContain('94/100');
    expect(promptText).toContain('$250,000 - $300,000');
    expect(promptText).toContain('10+ years systems engineering');
    expect(promptText).toContain('No direct Temporal internals experience');
    expect(promptText).toContain('</ACTIVE_JOB_CONTEXT>');
  });

  it('omits <ACTIVE_JOB_CONTEXT> block when job_context is null or not provided', async () => {
    const { AccountPartnerWorkflow } = await import('./AccountPartner');

    const state = {
      mode: 'chat',
      profile: {
        name: 'Alice Developer',
        status: 'COMPLETE' as const,
      },
      messages: [new HumanMessage("Hello, let's talk about my career.")],
      job_context: null,
    };

    await AccountPartnerWorkflow.invoke(state, { configurable: { thread_id: 'test-thread-jc-2' } });
    await AccountPartnerWorkflow.invoke(null, { configurable: { thread_id: 'test-thread-jc-2' } });

    expect(mockLlmInvoke).toHaveBeenCalled();
    const callArgs = mockLlmInvoke.mock.calls[0][0];
    const systemPromptMsg = callArgs.find((m: any) => m.role === 'system');
    expect(systemPromptMsg).toBeDefined();

    const promptText = systemPromptMsg.content as string;
    expect(promptText).not.toContain('<ACTIVE_JOB_CONTEXT>');
  });
});

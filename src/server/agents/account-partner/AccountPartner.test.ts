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

const { mockLlmInvoke, mockStructuredInvoke, mockPhemeService } = vi.hoisted(() => ({
  mockLlmInvoke: vi.fn().mockResolvedValue({
    content: "I'd be glad to discuss the Principal Distributed Systems Engineer position at Temporal with you.",
    _getType: () => 'ai',
  }),
  mockStructuredInvoke: vi.fn().mockResolvedValue({
    parsed: null,
  }),
  mockPhemeService: {
    detectChatIntelligenceIntent: vi.fn().mockReturnValue({ type: 'NONE' }),
    getDossierForTopicOrEntity: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock('../market-pulse/phemeService', () => ({
  phemeService: mockPhemeService,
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

  it('injects <ACTIVE_MARKET_PULSE> block when market_context is present (T019)', async () => {
    const { AccountPartnerWorkflow } = await import('./AccountPartner');

    const state = {
      mode: 'chat',
      profile: {
        name: 'Bob Developer',
        status: 'COMPLETE' as const,
      },
      messages: [new HumanMessage('What is happening at Stripe?')],
      market_context: {
        briefingSummary: 'Stripe expanding Austin infrastructure platform team.',
        reportAgeDays: 2,
        isStale: false,
      },
    };

    await AccountPartnerWorkflow.invoke(state, { configurable: { thread_id: 'test-thread-mc-1' } });
    await AccountPartnerWorkflow.invoke(null, { configurable: { thread_id: 'test-thread-mc-1' } });

    expect(mockLlmInvoke).toHaveBeenCalled();
    const callArgs = mockLlmInvoke.mock.calls[0][0];
    const systemPromptMsg = callArgs.find((m: any) => m.role === 'system');
    const promptText = systemPromptMsg.content as string;

    expect(promptText).toContain('<ACTIVE_MARKET_PULSE>');
    expect(promptText).toContain('Stripe expanding Austin infrastructure platform team.');
    expect(promptText).toContain('</ACTIVE_MARKET_PULSE>');
  });

  it('injects <ACTIVE_DOSSIER_PLAYBOOK> and <STALE_DOSSIER_WARNING> via candidateId resolved from config.configurable.thread_id (CR-HIGH-1 / T032)', async () => {
    const { AccountPartnerWorkflow } = await import('./AccountPartner');

    const mockDossier = {
      topicOrEntity: 'Stripe',
      executiveSummary: 'Stripe infrastructure expansion and ledger restructuring.',
      isStale: true,
      sections: {
        standard: { heading: 'Standard', summary: 'Distributed transactions baseline.', bulletPoints: [] },
        modernEdge: { heading: 'Modern Edge', summary: 'FinOps cost attribution.', bulletPoints: [] },
        traps: { heading: 'Traps', summary: 'Ignoring multi-region consensus.', bulletPoints: [] },
        positioningPlaybook: {
          heading: 'Playbook',
          summary: 'Highlight multi-region ledger reconciliation.',
          bulletPoints: ['Demonstrate Raft consensus implementation.'],
        },
      },
    };

    mockPhemeService.getDossierForTopicOrEntity.mockResolvedValueOnce(mockDossier);

    const state = {
      mode: 'chat',
      profile: {
        name: 'Bob Developer',
        status: 'COMPLETE' as const,
      },
      messages: [new HumanMessage('Tell me about the dossier on Stripe')],
    };

    await AccountPartnerWorkflow.invoke(state, { configurable: { thread_id: 'candidate-user-789' } });
    await AccountPartnerWorkflow.invoke(null, { configurable: { thread_id: 'candidate-user-789' } });

    expect(mockPhemeService.getDossierForTopicOrEntity).toHaveBeenCalledWith(
      'candidate-user-789',
      expect.stringContaining('Stripe')
    );

    const callArgs = mockLlmInvoke.mock.calls[0][0];
    const systemPromptMsg = callArgs.find((m: any) => m.role === 'system');
    const promptText = systemPromptMsg.content as string;

    expect(promptText).toContain('<ACTIVE_DOSSIER_PLAYBOOK>');
    expect(promptText).toContain('Stripe infrastructure expansion and ledger restructuring.');
    expect(promptText).toContain('<STALE_DOSSIER_WARNING>');
    expect(promptText).toContain('This dossier is older than 30 days — would you like me to re-investigate?');
  });

  it('injects <ACTIVE_DOSSIER_PLAYBOOK> without <STALE_DOSSIER_WARNING> when dossier is fresh (isStale = false)', async () => {
    const { AccountPartnerWorkflow } = await import('./AccountPartner');

    const freshDossier = {
      topicOrEntity: 'Stripe',
      executiveSummary: 'Fresh Stripe infrastructure analysis.',
      isStale: false,
      sections: {
        standard: { heading: 'Standard', summary: 'Modern systems baseline.', bulletPoints: [] },
        modernEdge: { heading: 'Modern Edge', summary: 'FinOps attribution.', bulletPoints: [] },
        traps: { heading: 'Traps', summary: 'Consensus antipatterns.', bulletPoints: [] },
        positioningPlaybook: { heading: 'Playbook', summary: 'Ledger alignment.', bulletPoints: [] },
      },
    };

    mockPhemeService.getDossierForTopicOrEntity.mockResolvedValueOnce(freshDossier);

    const state = {
      mode: 'chat',
      profile: { name: 'Bob Developer', status: 'COMPLETE' as const },
      messages: [new HumanMessage('What is the latest playbook for Stripe?')],
    };

    await AccountPartnerWorkflow.invoke(state, { configurable: { thread_id: 'cand-fresh-1' } });
    await AccountPartnerWorkflow.invoke(null, { configurable: { thread_id: 'cand-fresh-1' } });

    const callArgs = mockLlmInvoke.mock.calls[0][0];
    const systemPromptMsg = callArgs.find((m: any) => m.role === 'system');
    const promptText = systemPromptMsg.content as string;

    expect(promptText).toContain('<ACTIVE_DOSSIER_PLAYBOOK>');
    expect(promptText).toContain('Fresh Stripe infrastructure analysis.');
    expect(promptText).not.toContain('<STALE_DOSSIER_WARNING>');
  });

  it('omits both <ACTIVE_DOSSIER_PLAYBOOK> and <STALE_DOSSIER_WARNING> when no dossier exists', async () => {
    const { AccountPartnerWorkflow } = await import('./AccountPartner');

    mockPhemeService.getDossierForTopicOrEntity.mockResolvedValueOnce(null);

    const state = {
      mode: 'chat',
      profile: { name: 'Bob Developer', status: 'COMPLETE' as const },
      messages: [new HumanMessage('Tell me about company without dossier')],
    };

    await AccountPartnerWorkflow.invoke(state, { configurable: { thread_id: 'cand-no-dossier-1' } });
    await AccountPartnerWorkflow.invoke(null, { configurable: { thread_id: 'cand-no-dossier-1' } });

    const callArgs = mockLlmInvoke.mock.calls[0][0];
    const systemPromptMsg = callArgs.find((m: any) => m.role === 'system');
    const promptText = systemPromptMsg.content as string;

    expect(promptText).not.toContain('<ACTIVE_DOSSIER_PLAYBOOK>');
    expect(promptText).not.toContain('<STALE_DOSSIER_WARNING>');
  });

  it('multi-turn: dossier appears in a later turn on the same thread', async () => {
    const { AccountPartnerWorkflow } = await import('./AccountPartner');

    const threadId = 'multiturn-dossier-thread-1';

    // Turn 1: No dossier requested or found
    mockPhemeService.getDossierForTopicOrEntity.mockResolvedValueOnce(null);

    const stateTurn1 = {
      mode: 'chat',
      profile: { name: 'Alice Developer', status: 'COMPLETE' as const },
      messages: [new HumanMessage('Hi Atlas, how is my job search going?')],
    };

    await AccountPartnerWorkflow.invoke(stateTurn1, { configurable: { thread_id: threadId } });
    await AccountPartnerWorkflow.invoke(null, { configurable: { thread_id: threadId } });

    // Verify Turn 1 has no dossier injected
    expect(mockLlmInvoke).toHaveBeenCalledTimes(1);
    const turn1Args = mockLlmInvoke.mock.calls[0][0];
    const turn1SystemPrompt = turn1Args.find((m: any) => m.role === 'system').content as string;
    expect(turn1SystemPrompt).not.toContain('<ACTIVE_DOSSIER_PLAYBOOK>');
    mockLlmInvoke.mockClear();

    // Turn 2: User asks about Stripe in subsequent message on same thread
    const mockDossier = {
      topicOrEntity: 'Stripe',
      executiveSummary: 'Stripe platform expansion dossier.',
      isStale: false,
      sections: {
        standard: { heading: 'Standard', summary: 'Standards', bulletPoints: [] },
        modernEdge: { heading: 'Modern Edge', summary: 'Edge', bulletPoints: [] },
        traps: { heading: 'Traps', summary: 'Traps', bulletPoints: [] },
        positioningPlaybook: { heading: 'Playbook', summary: 'Playbook', bulletPoints: [] },
      },
    };
    mockPhemeService.getDossierForTopicOrEntity.mockResolvedValueOnce(mockDossier);

    const stateTurn2 = {
      messages: [new HumanMessage('Show me the research playbook for Stripe')],
    };

    await AccountPartnerWorkflow.invoke(stateTurn2, { configurable: { thread_id: threadId } });
    await AccountPartnerWorkflow.invoke(null, { configurable: { thread_id: threadId } });

    // Verify Turn 2 now injects the dossier playbook
    expect(mockLlmInvoke).toHaveBeenCalledTimes(1);
    const turn2Args = mockLlmInvoke.mock.calls[0][0];
    const turn2SystemPrompt = turn2Args.find((m: any) => m.role === 'system').content as string;
    expect(turn2SystemPrompt).toContain('<ACTIVE_DOSSIER_PLAYBOOK>');
    expect(turn2SystemPrompt).toContain('Stripe platform expansion dossier.');
  });

  it('multi-turn: market_context set in turn 1 is preserved in turn 2 when omitted from update', async () => {
    const { AccountPartnerWorkflow } = await import('./AccountPartner');

    const threadId = 'multiturn-market-context-thread';

    // Turn 1: market_context provided
    const stateTurn1 = {
      mode: 'chat',
      profile: { name: 'Alice Developer', status: 'COMPLETE' as const },
      messages: [new HumanMessage('Hello, any updates?')],
      market_context: {
        briefingSummary: 'Figma hiring senior platform engineers for design systems.',
        reportAgeDays: 1,
        isStale: false,
      },
    };

    await AccountPartnerWorkflow.invoke(stateTurn1, { configurable: { thread_id: threadId } });
    await AccountPartnerWorkflow.invoke(null, { configurable: { thread_id: threadId } });

    expect(mockLlmInvoke).toHaveBeenCalledTimes(1);
    const turn1Args = mockLlmInvoke.mock.calls[0][0];
    const turn1SystemPrompt = turn1Args.find((m: any) => m.role === 'system').content as string;
    expect(turn1SystemPrompt).toContain('<ACTIVE_MARKET_PULSE>');
    expect(turn1SystemPrompt).toContain('Figma hiring senior platform engineers for design systems.');
    mockLlmInvoke.mockClear();

    // Turn 2: message sent without market_context (omitted)
    const stateTurn2 = {
      messages: [new HumanMessage('What should I emphasize in my interview?')],
    };

    await AccountPartnerWorkflow.invoke(stateTurn2, { configurable: { thread_id: threadId } });
    await AccountPartnerWorkflow.invoke(null, { configurable: { thread_id: threadId } });

    expect(mockLlmInvoke).toHaveBeenCalledTimes(1);
    const turn2Args = mockLlmInvoke.mock.calls[0][0];
    const turn2SystemPrompt = turn2Args.find((m: any) => m.role === 'system').content as string;
    expect(turn2SystemPrompt).toContain('<ACTIVE_MARKET_PULSE>');
    expect(turn2SystemPrompt).toContain('Figma hiring senior platform engineers for design systems.');
  });
});

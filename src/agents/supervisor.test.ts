import { describe, it, expect, vi } from 'vitest';
import { SupervisorWorkflow } from './supervisor';

vi.mock('../api/lib/firestore-admin', async () => {
  const { mockAdminDb } = await import('../api/lib/firestore-mock');
  return {
    adminDb: mockAdminDb,
  };
});

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  setDoc: vi.fn(),
  getDoc: vi.fn().mockResolvedValue({ exists: () => false }),
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
  getFirestore: vi.fn(),
}));

describe('Supervisor Workflow', () => {
  it('should route to Researcher agent', async () => {
    // Initial state
    const initialState = {
      user_context: 'Research AI memory systems',
      routing_history: [],
      agent_outputs: {},
    };

    // Invoke workflow
    const result = await SupervisorWorkflow.invoke(initialState, { configurable: { thread_id: 'test-thread' } });

    // It should have routed to Researcher and completed
    expect(result.routing_history).toContain('Researcher');
  });

  it('should break loops if routing_history exceeds 5', async () => {
    const initialState = {
      user_context: 'Infinite loop test',
      routing_history: ['A', 'B', 'C', 'D', 'E', 'F'],
      agent_outputs: {},
    };

    const result = await SupervisorWorkflow.invoke(initialState, { configurable: { thread_id: 'test-thread-2' } });

    // Assuming the supervisor explicitly routes to a terminal node or errors out
    // Let's assert it adds 'HumanReview' or ends
    expect(result.routing_history).not.toContain('Researcher');
  });

  it('should consume human_feedback and allow subsequent turns to run', async () => {
    const thread_id = 'test-thread-resume';
    const config = { configurable: { thread_id } };

    // 1. Force a loop-park by seeding a long routing_history
    await SupervisorWorkflow.invoke(
      {
        user_context: 'Test resume',
        routing_history: ['A', 'B', 'C', 'D', 'E', 'F'],
        agent_outputs: {},
      },
      config,
    );

    // 2. Inject approval and resume
    await SupervisorWorkflow.updateState(
      config,
      {
        human_feedback: { action: 'approve' },
      },
      'HumanReview',
    );

    const resumedResult = await SupervisorWorkflow.invoke(null, config);
    expect(resumedResult.routing_history).toContain('SupervisorRoutingDecision:approve');

    // 3. Next turn — simulate exactly what /api/chat does (reset sentinels)
    const nextTurnResult = await SupervisorWorkflow.invoke(
      {
        messages: [{ role: 'user', content: 'new request' }],
        human_feedback: null,
        routing_history: ['__RESET__'],
        agent_outputs: { __RESET__: true },
      },
      config,
    );

    // human_feedback cleared, Researcher ran, agent_outputs populated
    expect(nextTurnResult.human_feedback).toBeNull();
    expect(nextTurnResult.routing_history).toContain('Researcher');
    expect(nextTurnResult.agent_outputs?.Researcher).toBeDefined();
  });

  it('multi-turn regression: Researcher runs on every turn, not just the first', async () => {
    const thread_id = 'test-thread-multiturn';
    const config = { configurable: { thread_id } };

    const turnPayload = (msg: string) => ({
      messages: [{ role: 'user', content: msg }],
      human_feedback: null,
      routing_history: ['__RESET__'],
      agent_outputs: { __RESET__: true },
    });

    // Turn 1
    const turn1 = await SupervisorWorkflow.invoke(turnPayload('What is AI?'), config);
    expect(turn1.routing_history).toContain('Researcher');
    expect(turn1.agent_outputs?.Researcher).toBeDefined();

    // Turn 2 — same thread; stale agent_outputs from turn 1 must NOT short-circuit
    const turn2 = await SupervisorWorkflow.invoke(turnPayload('Tell me more'), config);
    expect(turn2.routing_history).toContain('Researcher');
    expect(turn2.agent_outputs?.Researcher).toBeDefined();

    // GAP 1 FIX: verify __RESET__ actually wiped history — not just that Researcher appears.
    // If the reducer ignored __RESET__ and concatenated, turn2 would have 2× the entries.
    expect(turn2.routing_history.length).toEqual(turn1.routing_history.length);

    // Turn 3 — verify loop breaker hasn't fired on a benign 3-turn conversation
    const turn3 = await SupervisorWorkflow.invoke(turnPayload('Summarise'), config);
    expect(turn3.routing_history).toContain('Researcher');
    expect(turn3.routing_history).not.toContain('HumanReview');
    // Still bounded — not accumulated across all 3 turns
    expect(turn3.routing_history.length).toEqual(turn1.routing_history.length);
  });

  it('stale agent_outputs short-circuit: WITHOUT __RESET__ the graph skips Researcher (documents the bug)', async () => {
    const config = { configurable: { thread_id: 'test-thread-stale-no-reset' } };

    // Seed the checkpointer with a populated Researcher output (simulates end of turn 1)
    await SupervisorWorkflow.updateState(config, {
      agent_outputs: { Researcher: { analysis: 'old stale result' } },
      routing_history: [],
      messages: [],
    });

    // Invoke WITHOUT reset sentinels — this is the broken pre-fix behaviour
    const result = await SupervisorWorkflow.invoke(
      {
        messages: [{ role: 'user', content: 'follow-up question' }],
      },
      config,
    );

    // shouldRoute:46 fires __end__ immediately because agent_outputs.Researcher is set
    expect(result.routing_history).not.toContain('Researcher');
  });

  it('stale agent_outputs short-circuit: WITH __RESET__ the fix prevents the skip (validates the fix)', async () => {
    const config = { configurable: { thread_id: 'test-thread-stale-with-reset' } };

    // Seed the same stale state
    await SupervisorWorkflow.updateState(config, {
      agent_outputs: { Researcher: { analysis: 'old stale result' } },
      routing_history: [],
      messages: [],
    });

    // Invoke WITH reset sentinels — the fixed /api/chat behaviour
    const result = await SupervisorWorkflow.invoke(
      {
        messages: [{ role: 'user', content: 'follow-up question' }],
        routing_history: ['__RESET__'],
        agent_outputs: { __RESET__: true },
      },
      config,
    );

    // Researcher runs fresh — stale output is gone
    expect(result.routing_history).toContain('Researcher');
    expect(result.agent_outputs?.Researcher).toBeDefined();
  });

  it('modify resume: routes to Researcher first, then re-parks for re-review (documents intentional behavior)', async () => {
    const config = { configurable: { thread_id: 'test-thread-modify-resume' } };

    // 1. Send a message that triggers the HITL substring check
    await SupervisorWorkflow.invoke(
      {
        messages: [{ role: 'user', content: 'critical email: please draft a reply' }],
        routing_history: ['__RESET__'],
        agent_outputs: { __RESET__: true },
      },
      config,
    );

    // 2. Resume with 'modify' — mirror what /chat/resume does:
    //    prepend payload into user_context so Researcher actually receives it
    const payload = 'make it more formal';
    const currentState = await SupervisorWorkflow.getState(config);
    const existing = currentState.values?.user_context ?? '';
    await SupervisorWorkflow.updateState(
      config,
      {
        human_feedback: { action: 'modify', payload },
        user_context: `[Modification request: ${payload}]\n${existing}`,
      },
      'HumanReview',
    );

    let modifyResult: any;
    try {
      modifyResult = await SupervisorWorkflow.invoke(null, config);
    } catch {
      modifyResult = await SupervisorWorkflow.getState(config);
    }

    // Key assertion: 'modify' routed to Researcher FIRST (not an immediate re-park)
    const history = modifyResult?.values?.routing_history ?? modifyResult?.routing_history ?? [];
    expect(history).toContain('SupervisorRoutingDecision:modify');
    expect(history).toContain('Researcher');

    // Payload reached user_context — Researcher had access to the refinement instruction
    const ctx = modifyResult?.values?.user_context ?? modifyResult?.user_context ?? '';
    expect(ctx).toContain('[Modification request: make it more formal]');

    // 3. Approve terminates the loop
    await SupervisorWorkflow.updateState(
      config,
      {
        human_feedback: { action: 'approve' },
      },
      'HumanReview',
    );

    const finalResult = await SupervisorWorkflow.invoke(null, config);
    expect(finalResult.routing_history).toContain('SupervisorRoutingDecision:approve');
  });

  it('reject on loop-breaker park terminates immediately', async () => {
    const config = { configurable: { thread_id: 'test-thread-loop-breaker-reject' } };

    // 1. Force a loop-breaker park (requires > 5 routing steps)
    await SupervisorWorkflow.invoke(
      {
        messages: [{ role: 'user', content: 'a completely normal message' }],
        routing_history: ['__RESET__', 'A', 'B', 'C', 'D', 'E', 'F'],
      },
      config,
    );

    // 2. Resume with reject
    await SupervisorWorkflow.updateState(
      config,
      {
        human_feedback: { action: 'reject', payload: 'stop looping' },
      },
      'HumanReview',
    );

    const result = await SupervisorWorkflow.invoke(null, config);

    // 3. Assert it ends immediately and DOES NOT route to Researcher again
    const history = result.routing_history ?? [];
    expect(history).toContain('SupervisorRoutingDecision:reject');

    // The last node should be the reject decision, NOT Researcher
    const lastAfterReject = history[history.length - 1];
    expect(lastAfterReject).toBe('SupervisorRoutingDecision:reject');
  });
});

import { describe, it, expect, vi } from 'vitest';
import { SupervisorWorkflow } from './supervisor';

vi.mock('../api/lib/firestore-admin', async () => {
  const { mockAdminDb } = await import('../api/lib/firestore-mock');
  return {
    adminDb: mockAdminDb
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
      agent_outputs: {}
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
      agent_outputs: {}
    };

    const result = await SupervisorWorkflow.invoke(initialState, { configurable: { thread_id: 'test-thread-2' } });

    // Assuming the supervisor explicitly routes to a terminal node or errors out
    // Let's assert it adds 'HumanReview' or ends
    expect(result.routing_history).not.toContain('Researcher');
  });

  it('should consume human_feedback and allow subsequent turns to run', async () => {
    // 1. Initial run: hits a loop, routes to HumanReview
    const thread_id = 'test-thread-resume';
    const config = { configurable: { thread_id } };
    const initialState = {
      user_context: 'Test resume',
      routing_history: ['A', 'B', 'C', 'D', 'E', 'F'],
      agent_outputs: {}
    };

    // The graph runs and hits the HumanReview interrupt because routing_history > 5
    await SupervisorWorkflow.invoke(initialState, config);

    // 2. Resume with approval
    await SupervisorWorkflow.updateState(config, {
      human_feedback: { action: 'approve' }
    }, 'HumanReview');

    const resumedResult = await SupervisorWorkflow.invoke(null, config);
    // It should have routed to __end__ because it was approved
    expect(resumedResult.routing_history).toContain('SupervisorRoutingDecision:approve');

    // 3. Next turn: send a new message. We MUST pass human_feedback: null to clear it
    const nextTurnResult = await SupervisorWorkflow.invoke({
      messages: [{ role: 'user', content: 'new request' }],
      human_feedback: null
    }, config);

    // Should clear the feedback and route back to Researcher
    expect(nextTurnResult.human_feedback).toBeNull();
    expect(nextTurnResult.routing_history).toContain('Researcher');
  });
});

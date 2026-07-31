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
    // Depending on implementation, we might just assert it stops without calling Researcher
    // Let's assert it adds 'HumanReview' or ends
    expect(result.routing_history).not.toContain('Researcher');
  });
});

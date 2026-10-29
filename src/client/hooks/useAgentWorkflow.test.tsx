/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { WorkflowStateProvider, useWorkflowState } from './useAgentWorkflow';

function Probe() {
  const { workflowThreadId, setWorkflowThreadId, clearWorkflowState } = useWorkflowState();
  return (
    <div>
      <span data-testid="thread">{workflowThreadId ?? 'null'}</span>
      <button onClick={() => setWorkflowThreadId('thread-1')}>set</button>
      <button onClick={() => clearWorkflowState()}>clear</button>
    </div>
  );
}

describe('WorkflowStateProvider', () => {
  it('starts with no thread id', () => {
    render(
      <WorkflowStateProvider>
        <Probe />
      </WorkflowStateProvider>,
    );

    expect(screen.getByTestId('thread').textContent).toBe('null');
  });

  it('sets and clears the thread id', () => {
    render(
      <WorkflowStateProvider>
        <Probe />
      </WorkflowStateProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'set' }));
    expect(screen.getByTestId('thread').textContent).toBe('thread-1');

    fireEvent.click(screen.getByRole('button', { name: 'clear' }));
    expect(screen.getByTestId('thread').textContent).toBe('null');
  });

  it('throws when the accessor is used outside the provider', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<Probe />)).toThrow(/must be used within a WorkflowStateProvider/);

    consoleError.mockRestore();
  });
});

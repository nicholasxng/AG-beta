import React, { useCallback, useMemo, useState } from 'react';

/**
 * Thread-scoped workflow state.
 *
 * This provider used to compose five hooks (job feed, drag/drop, assessment,
 * resume generation, application prep) into a ~45-field context. Production
 * read exactly three fields from it — the thread id and its reset — and the
 * `useWorkflowState` accessor had no production consumer at all. The five hooks
 * and their context fields were removed in the legacy-workflow cleanup; the
 * legacy graph they drove (`WorkflowService` + `/api/workflow/*`) had no live
 * caller either.
 *
 * Keep this surface minimal. If new workflow state is needed, add the consumer
 * first and prove it renders, otherwise the same dead composition returns.
 */
export interface WorkflowStateContextType {
  workflowThreadId: string | null;
  setWorkflowThreadId: React.Dispatch<React.SetStateAction<string | null>>;
  clearWorkflowState: () => void;
}

export const WorkflowStateContext = React.createContext<WorkflowStateContextType | null>(null);

export function WorkflowStateProvider({ children }: { children: React.ReactNode }) {
  const [workflowThreadId, setWorkflowThreadId] = useState<string | null>(null);

  const clearWorkflowState = useCallback(() => {
    setWorkflowThreadId(null);
  }, []);

  const value = useMemo(
    () => ({ workflowThreadId, setWorkflowThreadId, clearWorkflowState }),
    [workflowThreadId, clearWorkflowState],
  );

  return <WorkflowStateContext.Provider value={value}>{children}</WorkflowStateContext.Provider>;
}

export function useWorkflowState() {
  const context = React.useContext(WorkflowStateContext);
  if (!context) throw new Error('useWorkflowState must be used within a WorkflowStateProvider');
  return context;
}

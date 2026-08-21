import React, { createContext, useContext, useState } from 'react';
import { useModels, ModelOption } from './useModels';

export type { ModelOption };

export interface WorkflowUIContextType {
  showDiff: boolean;
  setShowDiff: React.Dispatch<React.SetStateAction<boolean>>;
  isTuningExpanded: boolean;
  setIsTuningExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  tuningTab: 'agents';
  setTuningTab: React.Dispatch<React.SetStateAction<'agents'>>;
  activeTuningAgent: 'assessment' | 'writer' | 'application';
  setActiveTuningAgent: React.Dispatch<React.SetStateAction<'assessment' | 'writer' | 'application'>>;
  availableModels: ModelOption[];
  setAvailableModels: React.Dispatch<React.SetStateAction<ModelOption[]>>;
}

export const WorkflowUIContext = createContext<WorkflowUIContextType | null>(null);

export const WorkflowUIProvider = ({ children }: { children: React.ReactNode }) => {
  const [showDiff, setShowDiff] = useState(false);
  const [isTuningExpanded, setIsTuningExpanded] = useState(false);
  const [tuningTab, setTuningTab] = useState<'agents'>('agents');
  const [activeTuningAgent, setActiveTuningAgent] = useState<'assessment' | 'writer' | 'application'>('assessment');
  const { availableModels, setAvailableModels } = useModels();

  const value = {
    showDiff,
    setShowDiff,
    isTuningExpanded,
    setIsTuningExpanded,
    tuningTab,
    setTuningTab,
    activeTuningAgent,
    setActiveTuningAgent,
    availableModels,
    setAvailableModels,
  };

  return <WorkflowUIContext.Provider value={value}>{children}</WorkflowUIContext.Provider>;
};

export const useWorkflowUI = (): WorkflowUIContextType => {
  const context = useContext(WorkflowUIContext);
  if (!context) {
    throw new Error('useWorkflowUI must be used within a WorkflowUIProvider');
  }
  return context;
};

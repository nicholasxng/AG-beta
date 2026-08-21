import React, { useState } from 'react';
import { type Job, type Assessment, type ApplicationMapping, type Step } from '../types';
export type { Step };

import { useAuth } from './useAuth';
import { useJobFeed } from './useJobFeed';
import { useDragDrop } from './useDragDrop';
import { useAssessment } from './useAssessment';
import { useResumeGen } from './useResumeGen';
import { usePrepApplication } from './usePrepApplication';

export interface WorkflowStateContextType {
  currentStep: Step;
  setCurrentStep: React.Dispatch<React.SetStateAction<Step>>;
  background: string;
  setBackground: React.Dispatch<React.SetStateAction<string>>;
  jobs: Job[];
  setJobs: React.Dispatch<React.SetStateAction<Job[]>>;
  assessedJobs: Job[];
  setAssessedJobs: React.Dispatch<React.SetStateAction<Job[]>>;
  assessments: Assessment[];
  setAssessments: React.Dispatch<React.SetStateAction<Assessment[]>>;
  selectedJobIndex: number | null;
  setSelectedJobIndex: React.Dispatch<React.SetStateAction<number | null>>;
  generatedResume: string;
  setGeneratedResume: React.Dispatch<React.SetStateAction<string>>;
  applicationMapping: ApplicationMapping | null;
  setApplicationMapping: React.Dispatch<React.SetStateAction<ApplicationMapping | null>>;
  droppedJob: Job | null;
  setDroppedJob: React.Dispatch<React.SetStateAction<Job | null>>;
  workflowThreadId: string | null;
  setWorkflowThreadId: React.Dispatch<React.SetStateAction<string | null>>;
  error: string | null;
  setError: React.Dispatch<React.SetStateAction<string | null>>;
  refreshJobs: () => Promise<void>;
  loadMoreJobs: () => void;
  allUnseenJobs: Job[];
  assessSpecificJob: (job: Job) => Promise<void>;
  generateResume: (index: number) => Promise<void>;
  prepApplication: () => Promise<void>;
  handleDragStart: (e: React.DragEvent, job: any) => void;
  handleDrop: (e: React.DragEvent) => void;
  handleDragOver: (e: React.DragEvent) => void;
  getJobId: (job: Job) => string;
  clearWorkflowState: () => void;
}

export const WorkflowStateContext = React.createContext<WorkflowStateContextType | null>(null);

export function WorkflowStateProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();

  const [currentStep, setCurrentStep] = useState<Step>('setup');
  const [workflowThreadId, setWorkflowThreadId] = useState<string | null>(null);
  const [background, setBackground] = useState('');
  const [error, setError] = useState<string | null>(null);

  const jobFeed = useJobFeed({ user, setError });
  const dragDrop = useDragDrop();
  const assessment = useAssessment({
    user,
    workflowThreadId,
    setWorkflowThreadId,
    background,
    setCurrentStep,
    setError,
    onAfterAssessment: () => dragDrop.resetDragDrop(),
  });
  const resumeGen = useResumeGen({
    workflowThreadId,
    assessedJobs: assessment.assessedJobs,
    setCurrentStep,
    setError,
  });
  const prepApp = usePrepApplication({ workflowThreadId, setCurrentStep, setError });

  const clearWorkflowState = () => {
    jobFeed.resetJobFeed();
    setBackground('');
    dragDrop.resetDragDrop();
    assessment.resetAssessment();
    resumeGen.resetResumeGen();
    prepApp.resetPrepApplication();
    setCurrentStep('setup');
    setWorkflowThreadId(null);
    setError(null);
  };

  const value: WorkflowStateContextType = {
    currentStep,
    setCurrentStep,
    workflowThreadId,
    setWorkflowThreadId,
    background,
    setBackground,
    error,
    setError,
    ...jobFeed,
    ...dragDrop,
    ...assessment,
    ...resumeGen,
    ...prepApp,
    clearWorkflowState,
  };

  return <WorkflowStateContext.Provider value={value}>{children}</WorkflowStateContext.Provider>;
}

export function useWorkflowState() {
  const context = React.useContext(WorkflowStateContext);
  if (!context) throw new Error('useWorkflowState must be used within a WorkflowStateProvider');
  return context;
}

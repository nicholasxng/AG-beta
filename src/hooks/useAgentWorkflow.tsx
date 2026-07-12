import React, { useState, useEffect } from "react";
import { progressStore } from "../lib/ProgressStore";
import { type Job, type Assessment, type ApplicationMapping, type AgentConfig, type Step } from "../types";
import { fetchJobsApi, startWorkflowStreamingApi, resumeWorkflowStreamingApi, resumeWorkflowJsonApi, readGoogleDocApi, createGoogleDocApi } from "../lib/apiClient";
import { collection, query, where, getDocs, setDoc, doc, serverTimestamp, QueryDocumentSnapshot, DocumentData } from "firebase/firestore";
import { db } from "../lib/auth";
import type { User } from "firebase/auth";
import { handleFirestoreError, OperationType } from "../lib/firestoreErrors";

export type { Step };

import { useAuth } from "./useAuth";
import { useSettings } from "./useSettings";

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
  fetchBackgroundFromDoc: () => Promise<void>;
  generateResume: (index: number) => Promise<void>;
  exportToGoogleDocs: () => Promise<void>;
  prepApplication: () => Promise<void>;
  handleDragStart: (e: React.DragEvent, job: any) => void;
  handleDrop: (e: React.DragEvent) => void;
  handleDragOver: (e: React.DragEvent) => void;
  getJobId: (job: Job) => string;
  clearWorkflowState: () => void;
}

export const WorkflowStateContext = React.createContext<WorkflowStateContextType | null>(null);

export function WorkflowStateProvider({ children }: { children: React.ReactNode }) {
  const { user, token } = useAuth();
  const { sheetId, docId, assessmentConfig, writerConfig, applicationConfig, saveSettings } = useSettings();

  const [currentStep, setCurrentStep] = useState<Step>('setup');
  const [background, setBackground] = useState('');
  const [jobs, setJobs] = useState<Job[]>([]);
  const [allUnseenJobs, setAllUnseenJobs] = useState<Job[]>([]);
  const [visibleJobsCount, setVisibleJobsCount] = useState(5);
  const [assessedJobs, setAssessedJobs] = useState<Job[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [selectedJobIndex, setSelectedJobIndex] = useState<number | null>(null);
  const [generatedResume, setGeneratedResume] = useState('');
  const [applicationMapping, setApplicationMapping] = useState<ApplicationMapping | null>(null);
  const [droppedJob, setDroppedJob] = useState<Job | null>(null);

  const [workflowThreadId, setWorkflowThreadId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const getJobId = (job: Job) => {
    return `${job.company || 'unknown'}-${job.title || 'untitled'}`.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase().slice(0, 100);
  };

  const refreshJobs = async () => {
    if (!sheetId) {
      setError("Please provide a Google Sheet ID.");
      return;
    }
    progressStore.setState({ isFetchingJobs: true, logs: ["Refreshing jobs from Google Sheet..."] });
    setError(null);
    try {
      const data = await fetchJobsApi(sheetId, token!);
      const { jobs: fetchedJobs } = data;

      const seenJobIds = new Set<string>();
      try {
        const q = query(collection(db, 'seen_jobs'), where('userId', '==', user?.uid));
        let querySnapshot;
        try {
          querySnapshot = await Promise.race([
            getDocs(q),
            new Promise<any>((_, reject) => setTimeout(() => reject(new Error("Firestore seen_jobs fetch timed out")), 3000))
          ]);
        } catch (innerErr) {
          handleFirestoreError(innerErr, OperationType.LIST, 'seen_jobs');
        }
        
        if (querySnapshot && querySnapshot.docs) {
          querySnapshot.docs.forEach((docSnap: QueryDocumentSnapshot<DocumentData>) => {
            const jId = docSnap.data().jobId;
            if (jId) seenJobIds.add(jId);
          });
        }
      } catch (err: any) {
        console.warn("Soft-failed to retrieve seen jobs from Firestore, using local storage fallback:", err.message);
      }

      // Merge local storage fallback
      try {
        const localSeen = JSON.parse(localStorage.getItem(`recruiter_seen_jobs_${user?.uid}`) || '[]');
        localSeen.forEach((id: string) => seenJobIds.add(id));
      } catch (e) {
        console.error("Local storage seen jobs parse fail:", e);
      }

      const newJobs = fetchedJobs.filter((job: any) => !seenJobIds.has(getJobId(job)));
      setAllUnseenJobs(newJobs);
      setJobs(newJobs.slice(0, 5));
      setVisibleJobsCount(5);
      progressStore.setState(prev => ({ logs: [...prev.logs, `Showing next ${Math.min(5, newJobs.length)} opportunities.`] }));
      saveSettings(sheetId, docId);
    } catch (err: any) {
      setError(err.message);
    } finally {
      progressStore.setState({ isFetchingJobs: false });
    }
  };

  const assessSpecificJob = async (job: Job) => {
    if (!background) {
      setError("Please provide your background first.");
      return;
    }
    progressStore.setState({
      isProcessing: true,
      logs: [`Assessing match for ${job.title}...`],
      progress: 5,
      status: "Reading job details...",
      estimatedTime: "~20s"
    });
    setError(null);
    
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 180000); // 3 minute timeout
    
    const newThreadId = crypto.randomUUID();
    setWorkflowThreadId(newThreadId);

    try {
      const result = await startWorkflowStreamingApi({
          thread_id: newThreadId,
          background,
          jobs: [job],
          llmConfig: { 
            primaryModel: assessmentConfig.model,
            fallbackModel: assessmentConfig.fallbackModel,
            useFallback: false,
            temperature: assessmentConfig.temperature,
            thinkingLevel: assessmentConfig.thinkingLevel
          }
      }, controller.signal, (chunk: string) => {
         progressStore.setState(prev => {
           let lastText = prev.logs[prev.logs.length - 1] || "";
           if (lastText.startsWith('STREAM:')) {
             lastText += chunk;
           } else {
             return {
               progress: Math.min(prev.progress + 0.3, 90),
               status: currentStep === 'resume' ? "Drafting tailored resume..." : "AI is analyzing alignment...",
               logs: [...prev.logs, 'STREAM:' + chunk]
             };
           }
           return {
             progress: Math.min(prev.progress + 0.3, 90),
             status: currentStep === 'resume' ? "Drafting tailored resume..." : "AI is analyzing alignment...",
             logs: [...prev.logs.slice(0, prev.logs.length - 1), lastText]
           };
         });
      });
      
      clearTimeout(timeoutId);
      
      if (!result) throw new Error("Connection closed abruptly.");
      if (result.error) throw new Error(result.error);
  
      // mark as seen resiliently
      const jobId = getJobId(job);
      try {
        try {
          await Promise.race([
            setDoc(doc(db, 'seen_jobs', `${user?.uid}_${jobId}`), {
              jobId,
              userId: user?.uid,
              status: 'assessed',
              processedAt: serverTimestamp()
            }),
            new Promise((_, reject) => setTimeout(() => reject(new Error("Firestore seen_jobs setDoc timed out")), 3000))
          ]);
        } catch (innerErr) {
          handleFirestoreError(innerErr, OperationType.WRITE, `seen_jobs/${user?.uid}_${jobId}`);
        }
      } catch (e: any) {
        try {
          const localSeen = JSON.parse(localStorage.getItem(`recruiter_seen_jobs_${user?.uid}`) || '[]');
          if (!localSeen.includes(jobId)) {
            localSeen.push(jobId);
            localStorage.setItem(`recruiter_seen_jobs_${user?.uid}`, JSON.stringify(localSeen));
          }
        } catch (err) {}
      }
  
      setAssessedJobs(result.jobs || [job]);
      setAssessments(result.assessments);
      setCurrentStep('assessment');
      progressStore.setState(prev => ({ logs: ["Assessment complete!"] }));
      setDroppedJob(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      progressStore.setState({ isProcessing: false });
    }
  };

  const fetchBackgroundFromDoc = async () => {
    if (!docId) {
      setError("Please provide a Google Doc ID.");
      return;
    }
    progressStore.setState({ isImporting: true, logs: ["Fetching background from Google Doc..."] });
    setError(null);
    try {
      const data = await readGoogleDocApi(docId, token!);
      setBackground(data.text);
      progressStore.setState(prev => ({ logs: [...prev.logs, "Background imported successfully."] }));
      saveSettings(sheetId, docId);
    } catch (err: any) {
      setError(err.message);
    } finally {
      progressStore.setState({ isImporting: false });
    }
  };

  const generateResume = async (index: number) => {
    setSelectedJobIndex(index);
    progressStore.setState({
      isProcessing: true,
      logs: ["Tailoring resume for specific job..."],
      progress: 10,
      status: "Tailoring resume bullets...",
      estimatedTime: "~20s"
    });
    setError(null);

    try {
      const result = await resumeWorkflowStreamingApi({
          thread_id: workflowThreadId,
          stateUpdates: { selectedJobIndex: index },
          llmConfig: { 
            primaryModel: writerConfig.model,
            fallbackModel: writerConfig.fallbackModel,
            useFallback: false,
            temperature: writerConfig.temperature,
            thinkingLevel: writerConfig.thinkingLevel
          }
      }, (chunk: string) => {
         progressStore.setState(prev => {
           let lastText = prev.logs[prev.logs.length - 1] || "";
           if (lastText.startsWith('STREAM:')) {
             lastText += chunk;
           } else {
             return {
               progress: Math.min(prev.progress + 0.3, 90),
               status: "Drafting tailored resume...",
               logs: [...prev.logs, 'STREAM:' + chunk]
             };
           }
           return {
             progress: Math.min(prev.progress + 0.3, 90),
             status: "Drafting tailored resume...",
             logs: [...prev.logs.slice(0, prev.logs.length - 1), lastText]
           };
         });
      });
      
      if (!result) throw new Error("Connection closed abruptly.");
      if (result.error) throw new Error(result.error);

      setGeneratedResume(result.generatedResume);
      progressStore.setState(prev => ({ logs: [...prev.logs, "Resume generated successfully."] }));
      setCurrentStep('resume');
    } catch (err: any) {
      setError(err.message);
    } finally {
      progressStore.setState({ isProcessing: false });
    }
  };

  const exportToGoogleDocs = async () => {
    if (selectedJobIndex === null || !generatedResume) return;
    progressStore.setState({
      isExporting: true,
      logs: ["Creating Google Doc..."],
      progress: 20,
      status: "Syncing with Google Drive...",
      estimatedTime: "~10s"
    });
    
    const job = assessedJobs[selectedJobIndex];
    const title = `Resume - ${job.company || 'Tailored'}`;

    try {
      const data = await createGoogleDocApi(title, generatedResume || "", token!);
      progressStore.setState(prev => ({ logs: [...prev.logs, "Google Doc created successfully!"] }));
      window.open(`https://docs.google.com/document/d/${data.documentId}/edit`, '_blank');
    } catch (err: any) {
      setError(`Failed to export: ${err.message}`);
    } finally {
      progressStore.setState({ isExporting: false });
    }
  };

  const prepApplication = async () => {
    progressStore.setState({
      isProcessing: true,
      logs: ["Preparing specialized application data..."],
      progress: 15,
      status: "Generating application field mapping...",
      estimatedTime: "~12s"
    });
    setError(null);

    try {
      const result = await resumeWorkflowJsonApi({
        thread_id: workflowThreadId,
        llmConfig: { 
          primaryModel: applicationConfig.model,
          fallbackModel: applicationConfig.fallbackModel,
          useFallback: false,
          temperature: applicationConfig.temperature,
          thinkingLevel: applicationConfig.thinkingLevel
        }
      });
      setApplicationMapping(result.applicationMapping);
      progressStore.setState(prev => ({ logs: [...prev.logs, "Application data ready."] }));
      setCurrentStep('application');
    } catch (err: any) {
      setError(err.message);
    } finally {
      progressStore.setState({ isProcessing: false });
    }
  };

  const clearWorkflowState = () => {
    setJobs([]);
    setAllUnseenJobs([]);
    setVisibleJobsCount(5);
    setBackground('');
    setCurrentStep('setup');
    setAssessedJobs([]);
    setAssessments([]);
    setSelectedJobIndex(null);
    setGeneratedResume('');
    setApplicationMapping(null);
    setDroppedJob(null);
    setWorkflowThreadId(null);
    setError(null);
  };

  const loadMoreJobs = () => {
    const nextCount = visibleJobsCount + 5;
    setJobs(allUnseenJobs.slice(0, nextCount));
    setVisibleJobsCount(nextCount);
  };

  const handleDragStart = (e: React.DragEvent, job: any) => {
    e.dataTransfer.setData('application/json', JSON.stringify(job));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const data = e.dataTransfer.getData('application/json');
    if (data) {
      const job = JSON.parse(data);
      setDroppedJob(job);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const value = {
    currentStep, setCurrentStep,
    background, setBackground,
    jobs, setJobs,
    assessedJobs, setAssessedJobs,
    assessments, setAssessments,
    selectedJobIndex, setSelectedJobIndex,
    generatedResume, setGeneratedResume,
    applicationMapping, setApplicationMapping,
    droppedJob, setDroppedJob,
    workflowThreadId, setWorkflowThreadId,
    error, setError,
    refreshJobs, loadMoreJobs, allUnseenJobs, assessSpecificJob, fetchBackgroundFromDoc, 
    generateResume, exportToGoogleDocs, prepApplication,
    handleDragStart, handleDrop, handleDragOver,
    getJobId, clearWorkflowState
  };

  return <WorkflowStateContext.Provider value={value}>{children}</WorkflowStateContext.Provider>;
}

export function useWorkflowState() {
  const context = React.useContext(WorkflowStateContext);
  if (!context) {
    throw new Error("useWorkflowState must be used within a WorkflowStateProvider");
  }
  return context;
}

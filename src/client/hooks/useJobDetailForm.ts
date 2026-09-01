import React, { useState, useRef, useEffect, useCallback } from 'react';
import { TrackedJobApplication, InterviewRound, ApplicationChecklistItem, PipelineStage } from '../types/jobs';

export function useJobDetailForm(
  job: TrackedJobApplication | null,
  onUpdateJob: (updated: TrackedJobApplication) => void,
  onClose: () => void
) {
  const [activeTab, setActiveTab] = useState<'fit' | 'tracker' | 'description'>('fit');
  const [newNote, setNewNote] = useState(job?.userNotes || '');
  const [targetSalaryInput, setTargetSalaryInput] = useState(job?.targetSalary || '');
  const [newTaskText, setNewTaskText] = useState('');
  const [newInterviewName, setNewInterviewName] = useState('');
  const [newInterviewDate, setNewInterviewDate] = useState('');
  const [newInterviewInterviewer, setNewInterviewInterviewer] = useState('');
  const [showAddInterview, setShowAddInterview] = useState(false);

  // Track last dispatched notes/salary to prevent duplicate PATCH requests on blur + close
  const lastSavedRef = useRef({
    notes: job?.userNotes || '',
    salary: job?.targetSalary || '',
  });

  // Sync inputs when active job changes
  useEffect(() => {
    if (job) {
      setNewNote(job.userNotes || '');
      setTargetSalaryInput(job.targetSalary || '');
      lastSavedRef.current = {
        notes: job.userNotes || '',
        salary: job.targetSalary || '',
      };
    }
  }, [job?.identityHash, job?.userNotes, job?.targetSalary]);

  // Helper to merge the latest unblurred input state into any outbound update
  const getLatestJobState = useCallback((): TrackedJobApplication | null => {
    if (!job) return null;
    return {
      ...job,
      userNotes: newNote,
      targetSalary: targetSalaryInput,
    };
  }, [job, newNote, targetSalaryInput]);

  const handleSaveNotes = useCallback(() => {
    if (!job) return;
    if (
      newNote !== lastSavedRef.current.notes ||
      targetSalaryInput !== lastSavedRef.current.salary
    ) {
      lastSavedRef.current = { notes: newNote, salary: targetSalaryInput };
      const latest = getLatestJobState();
      if (latest) onUpdateJob(latest);
    }
  }, [job, newNote, targetSalaryInput, getLatestJobState, onUpdateJob]);

  const handleClose = useCallback(() => {
    if (job) {
      // Keystroke safety: auto-save notes and salary on drawer close if modified and not yet saved
      if (
        newNote !== lastSavedRef.current.notes ||
        targetSalaryInput !== lastSavedRef.current.salary
      ) {
        lastSavedRef.current = { notes: newNote, salary: targetSalaryInput };
        const latest = getLatestJobState();
        if (latest) onUpdateJob(latest);
      }
    }
    onClose();
  }, [job, newNote, targetSalaryInput, getLatestJobState, onUpdateJob, onClose]);

  const handleStageChange = useCallback((newStage: PipelineStage) => {
    const latest = getLatestJobState();
    if (!latest) return;
    onUpdateJob({
      ...latest,
      stage: newStage,
      presentationStatus: newStage === 'inbox' ? 'PENDING_PRESENTATION' : 'PRESENTED',
    });
  }, [getLatestJobState, onUpdateJob]);

  const handleToggleChecklist = useCallback((id: string) => {
    const latest = getLatestJobState();
    if (!latest) return;
    const updatedChecklist = (latest.checklist || []).map((item: ApplicationChecklistItem) =>
      item.id === id ? { ...item, completed: !item.completed } : item,
    );
    onUpdateJob({
      ...latest,
      checklist: updatedChecklist,
    });
  }, [getLatestJobState, onUpdateJob]);

  const handleAddChecklistTask = useCallback((e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newTaskText.trim()) return;
    const latest = getLatestJobState();
    if (!latest) return;
    const newTask: ApplicationChecklistItem = {
      id: `task-${Date.now()}`,
      task: newTaskText.trim(),
      completed: false,
    };
    onUpdateJob({
      ...latest,
      checklist: [...(latest.checklist || []), newTask],
    });
    setNewTaskText('');
  }, [newTaskText, getLatestJobState, onUpdateJob]);

  const handleDeleteChecklistTask = useCallback((id: string) => {
    const latest = getLatestJobState();
    if (!latest) return;
    const updatedChecklist = (latest.checklist || []).filter((item: ApplicationChecklistItem) => item.id !== id);
    onUpdateJob({
      ...latest,
      checklist: updatedChecklist,
    });
  }, [getLatestJobState, onUpdateJob]);

  const handleAddInterview = useCallback((e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newInterviewName.trim()) return;
    const latest = getLatestJobState();
    if (!latest) return;
    const newRound: InterviewRound = {
      id: `iv-${Date.now()}`,
      name: newInterviewName.trim(),
      date: newInterviewDate.trim() || undefined,
      interviewerName: newInterviewInterviewer.trim() || undefined,
      status: 'scheduled',
    };
    onUpdateJob({
      ...latest,
      interviews: [...(latest.interviews || []), newRound],
    });
    setNewInterviewName('');
    setNewInterviewDate('');
    setNewInterviewInterviewer('');
    setShowAddInterview(false);
  }, [newInterviewName, newInterviewDate, newInterviewInterviewer, getLatestJobState, onUpdateJob]);

  const handleToggleInterviewStatus = useCallback((id: string) => {
    const latest = getLatestJobState();
    if (!latest) return;
    const updatedInterviews = (latest.interviews || []).map((iv: InterviewRound) =>
      iv.id === id
        ? {
            ...iv,
            status: (iv.status === 'completed' ? 'scheduled' : 'completed') as InterviewRound['status'],
          }
        : iv,
    );
    onUpdateJob({
      ...latest,
      interviews: updatedInterviews,
    });
  }, [getLatestJobState, onUpdateJob]);

  const handleDeleteInterview = useCallback((id: string) => {
    const latest = getLatestJobState();
    if (!latest) return;
    const updatedInterviews = (latest.interviews || []).filter((iv: InterviewRound) => iv.id !== id);
    onUpdateJob({
      ...latest,
      interviews: updatedInterviews,
    });
  }, [getLatestJobState, onUpdateJob]);

  return {
    activeTab,
    setActiveTab,
    newNote,
    setNewNote,
    targetSalaryInput,
    setTargetSalaryInput,
    newTaskText,
    setNewTaskText,
    newInterviewName,
    setNewInterviewName,
    newInterviewDate,
    setNewInterviewDate,
    newInterviewInterviewer,
    setNewInterviewInterviewer,
    showAddInterview,
    setShowAddInterview,
    handleSaveNotes,
    handleClose,
    handleStageChange,
    handleToggleChecklist,
    handleAddChecklistTask,
    handleDeleteChecklistTask,
    handleAddInterview,
    handleToggleInterviewStatus,
    handleDeleteInterview,
  };
}

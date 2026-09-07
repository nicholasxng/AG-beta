/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useJobDetailForm } from './useJobDetailForm';
import { createMockTrackedJob } from '../mocks/jobMocks';
import { TrackedJobApplication } from '../types/jobs';

describe('useJobDetailForm', () => {
  let onUpdateJob: Mock<(updated: TrackedJobApplication) => void>;
  let onClose: Mock<() => void>;

  beforeEach(() => {
    onUpdateJob = vi.fn<(updated: TrackedJobApplication) => void>();
    onClose = vi.fn<() => void>();
  });

  it('no-ops every handler when job is null', () => {
    const { result } = renderHook(() => useJobDetailForm(null, onUpdateJob, onClose));

    act(() => {
      result.current.setNewNote('nope');
      result.current.setNewTaskText('nope');
      result.current.handleSaveNotes();
      result.current.handleClose();
      result.current.handleStageChange('offer');
      result.current.handleToggleChecklist('c1');
      result.current.handleAddChecklistTask();
      result.current.handleDeleteChecklistTask('c1');
      result.current.handleAddInterview();
      result.current.handleToggleInterviewStatus('i1');
      result.current.handleDeleteInterview('i1');
    });

    expect(onUpdateJob).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('uses empty-array fallbacks for a minimal job missing ts and checklist/interviews', () => {
    const minimalJob = createMockTrackedJob({
      identityHash: 'minimal-1',
      targetSalary: undefined,
      userNotes: undefined,
      checklist: undefined,
      interviews: undefined,
    }) as unknown as TrackedJobApplication;

    const { result } = renderHook(() => useJobDetailForm(minimalJob, onUpdateJob, onClose));

    act(() => {
      result.current.handleToggleChecklist('missing');
    });

    expect(onUpdateJob).toHaveBeenLastCalledWith(expect.objectContaining({ checklist: [] }));

    act(() => {
      result.current.setNewTaskText('Write follow-up');
    });
    act(() => {
      result.current.handleAddChecklistTask();
    });

    const addCall = onUpdateJob.mock.calls[onUpdateJob.mock.calls.length - 1][0] as TrackedJobApplication;
    expect(addCall.checklist).toHaveLength(1);
    expect(addCall.checklist![0].task).toBe('Write follow-up');
    expect(addCall.checklist![0].completed).toBe(false);

    act(() => {
      result.current.setNewInterviewName('Hiring Manager Round');
      result.current.setNewInterviewDate('2026-09-01');
      result.current.setNewInterviewInterviewer('Jane Doe');
    });
    act(() => {
      result.current.handleAddInterview();
    });

    const interviewCall = onUpdateJob.mock.calls[onUpdateJob.mock.calls.length - 1][0] as TrackedJobApplication;
    expect(interviewCall.interviews).toHaveLength(1);
    expect(interviewCall.interviews![0]).toMatchObject({
      name: 'Hiring Manager Round',
      date: '2026-09-01',
      interviewerName: 'Jane Doe',
      status: 'scheduled',
    });

    act(() => {
      result.current.handleToggleInterviewStatus('missing');
      result.current.handleDeleteInterview('missing');
    });

    expect(onUpdateJob).toHaveBeenCalledWith(expect.objectContaining({ interviews: [] }));
  });

  it('ignores empty task and interview names without updating the job', () => {
    const job = createMockTrackedJob({ identityHash: 'full-1' });
    const { result } = renderHook(() => useJobDetailForm(job, onUpdateJob, onClose));

    const callsBefore = onUpdateJob.mock.calls.length;

    act(() => {
      result.current.handleAddChecklistTask();
      result.current.handleAddInterview();
    });

    expect(onUpdateJob.mock.calls.length).toBe(callsBefore);
  });

  it('does not dispatch an update when notes and salary are unchanged on save or close', () => {
    const job = createMockTrackedJob({ identityHash: 'full-2', userNotes: 'Existing note', targetSalary: '$200k' });
    const { result } = renderHook(() => useJobDetailForm(job, onUpdateJob, onClose));

    act(() => {
      result.current.setNewNote('Existing note');
      result.current.setTargetSalaryInput('$200k');
      result.current.handleSaveNotes();
      result.current.handleClose();
    });

    expect(onUpdateJob).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('dispatches an update when notes or salary change on save', () => {
    const job = createMockTrackedJob({ identityHash: 'full-5', userNotes: 'Old', targetSalary: '$100k' });
    const { result } = renderHook(() => useJobDetailForm(job, onUpdateJob, onClose));

    act(() => {
      result.current.setNewNote('New note');
    });
    act(() => {
      result.current.setTargetSalaryInput('$150k');
    });
    act(() => {
      result.current.handleSaveNotes();
    });

    expect(onUpdateJob).toHaveBeenCalledWith(expect.objectContaining({ userNotes: 'New note', targetSalary: '$150k' }));
  });

  it('marks the presentation status as PENDING_PRESENTATION when moving to inbox', () => {
    const job = createMockTrackedJob({ identityHash: 'full-3' });
    const { result } = renderHook(() => useJobDetailForm(job, onUpdateJob, onClose));

    act(() => {
      result.current.handleStageChange('inbox');
    });

    expect(onUpdateJob).toHaveBeenCalledWith(
      expect.objectContaining({ stage: 'inbox', presentationStatus: 'PENDING_PRESENTATION' }),
    );
  });

  it('toggles a completed interview back to scheduled', () => {
    const job = createMockTrackedJob({
      identityHash: 'full-4',
      interviews: [{ id: 'i1', name: 'Recruiter Screen', date: '2026-08-01', status: 'completed' as const }],
    });
    const { result } = renderHook(() => useJobDetailForm(job, onUpdateJob, onClose));

    act(() => {
      result.current.handleToggleInterviewStatus('i1');
    });

    const call = onUpdateJob.mock.calls[0][0] as TrackedJobApplication;
    expect(call.interviews![0].status).toBe('scheduled');
  });

  it('re-syncs local inputs when the active job changes', () => {
    const jobA = createMockTrackedJob({ identityHash: 'sync-a', userNotes: 'A notes', targetSalary: '$100k' });
    const jobB = createMockTrackedJob({ identityHash: 'sync-b', userNotes: 'B notes', targetSalary: '$200k' });

    const { result, rerender } = renderHook(
      ({ job }: { job: TrackedJobApplication | null }) => useJobDetailForm(job, onUpdateJob, onClose),
      { initialProps: { job: jobA } },
    );

    expect(result.current.newNote).toBe('A notes');
    expect(result.current.targetSalaryInput).toBe('$100k');

    rerender({ job: jobB });

    expect(result.current.newNote).toBe('B notes');
    expect(result.current.targetSalaryInput).toBe('$200k');
  });
});
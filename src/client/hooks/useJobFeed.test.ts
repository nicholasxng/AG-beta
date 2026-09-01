// Tests: Job feed list state management and job identifier utilities for matching engine
import { renderHook, act } from '@testing-library/react';
import { useJobFeed } from './useJobFeed';
import { describe, it, expect, vi, afterEach } from 'vitest';
import type { Job } from '../types';

// Mock getJobId from shared utils
vi.mock('@/shared/lib/jobUtils', () => ({
  getJobId: vi.fn((job) => job.id)
}));

describe('useJobFeed', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('initializes with empty jobs and returns required functions', () => {
    const { result } = renderHook(() => useJobFeed());
    expect(result.current.jobs).toEqual([]);
    expect(result.current.allUnseenJobs).toEqual([]);
    expect(typeof result.current.getJobId).toBe('function');
  });

  it('can set jobs directly', () => {
    const { result } = renderHook(() => useJobFeed());
    const mockJobs = [{ id: '1', title: 'Engineer' } as unknown as Job];

    act(() => {
      result.current.setJobs(mockJobs);
    });

    expect(result.current.jobs).toEqual(mockJobs);
  });

  it('refreshJobs is an async function that does not throw', async () => {
    const { result } = renderHook(() => useJobFeed());
    await act(async () => {
      await result.current.refreshJobs();
    });
    // Just verifying it executes safely
    expect(result.current.jobs).toEqual([]);
  });

  it('resetJobFeed clears jobs and resets state', () => {
    const { result } = renderHook(() => useJobFeed());

    // First set some jobs
    const mockJobs = [{ id: '1' } as unknown as Job];
    act(() => {
      result.current.setJobs(mockJobs);
    });

    expect(result.current.jobs).toEqual(mockJobs);

    // Then reset
    act(() => {
      result.current.resetJobFeed();
    });

    expect(result.current.jobs).toEqual([]);
    expect(result.current.allUnseenJobs).toEqual([]);
  });

  it('loadMoreJobs increments visible count but slices from empty allUnseenJobs initially', () => {
    const { result } = renderHook(() => useJobFeed());

    act(() => {
      result.current.loadMoreJobs();
    });

    // allUnseenJobs is empty, so jobs should still be empty
    expect(result.current.jobs).toEqual([]);
  });

  it('getJobId delegates to shared utility', () => {
    const { result } = renderHook(() => useJobFeed());
    const mockJob = { id: 'mock-id-123' } as unknown as Job;

    const id = result.current.getJobId(mockJob);
    expect(id).toBe('mock-id-123');
  });
});

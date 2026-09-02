/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, act, renderHook } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { useJobFeed } from './useJobFeed';
import type { User } from 'firebase/auth';
import type { Job } from '../types';

const mockUser = { uid: 'test-user' } as unknown as User;

function TestHarness({
  initialJobs = [],
  params = { user: mockUser, setError: vi.fn() },
}: {
  initialJobs?: any[];
  params?: { user?: User | null; setError?: (err: string | null) => void };
}) {
  const { jobs, setJobs, allUnseenJobs, refreshJobs, loadMoreJobs, getJobId, resetJobFeed } = useJobFeed(params);

  return (
    <div>
      <div data-testid="jobs-count">{jobs.length}</div>
      <div data-testid="unseen-count">{allUnseenJobs.length}</div>
      <div data-testid="first-job-id">{jobs[0] ? getJobId(jobs[0]) : ''}</div>
      <button onClick={() => setJobs(initialJobs)} data-testid="btn-populate">
        Populate
      </button>
      <button onClick={refreshJobs} data-testid="btn-refresh">
        Refresh
      </button>
      <button onClick={loadMoreJobs} data-testid="btn-load-more">
        Load More
      </button>
      <button onClick={resetJobFeed} data-testid="btn-reset">
        Reset
      </button>
    </div>
  );
}

describe('useJobFeed', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('initializes with empty jobs list', () => {
    render(<TestHarness />);
    expect(screen.getByTestId('jobs-count').textContent).toBe('0');
    expect(screen.getByTestId('unseen-count').textContent).toBe('0');
  });

  it('refreshJobs executes cleanly without error', async () => {
    render(<TestHarness />);
    await act(async () => {
      screen.getByTestId('btn-refresh').click();
    });
    expect(screen.getByTestId('jobs-count').textContent).toBe('0');
  });

  it('getJobId normalises company and title to slug', async () => {
    render(<TestHarness initialJobs={[{ company: 'Acme Corp!', title: 'Sr. Engineer' }]} />);

    await act(async () => {
      screen.getByTestId('btn-populate').click();
    });

    expect(screen.getByTestId('first-job-id').textContent).toBe('acme-corp--sr--engineer');
  });

  it('resetJobFeed clears populated jobs', async () => {
    render(<TestHarness initialJobs={[{ company: 'Acme', title: 'Engineer' }]} />);

    await act(async () => {
      screen.getByTestId('btn-populate').click();
    });
    expect(screen.getByTestId('jobs-count').textContent).toBe('1');

    await act(async () => {
      screen.getByTestId('btn-reset').click();
    });
    expect(screen.getByTestId('jobs-count').textContent).toBe('0');
  });

  // Tests: useJobFeed "loadMoreJobs" updates state correctly
  it('loadMoreJobs replaces jobs with slice of allUnseenJobs (which is empty)', async () => {
    render(<TestHarness initialJobs={[{ company: 'Acme', title: 'Engineer' }]} />);

    await act(async () => {
      screen.getByTestId('btn-populate').click();
    });
    expect(screen.getByTestId('jobs-count').textContent).toBe('1');

    await act(async () => {
      screen.getByTestId('btn-load-more').click();
    });

    // allUnseenJobs is empty, so jobs becomes empty
    expect(screen.getByTestId('jobs-count').textContent).toBe('0');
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

  it('getJobId delegates to shared utility', () => {
    const { result } = renderHook(() => useJobFeed());
    const mockJob = { company: 'Acme', title: 'Engineer' } as unknown as Job;

    const id = result.current.getJobId(mockJob);
    expect(id).toBe('acme-engineer');
  });
});

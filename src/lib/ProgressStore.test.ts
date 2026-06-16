import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { progressStore } from './ProgressStore';

describe('ProgressStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    progressStore.setState({
      progress: 0,
      status: '',
      estimatedTime: null,
      logs: [],
      isProcessing: false,
      isExporting: false,
      isImporting: false,
      isFetchingJobs: false,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('allows subscribing and unsubscribing to state changes', () => {
    const listener = vi.fn();
    const unsubscribe = progressStore.subscribe(listener);

    progressStore.setState({ status: 'Testing' });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ status: 'Testing' }));

    unsubscribe();
    progressStore.setState({ status: 'Testing 2' });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('auto-increments progress when isProcessing is true', () => {
    progressStore.setState({ isProcessing: true, estimatedTime: '~10s' });
    
    vi.advanceTimersByTime(1000);
    expect(progressStore.getState().progress).toBeGreaterThan(0);
    expect(progressStore.getState().estimatedTime).toBe('~9s');

    vi.advanceTimersByTime(1000);
    expect(progressStore.getState().estimatedTime).toBe('~8s');
  });

  it('stops auto-incrementing when processing stops', () => {
    progressStore.setState({ isProcessing: true });
    vi.advanceTimersByTime(1000);
    expect(progressStore.getState().progress).toBeGreaterThan(0);

    progressStore.setState({ isProcessing: false });
    // Progress is reset to 0 when processing stops
    expect(progressStore.getState().progress).toBe(0);
  });

  it('caps progress at 90% during auto-increment', () => {
    progressStore.setState({ isProcessing: true, progress: 89 });
    
    vi.advanceTimersByTime(2000); // multiple intervals
    
    expect(progressStore.getState().progress).toBeLessThanOrEqual(90);
  });
});

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { PhemeFtueBanner } from './PhemeFtueBanner';

describe('PhemeFtueBanner Component (FR-016 / AGY-227)', () => {
  const mockSelectSampleTopic = vi.fn();
  const testStorageKey = 'test_pheme_ftue_dismissed';

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('renders the 3 pillar capability cards and header initially', () => {
    render(
      <PhemeFtueBanner
        onSelectSampleTopic={mockSelectSampleTopic}
        storageKey={testStorageKey}
      />
    );

    expect(screen.getByTestId('pheme-ftue-banner')).toBeInTheDocument();
    expect(screen.getByText('Welcome to Market Intelligence')).toBeInTheDocument();
    expect(screen.getByText('Target Market Signals')).toBeInTheDocument();
    expect(screen.getByText('Commission Missions')).toBeInTheDocument();
    expect(screen.getByText('Pre-Interview Cheat Sheets')).toBeInTheDocument();
  });

  it('expands and collapses pillar detail callout on click', () => {
    render(
      <PhemeFtueBanner
        onSelectSampleTopic={mockSelectSampleTopic}
        storageKey={testStorageKey}
      />
    );

    // Initial state: no callout
    expect(screen.queryByTestId('pillar-detail-callout')).not.toBeInTheDocument();

    // Click Pillar 1
    const pillar1 = screen.getByTestId('pillar-card-1');
    fireEvent.click(pillar1);

    expect(screen.getByTestId('pillar-detail-callout')).toBeInTheDocument();
    expect(screen.getByText('Pillar 1: Ambient Market Signals')).toBeInTheDocument();

    // Click close button inside callout
    const closeBtn = screen.getByRole('button', { name: /Close preview/i });
    fireEvent.click(closeBtn);

    expect(screen.queryByTestId('pillar-detail-callout')).not.toBeInTheDocument();
  });

  it('triggers onSelectSampleTopic when a sample inquiry chip is clicked', () => {
    render(
      <PhemeFtueBanner
        onSelectSampleTopic={mockSelectSampleTopic}
        storageKey={testStorageKey}
      />
    );

    const workdayBtn = screen.getByRole('button', { name: /⚖️ Workday AI Lawsuit/i });
    fireEvent.click(workdayBtn);

    expect(mockSelectSampleTopic).toHaveBeenCalledWith(
      'Workday AI Screening Litigation (Mobley v. Workday)'
    );
  });

  it('dismisses the banner, sets localStorage, and renders minimized restore bar', () => {
    render(
      <PhemeFtueBanner
        onSelectSampleTopic={mockSelectSampleTopic}
        storageKey={testStorageKey}
      />
    );

    const dismissBtn = screen.getByRole('button', { name: /Got it, hide this/i });
    fireEvent.click(dismissBtn);

    expect(localStorage.getItem(testStorageKey)).toBe('true');
    expect(screen.queryByTestId('pheme-ftue-banner')).not.toBeInTheDocument();
    expect(screen.getByTestId('pheme-ftue-dismissed-bar')).toBeInTheDocument();
    expect(screen.getByText(/Pheme Guide dismissed/i)).toBeInTheDocument();
  });

  it('restores the full banner when clicking Re-open Guide in dismissed state', () => {
    localStorage.setItem(testStorageKey, 'true');

    render(
      <PhemeFtueBanner
        onSelectSampleTopic={mockSelectSampleTopic}
        storageKey={testStorageKey}
      />
    );

    expect(screen.getByTestId('pheme-ftue-dismissed-bar')).toBeInTheDocument();

    const reopenBtn = screen.getByRole('button', { name: /Re-open Guide/i });
    fireEvent.click(reopenBtn);

    expect(localStorage.getItem(testStorageKey)).toBeNull();
    expect(screen.getByTestId('pheme-ftue-banner')).toBeInTheDocument();
  });
});

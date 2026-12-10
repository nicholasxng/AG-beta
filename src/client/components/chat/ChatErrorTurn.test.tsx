import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ChatErrorTurn } from './ChatErrorTurn';

// Tests: README "Diagnostic Career Profiling" SSE error recovery UX & engineering-principles.md §3 "Surface failovers"
describe('ChatErrorTurn', () => {
  it('renders conversational message for rate limit and calls onRetry on button click', () => {
    const onRetry = vi.fn();
    const rawError = 'Resource has been exhausted (e.g. check quota). [429]';

    render(<ChatErrorTurn error={rawError} onRetry={onRetry} />);

    expect(screen.getByText(/rate limit/i)).toBeInTheDocument();
    const retryBtn = screen.getByRole('button', { name: /Try again/i });
    fireEvent.click(retryBtn);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders restart session button for __start__ uninitialized thread error', () => {
    const onRestart = vi.fn();
    const rawError = 'Received no input writes for "__start__"';

    render(<ChatErrorTurn error={rawError} onRetry={() => {}} onRestart={onRestart} />);

    expect(screen.getByText(/couldn't find an active onboarding session/i)).toBeInTheDocument();
    const restartBtn = screen.getByRole('button', { name: /Restart session/i });
    fireEvent.click(restartBtn);
    expect(onRestart).toHaveBeenCalledTimes(1);
  });

  it('expands technical details when accordion is clicked', () => {
    const rawError = 'Network error occurred while streaming';
    render(<ChatErrorTurn error={rawError} onRetry={() => {}} />);

    const detailsBtn = screen.getByText(/Technical details/i);
    expect(screen.queryByText(rawError)).not.toBeInTheDocument();

    fireEvent.click(detailsBtn);
    expect(screen.getByText(rawError)).toBeInTheDocument();
  });

  // Covers retrying state: disables retry action and shows reconnecting feedback
  it('disables retry button and shows reconnecting state when isRetrying is true', () => {
    const onRetry = vi.fn();
    render(<ChatErrorTurn error="Resource has been exhausted [429]" isRetrying={true} onRetry={onRetry} />);

    const retryBtn = screen.getByRole('button', { name: /Reconnecting\.\.\./i });
    expect(retryBtn).toBeDisabled();
    fireEvent.click(retryBtn);
    expect(onRetry).not.toHaveBeenCalled();
  });

  // Covers clipboard copy of technical details and automatic 2-second label reset
  it('copies technical details to clipboard and resets copied indicator after 2s', () => {
    vi.useFakeTimers();
    const writeText = vi.fn();
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    try {
      const payload = 'DIAGNOSTIC_ERR_TOKEN_8472';
      render(<ChatErrorTurn error={payload} onRetry={() => {}} />);

      fireEvent.click(screen.getByText(/Technical details/i));
      fireEvent.click(screen.getByRole('button', { name: /Copy/i }));

      expect(writeText).toHaveBeenCalledWith(payload);
      expect(screen.getByRole('button', { name: /Copied/i })).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(screen.getByRole('button', { name: /^Copy$/i })).toBeInTheDocument();
    } finally {
      if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard);
      vi.useRealTimers();
    }
  });

  // Covers fallback restart path when no custom onRestart handler is provided
  it('reloads window when restart is clicked without an onRestart handler', () => {
    const reload = vi.fn();
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', { value: { ...originalLocation, reload }, configurable: true });
    try {
      render(<ChatErrorTurn error='Received no input writes for "__start__"' onRetry={() => {}} />);

      fireEvent.click(screen.getByRole('button', { name: /Restart session/i }));
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, 'location', { value: originalLocation, configurable: true });
    }
  });
});

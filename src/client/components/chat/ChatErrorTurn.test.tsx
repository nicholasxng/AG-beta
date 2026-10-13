import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ChatErrorTurn } from './ChatErrorTurn';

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
});

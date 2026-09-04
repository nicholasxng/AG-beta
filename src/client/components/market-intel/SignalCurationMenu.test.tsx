import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { SignalCurationMenu } from './SignalCurationMenu';

describe('SignalCurationMenu (T022)', () => {
  it('renders Save to Prep and Dismiss buttons', () => {
    render(
      <SignalCurationMenu
        signalId="sig-1"
        onDismiss={vi.fn()}
        onSaveToPrep={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /save to prep/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /dismiss/i })).toBeInTheDocument();
  });

  it('triggers onSaveToPrep when Save to Prep button is clicked', () => {
    const handleSave = vi.fn();
    render(
      <SignalCurationMenu
        signalId="sig-1"
        onDismiss={vi.fn()}
        onSaveToPrep={handleSave}
      />,
    );

    const saveBtn = screen.getByRole('button', { name: /save to prep/i });
    fireEvent.click(saveBtn);

    expect(handleSave).toHaveBeenCalledTimes(1);
  });

  it('reveals dismissal reason chips when Dismiss button is clicked', () => {
    render(
      <SignalCurationMenu
        signalId="sig-1"
        onDismiss={vi.fn()}
        onSaveToPrep={vi.fn()}
      />,
    );

    const dismissBtn = screen.getByRole('button', { name: /dismiss/i });
    fireEvent.click(dismissBtn);

    expect(screen.getByText('Not Relevant to Target Role')).toBeInTheDocument();
    expect(screen.getByText('Outdated / Stale Intel')).toBeInTheDocument();
    expect(screen.getByText('Already Aware')).toBeInTheDocument();
    expect(screen.getByText('Other Reason')).toBeInTheDocument();
  });

  it('calls onDismiss with selected reason when chip is clicked', () => {
    const handleDismiss = vi.fn();
    render(
      <SignalCurationMenu
        signalId="sig-1"
        onDismiss={handleDismiss}
        onSaveToPrep={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    fireEvent.click(screen.getByText('Not Relevant to Target Role'));

    expect(handleDismiss).toHaveBeenCalledWith('irrelevant');
  });

  it('allows canceling dismissal menu', async () => {
    render(
      <SignalCurationMenu
        signalId="sig-1"
        onDismiss={vi.fn()}
        onSaveToPrep={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    expect(screen.getByText('Not Relevant to Target Role')).toBeInTheDocument();

    const cancelBtn = screen.getByRole('button', { name: 'Cancel dismissal' });
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(screen.queryByText('Not Relevant to Target Role')).not.toBeInTheDocument();
    });
  });
});

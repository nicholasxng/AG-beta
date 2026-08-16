import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { SearchBriefMatrix } from './SearchBriefMatrix';
import { SearchBrief } from '../types';

const mockSearchBrief: SearchBrief = {
  location: {
    excellent: [{text: 'Remote', provenance: 'user'}],
    good: [{text: 'Hybrid (SF)', provenance: 'user'}],
    borderline: [{text: 'South Bay', provenance: 'user'}],
    not_a_fit: [{text: 'East Coast', provenance: 'user'}],
  },
  compensation: {
    excellent: [{text: '$200k+', provenance: 'user'}],
    good: [{text: '$170k+', provenance: 'user'}],
    borderline: [{text: '$150k+', provenance: 'user'}],
    not_a_fit: [{text: 'Under $130k', provenance: 'user'}],
  },
  culture: {
    excellent: [{text: 'High Autonomy', provenance: 'user'}],
    good: [{text: 'Collaborative', provenance: 'user'}],
    borderline: [{text: 'Fast paced', provenance: 'user'}],
    not_a_fit: [{text: 'Micromanagement', provenance: 'user'}],
  },
  role: {
    excellent: [{text: 'Staff Frontend', provenance: 'user'}],
    good: [{text: 'Senior Frontend', provenance: 'user'}],
    borderline: [{text: 'Fullstack', provenance: 'user'}],
    not_a_fit: [{text: 'Pure backend', provenance: 'user'}],
  },
};

describe('SearchBriefMatrix', () => {
  it('renders categories, fit levels, and existing signals', () => {
    const onUpdate = vi.fn();
    render(<SearchBriefMatrix searchBrief={mockSearchBrief} onUpdateSearchBrief={onUpdate} />);

    // Check categories
    expect(screen.getByText('Location')).toBeInTheDocument();
    expect(screen.getByText('Compensation')).toBeInTheDocument();
    expect(screen.getByText('Company Culture')).toBeInTheDocument();
    expect(screen.getByText('Role')).toBeInTheDocument();

    // Check signals
    expect(screen.getByText('Remote')).toBeInTheDocument();
    expect(screen.getByText('$200k+')).toBeInTheDocument();
    expect(screen.getByText('High Autonomy')).toBeInTheDocument();
    expect(screen.getByText('Staff Frontend')).toBeInTheDocument();
  });

  it('allows adding a new signal via the modal', () => {
    const onUpdate = vi.fn();
    render(<SearchBriefMatrix searchBrief={mockSearchBrief} onUpdateSearchBrief={onUpdate} />);

    // Click "+ Add signal" for Location -> Excellent Fit
    const addButtons = screen.getAllByText('Add signal');
    fireEvent.click(addButtons[0]);

    // Check modal is open
    expect(screen.getByText('Add Signal to Location (Excellent)')).toBeInTheDocument();

    // Fill in the textarea
    const textarea = screen.getByPlaceholderText('Describe the preference or constraint...');
    fireEvent.change(textarea, { target: { value: 'Within 30 mins commute' } });

    // Click "Add Signal"
    const submitButton = screen.getByText('Add Signal');
    fireEvent.click(submitButton);

    // Verify callback was called with updated search brief
    expect(onUpdate).toHaveBeenCalledTimes(1);
    const updatedBrief = onUpdate.mock.calls[0][0] as SearchBrief;
    expect(updatedBrief.location.excellent).toContainEqual(expect.objectContaining({ text: 'Within 30 mins commute' }));
    expect(updatedBrief.location.excellent).toContainEqual(expect.objectContaining({ text: 'Remote' }));
  });

  it('allows removing a signal', () => {
    const onUpdate = vi.fn();
    render(<SearchBriefMatrix searchBrief={mockSearchBrief} onUpdateSearchBrief={onUpdate} />);

    // Click the X button on the 'Remote' pill
    const remotePill = screen.getByText('Remote');
    const deleteButton = remotePill.querySelector('button');
    expect(deleteButton).toBeInTheDocument();

    if (deleteButton) {
      fireEvent.click(deleteButton);
    }

    // Verify callback was called with 'Remote' removed
    expect(onUpdate).toHaveBeenCalledTimes(1);
    const updatedBrief = onUpdate.mock.calls[0][0] as SearchBrief;
    expect(updatedBrief.location.excellent).not.toContainEqual(expect.objectContaining({ text: 'Remote' }));
  });

  it('respects isReadOnly prop for AI signals', () => {
    const onUpdate = vi.fn();
    const briefWithAI = {
      ...mockSearchBrief,
      location: {
        ...mockSearchBrief.location,
        excellent: [{text: 'Remote', provenance: 'user' as const}, {text: 'AI Added', provenance: 'ai' as const}],
      }
    };
    render(<SearchBriefMatrix searchBrief={briefWithAI} onUpdateSearchBrief={onUpdate} isReadOnly={true} />);

    // Check locked badge
    expect(screen.getByText('AI Signals Locked')).toBeInTheDocument();

    // Verify no "+ Add signal" buttons are rendered
    expect(screen.queryByText('Add signal')).not.toBeInTheDocument();

    // Verify delete button is rendered on user pills
    const remotePill = screen.getByText('Remote');
    expect(remotePill.querySelector('button')).toBeInTheDocument();

    // Verify no delete buttons are rendered on AI pills
    const aiPill = screen.getByText('AI Added');
    expect(aiPill.querySelector('button')).not.toBeInTheDocument();
  });
});

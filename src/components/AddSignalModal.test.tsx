import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { AddSignalModal } from './AddSignalModal';

// Tests: SearchBriefSignal addition via UI modal

describe('AddSignalModal', () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    onAdd: vi.fn(),
    category: 'location',
    fitLevel: 'excellent' as const,
  };

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('does not render when isOpen is false', () => {
    render(<AddSignalModal {...defaultProps} isOpen={false} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText(/Add Signal to/)).not.toBeInTheDocument();
  });

  it('renders correct title and example for location/excellent', () => {
    render(<AddSignalModal {...defaultProps} />);
    expect(screen.getByText('Add Signal to Location (Excellent)')).toBeInTheDocument();
    expect(screen.getByText(/e.g., "Fully remote" or "Within 20 minutes commute of SF"/)).toBeInTheDocument();
  });

  it('renders correct title and example for compensation/not_a_fit', () => {
    render(<AddSignalModal {...defaultProps} category="compensation" fitLevel="not_a_fit" />);
    expect(screen.getByText('Add Signal to Compensation (Not a Fit)')).toBeInTheDocument();
    expect(screen.getByText(/e.g., "No equity component or health benefits"/)).toBeInTheDocument();
  });

  it('renders correct example for culture/good', () => {
    render(<AddSignalModal {...defaultProps} category="culture" fitLevel="good" />);
    expect(screen.getByText(/e.g., "Structured mentorship programs"/)).toBeInTheDocument();
  });

  it('renders correct example for role/not_a_fit', () => {
    render(<AddSignalModal {...defaultProps} category="role" fitLevel="not_a_fit" />);
    expect(screen.getByText(/e.g., "Legacy system maintenance with no greenfield work"/)).toBeInTheDocument();
  });

  it('renders correct example for location/good', () => {
    render(<AddSignalModal {...defaultProps} category="location" fitLevel="good" />);
    expect(screen.getByText(/e.g., "Hybrid with maximum 2 days in office"/)).toBeInTheDocument();
  });

  it('renders no example for unknown category', () => {
    render(<AddSignalModal {...defaultProps} category="unknown" fitLevel="good" />);
    expect(screen.queryByText(/e.g.,/)).not.toBeInTheDocument();
  });

  it('calls onAdd and onClose with input text when form is submitted', () => {
    render(<AddSignalModal {...defaultProps} />);

    const textarea = screen.getByPlaceholderText('Describe the preference or constraint...');
    fireEvent.change(textarea, { target: { value: 'Requires relocation' } });

    const submitButton = screen.getByRole('button', { name: 'Add Signal' });
    fireEvent.click(submitButton);

    expect(defaultProps.onAdd).toHaveBeenCalledWith('Requires relocation');
    expect(defaultProps.onClose).toHaveBeenCalled();
  });

  it('does not call onAdd when input is empty spaces', () => {
    render(<AddSignalModal {...defaultProps} />);

    const textarea = screen.getByPlaceholderText('Describe the preference or constraint...');
    fireEvent.change(textarea, { target: { value: '   ' } });

    // Submit button should be disabled
    const submitButton = screen.getByRole('button', { name: 'Add Signal' });
    expect(submitButton).toBeDisabled();

    // Attempt form submission directly
    fireEvent.submit(submitButton);
    expect(defaultProps.onAdd).not.toHaveBeenCalled();
  });

  it('calls onClose when close button (X) is clicked', () => {
    render(<AddSignalModal {...defaultProps} />);

    const closeBtn = screen.getByLabelText('Close modal');
    fireEvent.click(closeBtn);

    expect(defaultProps.onClose).toHaveBeenCalled();
    expect(defaultProps.onAdd).not.toHaveBeenCalled();
  });

  it('calls onClose when Cancel button is clicked', () => {
    render(<AddSignalModal {...defaultProps} />);

    const cancelBtn = screen.getByRole('button', { name: 'Cancel' });
    fireEvent.click(cancelBtn);

    expect(defaultProps.onClose).toHaveBeenCalled();
    expect(defaultProps.onAdd).not.toHaveBeenCalled();
  });

  it('renders correct example for compensation/excellent', () => {
    render(<AddSignalModal {...defaultProps} category="compensation" fitLevel="excellent" />);
    expect(screen.getByText(/e.g., "Base salary above \$190,000"/)).toBeInTheDocument();
  });

  it('renders correct example for culture/excellent', () => {
    render(<AddSignalModal {...defaultProps} category="culture" fitLevel="excellent" />);
    expect(screen.getByText(/e.g., "Async-first communication and high autonomy"/)).toBeInTheDocument();
  });

  it('renders correct example for role/excellent', () => {
    render(<AddSignalModal {...defaultProps} category="role" fitLevel="excellent" />);
    expect(screen.getByText(/e.g., "Architecting frontend systems using React & TS"/)).toBeInTheDocument();
  });

  it('renders correct example for culture/not_a_fit', () => {
    render(<AddSignalModal {...defaultProps} category="culture" fitLevel="not_a_fit" />);
    expect(screen.getByText(/e.g., "Mandatory weekend on-call or micro-management"/)).toBeInTheDocument();
  });

  it('renders correct example for location/not_a_fit', () => {
    render(<AddSignalModal {...defaultProps} category="location" fitLevel="not_a_fit" />);
    expect(screen.getByText(/e.g., "Requires relocation outside the Bay Area"/)).toBeInTheDocument();
  });

  it('renders correct example for role/good', () => {
    render(<AddSignalModal {...defaultProps} category="role" fitLevel="good" />);
    expect(screen.getByText(/e.g., "Opportunity to transition into a tech lead role"/)).toBeInTheDocument();
  });

  it('renders correct example for compensation/good', () => {
    render(<AddSignalModal {...defaultProps} category="compensation" fitLevel="good" />);
    expect(screen.getByText(/e.g., "Flexible bonus structure"/)).toBeInTheDocument();
  });
});

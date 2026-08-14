import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { AddSignalModal } from './AddSignalModal';
import { describe, it, expect, vi } from 'vitest';

// Tests: Signal addition modal in the search brief matrix
describe('AddSignalModal', () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    onAdd: vi.fn(),
    category: 'location',
    fitLevel: 'excellent' as const,
  };

  it('does not render when isOpen is false', () => {
    const { container } = render(<AddSignalModal {...defaultProps} isOpen={false} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders correctly with category and fit level', () => {
    render(<AddSignalModal {...defaultProps} />);
    expect(screen.getByText('Add Signal to Location (Excellent)')).toBeInTheDocument();
  });

  it('renders correctly with "not_a_fit" fit level', () => {
    render(<AddSignalModal {...defaultProps} fitLevel="not_a_fit" />);
    expect(screen.getByText('Add Signal to Location (Not a Fit)')).toBeInTheDocument();
  });

  it('calls onClose when Cancel button is clicked', () => {
    render(<AddSignalModal {...defaultProps} />);
    fireEvent.click(screen.getByText('Cancel'));
    expect(defaultProps.onClose).toHaveBeenCalled();
  });

  it('calls onClose when X button is clicked', () => {
    render(<AddSignalModal {...defaultProps} />);
    fireEvent.click(screen.getByLabelText('Close modal'));
    expect(defaultProps.onClose).toHaveBeenCalled();
  });

  it('calls onAdd with trimmed text and calls onClose on submit', () => {
    render(<AddSignalModal {...defaultProps} />);
    const textarea = screen.getByPlaceholderText('Describe the preference or constraint...');
    fireEvent.change(textarea, { target: { value: '  New Signal  ' } });
    fireEvent.click(screen.getByText('Add Signal'));
    expect(defaultProps.onAdd).toHaveBeenCalledWith('New Signal');
    expect(defaultProps.onClose).toHaveBeenCalled();
  });

  it('displays correct example for location (excellent)', () => {
    render(<AddSignalModal {...defaultProps} category="location" fitLevel="excellent" />);
    expect(screen.getByText('e.g., "Fully remote" or "Within 20 minutes commute of SF"')).toBeInTheDocument();
  });

  it('displays correct example for location (not_a_fit)', () => {
    render(<AddSignalModal {...defaultProps} category="location" fitLevel="not_a_fit" />);
    expect(screen.getByText('e.g., "Requires relocation outside the Bay Area"')).toBeInTheDocument();
  });

  it('displays correct example for location (other)', () => {
    render(<AddSignalModal {...defaultProps} category="location" fitLevel="good" />);
    expect(screen.getByText('e.g., "Hybrid with maximum 2 days in office"')).toBeInTheDocument();
  });

  it('displays correct example for compensation (excellent)', () => {
    render(<AddSignalModal {...defaultProps} category="compensation" fitLevel="excellent" />);
    expect(screen.getByText('e.g., "Base salary above $190,000"')).toBeInTheDocument();
  });

  it('displays correct example for compensation (not_a_fit)', () => {
    render(<AddSignalModal {...defaultProps} category="compensation" fitLevel="not_a_fit" />);
    expect(screen.getByText('e.g., "No equity component or health benefits"')).toBeInTheDocument();
  });

  it('displays correct example for compensation (other)', () => {
    render(<AddSignalModal {...defaultProps} category="compensation" fitLevel="good" />);
    expect(screen.getByText('e.g., "Flexible bonus structure"')).toBeInTheDocument();
  });

  it('displays correct example for culture (excellent)', () => {
    render(<AddSignalModal {...defaultProps} category="culture" fitLevel="excellent" />);
    expect(screen.getByText('e.g., "Async-first communication and high autonomy"')).toBeInTheDocument();
  });

  it('displays correct example for culture (not_a_fit)', () => {
    render(<AddSignalModal {...defaultProps} category="culture" fitLevel="not_a_fit" />);
    expect(screen.getByText('e.g., "Mandatory weekend on-call or micro-management"')).toBeInTheDocument();
  });

  it('displays correct example for culture (other)', () => {
    render(<AddSignalModal {...defaultProps} category="culture" fitLevel="good" />);
    expect(screen.getByText('e.g., "Structured mentorship programs"')).toBeInTheDocument();
  });

  it('displays correct example for role (excellent)', () => {
    render(<AddSignalModal {...defaultProps} category="role" fitLevel="excellent" />);
    expect(screen.getByText('e.g., "Architecting frontend systems using React & TS"')).toBeInTheDocument();
  });

  it('displays correct example for role (not_a_fit)', () => {
    render(<AddSignalModal {...defaultProps} category="role" fitLevel="not_a_fit" />);
    expect(screen.getByText('e.g., "Legacy system maintenance with no greenfield work"')).toBeInTheDocument();
  });

  it('displays correct example for role (other)', () => {
    render(<AddSignalModal {...defaultProps} category="role" fitLevel="good" />);
    expect(screen.getByText('e.g., "Opportunity to transition into a tech lead role"')).toBeInTheDocument();
  });

  it('displays empty example for unknown category', () => {
    const { container } = render(<AddSignalModal {...defaultProps} category="unknown" fitLevel="good" />);
    expect(container.querySelector('.italic')?.textContent).toBe('');
  });
});

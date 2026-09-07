import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { FitCalibrationBlock } from './FitCalibrationBlock';
import { SearchBrief } from '../types';
import { createEmptySearchBrief } from '@/shared/lib/mergeSearchBrief';

const formatSubFieldLabel = (field: string) =>
  ({
    excellent: 'Excellent Fit',
    good: 'Good Fit',
    borderline: 'Borderline',
    notAFit: 'Not a Fit (Hard Stop)',
  })[field] ?? field;

const baseProps = {
  isReadOnly: false,
  activeInput: null,
  setActiveInput: vi.fn(),
  handleAddSignal: vi.fn(),
  handleRemoveSignal: vi.fn(),
  handleCancelInput: vi.fn(),
  getSubFieldBadge: vi.fn(() => 'bg-neutral-100'),
  formatSubFieldLabel,
};

describe('FitCalibrationBlock', () => {
  it('opens the add-signal input for a row when Add is clicked', () => {
    const setActiveInput = vi.fn();
    const { rerender } = render(
      <FitCalibrationBlock {...baseProps} setActiveInput={setActiveInput} searchBrief={createEmptySearchBrief()} />,
    );

    const goodFitLabel = screen.getByText('Good Fit');
    const row = goodFitLabel.closest('div');
    if (!row) throw new Error('Good Fit row not found');
    fireEvent.click(within(row).getByRole('button', { name: /add/i }));

    expect(setActiveInput).toHaveBeenCalledWith({ section: 'fitCalibration', subField: 'good' });

    rerender(
      <FitCalibrationBlock
        {...baseProps}
        setActiveInput={setActiveInput}
        searchBrief={createEmptySearchBrief()}
        activeInput={{ section: 'fitCalibration', subField: 'good' }}
      />,
    );

    expect(screen.getByPlaceholderText('Enter fit criteria...')).toBeInTheDocument();
  });

  it('tolerates a searchBrief with a missing fit calibration block', () => {
    const briefWithMissingFit = { ...createEmptySearchBrief(), fitCalibration: undefined } as unknown as SearchBrief;
    const { getAllByRole, queryByText } = render(<FitCalibrationBlock {...baseProps} searchBrief={briefWithMissingFit} />);

    expect(getAllByRole('button', { name: /add/i })).toHaveLength(4);
    expect(queryByText('not-a-signal')).not.toBeInTheDocument();
    expect(screen.getByText('Excellent Fit')).toBeInTheDocument();
    expect(screen.getByText('Not a Fit (Hard Stop)')).toBeInTheDocument();
  });
});
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { SearchBriefView } from './SearchBriefView';
import { SearchBrief } from '../types';
const mockBrief: SearchBrief = {
  schemaVersion: 2,
  overview: { text: 'Seasoned engineer specializing in cloud infra and AI platforms.', provenance: 'ai' },
  targetSectors: {
    ideal: [{ text: 'Developer Tools', provenance: 'user' }],
    openTo: [{ text: 'B2B SaaS', provenance: 'user' }],
    exclusions: [{ text: 'Defense', provenance: 'user' }],
  },
  targetCompanies: {
    similarTo: [{ text: 'Vercel, Supabase', provenance: 'user' }],
    wouldLike: [{ text: 'Stripe', provenance: 'user' }],
    exclusions: [{ text: 'Agencies', provenance: 'user' }],
    companyStage: { value: 'Growth-stage preferred; enterprise least preferred', provenance: 'user' },
  },
  targetJobs: {
    exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }],
    levelFloor: { value: 'Staff — Mid-level and below out', provenance: 'user' },
    exclusions: [{ text: 'People Management', provenance: 'user' }],
  },
  location: {
    mustHave: [{ text: 'Remote (US/NZ)', provenance: 'user' }],
    wouldLike: [{ text: 'Auckland hybrid', provenance: 'user' }],
    exclusions: [{ text: 'Relocation to US', provenance: 'user' }],
  },
  compensation: {
    minimum: { value: '$200,000', provenance: 'user' },
    expected: [{ text: '$230,000 + equity', provenance: 'user' }],
  },
  skillsAndTools: {
    wantsToWorkWith: [{ text: 'TypeScript, Rust, React', provenance: 'user' }],
    exclusions: [{ text: 'PHP, Legacy Java', provenance: 'user' }],
  },
  fitCalibration: {
    excellent: [{ text: 'High engineering autonomy', provenance: 'user' }],
    good: [{ text: 'Fast-moving team', provenance: 'user' }],
    borderline: [{ text: 'Seed stage with <12mo runway', provenance: 'user' }],
    notAFit: [{ text: 'Heavy bureaucracy / micromanagement', provenance: 'user' }],
  },
};

describe('SearchBriefView', () => {
  it('renders all 8 blocks, overview text, and scalar inputs', () => {
    const onUpdate = vi.fn();
    render(<SearchBriefView searchBrief={mockBrief} onUpdateSearchBrief={onUpdate} />);

    // Heading and description
    expect(screen.getByText('Career preferences')).toBeInTheDocument();

    // Overview
    expect(
      screen.getByDisplayValue('Seasoned engineer specializing in cloud infra and AI platforms.'),
    ).toBeInTheDocument();

    // Section headings
    expect(screen.getByText('Target Sectors')).toBeInTheDocument();
    expect(screen.getByText('Target Companies')).toBeInTheDocument();
    expect(screen.getByText('Target Jobs')).toBeInTheDocument();
    expect(screen.getByText('Location')).toBeInTheDocument();
    expect(screen.getByText('Compensation')).toBeInTheDocument();
    expect(screen.getByText('Skills & Tools')).toBeInTheDocument();
    expect(screen.getByText('Fit Calibration')).toBeInTheDocument();

    // Signals
    expect(screen.getByText('Developer Tools')).toBeInTheDocument();
    expect(screen.getByText('Defense')).toBeInTheDocument();

    // Scalars
    expect(screen.getByDisplayValue('$200,000')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Staff — Mid-level and below out')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Growth-stage preferred; enterprise least preferred')).toBeInTheDocument();
  });

  it('allows updating overview narrative', () => {
    const onUpdate = vi.fn();
    render(<SearchBriefView searchBrief={mockBrief} onUpdateSearchBrief={onUpdate} />);

    const textarea = screen.getByTestId('search-brief-overview-input');
    fireEvent.change(textarea, { target: { value: 'Updated overview description' } });

    expect(onUpdate).toHaveBeenCalledTimes(1);
    const updated = onUpdate.mock.calls[0][0] as SearchBrief;
    expect(updated.overview?.text).toBe('Updated overview description');
    expect(updated.overview?.provenance).toBe('user');
  });

  it('allows adding and removing signals', () => {
    const onUpdate = vi.fn();
    render(<SearchBriefView searchBrief={mockBrief} onUpdateSearchBrief={onUpdate} />);

    // Click remove on "Defense"
    const defenseBadge = screen.getByText('Defense');
    const removeBtn = defenseBadge.querySelector('button');
    if (removeBtn) fireEvent.click(removeBtn);

    expect(onUpdate).toHaveBeenCalled();
    const updated = onUpdate.mock.calls[0][0] as SearchBrief;
    expect(updated.targetSectors.exclusions).toEqual([]);
  });

  it('renders all 4 Fit Calibration category rows with their labels and signals', () => {
    const onUpdate = vi.fn();
    render(<SearchBriefView searchBrief={mockBrief} onUpdateSearchBrief={onUpdate} />);

    expect(screen.getByText('Excellent Fit')).toBeInTheDocument();
    expect(screen.getByText('Good Fit')).toBeInTheDocument();
    expect(screen.getByText('Borderline')).toBeInTheDocument();
    expect(screen.getByText('Not a Fit (Hard Stop)')).toBeInTheDocument();

    expect(screen.getByText('High engineering autonomy')).toBeInTheDocument();
    expect(screen.getByText('Heavy bureaucracy / micromanagement')).toBeInTheDocument();
  });

  it('automatically opens target companies input and highlights section when initialTargetSection is passed', () => {
    const scrollIntoViewMock = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

    const onUpdate = vi.fn();
    render(
      <SearchBriefView
        searchBrief={mockBrief}
        onUpdateSearchBrief={onUpdate}
        initialTargetSection={{ section: 'targetCompanies', subField: 'wouldLike' }}
      />,
    );

    // Direct Focus indicator should be visible
    expect(screen.getByText(/Direct Focus/i)).toBeInTheDocument();

    // The add signal input for target companies should be rendered and focused
    const input = screen.getByPlaceholderText('Enter company name...');
    expect(input).toBeInTheDocument();
  });
});

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { SearchBriefMatrix } from './SearchBriefMatrix';
import { SearchBrief } from '../types';

const mockSearchBrief: SearchBrief = {
  schemaVersion: 2,
  overview: { text: 'Staff engineer with 10+ years experience in distributed systems.', provenance: 'user' },
  targetSectors: {
    ideal: [{ text: 'Cloud Infrastructure', provenance: 'user' }],
    openTo: [{ text: 'Developer Tools', provenance: 'user' }],
    exclusions: [{ text: 'Defense / Weapons', provenance: 'user' }],
  },
  targetCompanies: {
    similarTo: [{ text: 'Datadog, Snowflake', provenance: 'user' }],
    wouldLike: [{ text: 'Stripe', provenance: 'user' }],
    exclusions: [{ text: 'Consultancies', provenance: 'user' }],
    companyStage: { value: 'Post-Series B startups preferred', provenance: 'user' },
  },
  targetJobs: {
    exampleRoleTitles: [{ text: 'Principal Platform Engineer', provenance: 'user' }],
    levelFloor: { value: 'Principal', provenance: 'user' },
    exclusions: [{ text: 'Frontend only', provenance: 'user' }],
  },
  location: {
    mustHave: [{ text: 'Remote (PST or NZST)', provenance: 'user' }],
    wouldLike: [{ text: 'Occasional travel to SF', provenance: 'user' }],
    exclusions: [{ text: 'Mandatory 5-day on-site', provenance: 'user' }],
  },
  compensation: {
    minimum: { value: '$220,000', provenance: 'user' },
    expected: [{ text: '$250,000 base + equity', provenance: 'user' }],
  },
  skillsAndTools: {
    wantsToWorkWith: [{ text: 'Go, Rust, Kubernetes', provenance: 'user' }],
    exclusions: [{ text: 'Legacy PHP', provenance: 'user' }],
  },
  fitCalibration: {
    excellent: [{ text: 'Direct impact on architecture', provenance: 'user' }],
    good: [{ text: 'Cross-functional collaboration', provenance: 'user' }],
    borderline: [{ text: 'High ambiguity with 0 docs', provenance: 'user' }],
    notAFit: [{ text: 'Heavy bureaucracy', provenance: 'user' }],
  },
};

describe('SearchBriefMatrix (Compatibility Wrapper)', () => {
  it('renders sections and signals', () => {
    const onUpdate = vi.fn();
    render(<SearchBriefMatrix searchBrief={mockSearchBrief} onUpdateSearchBrief={onUpdate} />);

    expect(screen.getByText('Career preferences')).toBeInTheDocument();
    expect(screen.getByText('Target Sectors')).toBeInTheDocument();
    expect(screen.getByText('Compensation')).toBeInTheDocument();
    expect(screen.getByText('Cloud Infrastructure')).toBeInTheDocument();
    expect(screen.getByDisplayValue('$220,000')).toBeInTheDocument();
  });

  it('allows removing a signal', () => {
    const onUpdate = vi.fn();
    render(<SearchBriefMatrix searchBrief={mockSearchBrief} onUpdateSearchBrief={onUpdate} />);

    const signalBadge = screen.getByText('Cloud Infrastructure');
    const deleteButton = signalBadge.querySelector('button');
    expect(deleteButton).toBeInTheDocument();

    if (deleteButton) {
      fireEvent.click(deleteButton);
    }

    expect(onUpdate).toHaveBeenCalledTimes(1);
    const updatedBrief = onUpdate.mock.calls[0][0] as SearchBrief;
    expect(updatedBrief.targetSectors.ideal).toHaveLength(0);
  });

  it('respects isReadOnly prop', () => {
    const onUpdate = vi.fn();
    render(<SearchBriefMatrix searchBrief={mockSearchBrief} onUpdateSearchBrief={onUpdate} isReadOnly={true} />);

    expect(screen.getByText('AI Signals Locked During Chat')).toBeInTheDocument();
    expect(screen.queryByText('Add')).not.toBeInTheDocument();
  });
});

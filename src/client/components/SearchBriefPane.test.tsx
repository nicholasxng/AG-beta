import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { SearchBriefPane } from './SearchBriefPane';
import { SearchBrief } from '../types';

const mockBrief: SearchBrief = {
  schemaVersion: 2,
  overview: { text: 'Seasoned engineer specializing in cloud infra.', provenance: 'ai' },
  targetSectors: {
    ideal: [{ text: 'Developer Tools', provenance: 'user' }],
    openTo: [],
    exclusions: [{ text: 'Defense', provenance: 'user' }],
  },
  targetCompanies: {
    similarTo: [{ text: 'Vercel', provenance: 'user' }],
    wouldLike: [],
    exclusions: [],
  },
  targetJobs: {
    exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }],
    levelFloor: { value: 'Staff', provenance: 'user' },
    exclusions: [],
  },
  location: {
    mustHave: [{ text: 'Remote', provenance: 'user' }],
    wouldLike: [],
    exclusions: [],
  },
  compensation: {
    minimum: { value: '$200,000', provenance: 'user' },
    expected: [{ text: '$230,000', provenance: 'user' }],
  },
  skillsAndTools: {
    wantsToWorkWith: [{ text: 'TypeScript, Rust', provenance: 'user' }],
    exclusions: [],
  },
  fitCalibration: {
    excellent: [{ text: 'Autonomy', provenance: 'user' }],
    good: [],
    borderline: [],
    notAFit: [{ text: 'Micromanagement', provenance: 'user' }],
  },
};

describe('SearchBriefPane', () => {
  it('renders breadcrumb, metadata description callout, read-only status, and narratives', () => {
    render(<SearchBriefPane brief={mockBrief} />);

    expect(screen.getByText('search_brief.md')).toBeInTheDocument();
    expect(screen.getByText(/The durable truth about what this candidate wants/i)).toBeInTheDocument();
    expect(screen.getByText('Read-only')).toBeInTheDocument();
    expect(screen.getByText('Seasoned engineer specializing in cloud infra.')).toBeInTheDocument();
    expect(screen.getByText('Developer Tools')).toBeInTheDocument();

    // Verify derived narratives are rendering correctly for the other 6 sections without repeating hard stops
    expect(screen.getByText('Ideally targeting roles in Developer Tools.')).toBeInTheDocument();
    expect(screen.getByText('Looking for opportunities at companies similar to Vercel.')).toBeInTheDocument();
    expect(screen.getByText('Targeting roles such as Staff Platform Engineer.')).toBeInTheDocument();
    expect(screen.getByText('Must be located in or support Remote.')).toBeInTheDocument();
    expect(screen.getByText('Expected compensation is around $230,000.')).toBeInTheDocument();
    expect(screen.getByText('Strongly prefers working with TypeScript, Rust.')).toBeInTheDocument();
    
    // Fit calibration must render bullet items
    expect(screen.getByText('Autonomy')).toBeInTheDocument();
    expect(screen.getByText('Micromanagement')).toBeInTheDocument();
  });

  it('handles empty calibration gracefully without broken layout', () => {
    const briefWithEmptyCalibration: SearchBrief = {
      ...mockBrief,
      fitCalibration: {
        excellent: [],
        good: [],
        borderline: [],
        notAFit: [],
      },
    };

    render(<SearchBriefPane brief={briefWithEmptyCalibration} />);
    expect(screen.getByText('Fit calibration')).toBeInTheDocument();
    expect(screen.queryByText('Autonomy')).not.toBeInTheDocument();
    expect(screen.getByText('Seasoned engineer specializing in cloud infra.')).toBeInTheDocument();
  });

  it('toggles between Formatted and Raw view modes', () => {
    render(<SearchBriefPane brief={mockBrief} />);

    // In formatted mode initially
    expect(screen.getByRole('heading', { level: 1, name: 'Search Brief' })).toBeInTheDocument();

    // Toggle to Raw mode
    const rawBtn = screen.getByText('Raw');
    fireEvent.click(rawBtn);

    // Markdown text should now be visible inside raw pre block
    expect(screen.getByText(/# Search Brief/)).toBeInTheDocument();
    expect(screen.getByText(/- \*\*Minimum \(Hard stop\):\*\* \$200,000/)).toBeInTheDocument();

    // Toggle back to Formatted
    const formattedBtn = screen.getByText('Formatted');
    fireEvent.click(formattedBtn);

    expect(screen.getByRole('heading', { level: 1, name: 'Search Brief' })).toBeInTheDocument();
  });
});

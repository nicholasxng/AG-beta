import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ArchiveJobModal } from './ArchiveJobModal';
import { TrackedJobApplication } from '../../types/jobs';

describe('ArchiveJobModal (US4 / T023)', () => {
  const mockJob: TrackedJobApplication = {
    identityHash: 'job-modal-test',
    candidateId: 'cand-1',
    title: 'Staff Platform Engineer',
    normalizedTitle: 'staff platform engineer',
    company: 'Stripe',
    location: {
      city: 'San Francisco',
      state: 'CA',
      country: 'USA',
      isRemote: true,
      arrangement: 'remote',
    },
    level: 'staff',
    applicationUrl: 'https://example.com/apply',
    canonicalUrl: 'https://example.com/canonical',
    source: { type: 'DIRECT_ATS', sourcePlatform: 'greenhouse' },
    publishedAt: '2026-08-01T00:00:00Z',
    retrievedAt: '2026-08-01T00:00:00Z',
    verifiedAt: '2026-08-01T00:00:00Z',
    descriptionText: 'Staff platform engineering role.',
    stage: 'inbox',
    presentationStatus: 'PRESENTED',
    scoringDetails: {
      compositeScore: 92,
      rawSumScore: 92,
      rawSumWeight: 100,
      dimensions: {
        roleAlignment: { score: 19, weightUsed: 20, rationale: 'Great alignment', evidenceFieldRefs: [] },
        technicalCompetencies: { score: 19, weightUsed: 20, rationale: 'High stack overlap', evidenceFieldRefs: [] },
        locationArrangement: { score: 20, weightUsed: 20, rationale: 'Remote', evidenceFieldRefs: [] },
        compensationFit: { score: 17, weightUsed: 20, rationale: 'Top tier', evidenceFieldRefs: [] },
        culturalFit: { score: 17, weightUsed: 20, rationale: 'High ownership', evidenceFieldRefs: [] },
      },
      dealbreakerVectorApplied: [],
      isQualified: true,
      renormalizationLog: [],
      backgroundFit: {
        strengths: ['Large scale systems'],
        gaps: [],
      },
    },
  };


  it('renders nothing when isOpen is false', () => {
    const { container } = render(
      <ArchiveJobModal
        job={mockJob}
        isOpen={false}
        onClose={vi.fn()}
        onConfirmArchive={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders all 7 preset reason chips', () => {
    render(
      <ArchiveJobModal
        job={mockJob}
        isOpen={true}
        onClose={vi.fn()}
        onConfirmArchive={vi.fn()}
      />,
    );

    expect(screen.getByText('Location / In-Office Requirement')).toBeInTheDocument();
    expect(screen.getByText('Compensation Below Floor')).toBeInTheDocument();
    expect(screen.getByText('Tech Stack Mismatch')).toBeInTheDocument();
    expect(screen.getByText('Company / Industry Exclusion')).toBeInTheDocument();
    expect(screen.getByText('Role Level / Wrong Scope')).toBeInTheDocument();
    expect(screen.getByText('Expired / Closed Role')).toBeInTheDocument();
    expect(screen.getByText('Not Interested / Culture')).toBeInTheDocument();
  });

  it('toggles chips, accepts note, and passes feedback to onConfirmArchive', () => {
    const onConfirmArchive = vi.fn();
    const onClose = vi.fn();

    render(
      <ArchiveJobModal
        job={mockJob}
        isOpen={true}
        onClose={onClose}
        onConfirmArchive={onConfirmArchive}
      />,
    );

    // Select location and tech chips
    fireEvent.click(screen.getByText('Location / In-Office Requirement'));
    fireEvent.click(screen.getByText('Tech Stack Mismatch'));

    // Type nuance note
    const noteInput = screen.getByPlaceholderText(/Requires 3 days in office/i);
    fireEvent.change(noteInput, { target: { value: 'Requires Go, prefer Rust.' } });

    // Submit
    fireEvent.click(screen.getByText('Archive & Train Agent'));

    expect(onConfirmArchive).toHaveBeenCalledWith(mockJob, {
      reasonChips: ['location', 'tech'],
      note: 'Requires Go, prefer Rust.',
      updateMemory: true,
      permanentDelete: false,
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('switches to permanent delete mode and calls onConfirmArchive with permanentDelete: true', () => {
    const onConfirmArchive = vi.fn();

    render(
      <ArchiveJobModal
        job={mockJob}
        isOpen={true}
        onClose={vi.fn()}
        onConfirmArchive={onConfirmArchive}
      />,
    );

    fireEvent.click(screen.getByText('Need to permanently delete instead?'));
    expect(screen.getByText('Delete Role')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Delete Forever'));


    expect(onConfirmArchive).toHaveBeenCalledWith(mockJob, {
      reasonChips: [],
      note: '',
      updateMemory: true,
      permanentDelete: true,
    });
  });
});

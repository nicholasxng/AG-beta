import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ProfileView } from './ProfileView';
import { Profile } from '../../types';

describe('ProfileView', () => {
  const mockProfile: Profile = {
    name: 'Nicholas Ng',
    extractedSummary: 'Awaiting resume ingestion to build your strategic narrative.', // Default placeholder
    skills: ['TypeScript', 'System Architecture', 'React'],
    experience: [
      { id: '1', role: 'Senior TPM', company: 'Google', period: '2022 - Present' },
      { id: '2', role: 'Staff TPM', company: 'Meta', period: '2019 - 2022' },
    ],
    readinessScore: 0,
    searchBrief: {
      schemaVersion: 2,
      overview: {
        text: 'Nicholas Ng is a highly accomplished Senior Technical Program Manager with deep AI infra background.',
        provenance: 'ai',
      },
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: {
        exampleRoleTitles: [{ text: 'Senior TPM', provenance: 'user' }],
        levelFloor: { value: 'Staff', provenance: 'user' },
        exclusions: [],
      },
      location: {
        mustHave: [{ text: 'San Francisco, CA', provenance: 'user' }, { text: 'Remote', provenance: 'user' }],
        wouldLike: [],
        exclusions: [],
      },
      compensation: {
        minimum: { value: '$220,000', provenance: 'user' },
        expected: [],
      },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
    },
  };

  it('renders real experience milestones instead of mock dummy placeholders', () => {
    render(
      <ProfileView
        profile={mockProfile}
        user={{ displayName: 'Nicholas Ng' }}
        onSaveProfile={vi.fn()}
        isChatActive={false}
      />,
    );

    // Verify company roles and names are present
    expect(screen.getAllByText('Senior TPM').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Google').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Staff TPM')).toBeInTheDocument();
    expect(screen.getByText('Meta')).toBeInTheDocument();

    // Verify mock company "A" logo is NOT rendered
    expect(screen.queryByText('See all experiences')).not.toBeInTheDocument();
  });

  it('falls back to searchBrief.overview.text when extractedSummary is the default placeholder', () => {
    render(
      <ProfileView
        profile={mockProfile}
        user={{ displayName: 'Nicholas Ng' }}
        onSaveProfile={vi.fn()}
        isChatActive={false}
      />,
    );

    const bioElement = screen.getByTestId('profile-bio-text');
    expect(bioElement).toHaveTextContent('Nicholas Ng is a highly accomplished Senior Technical Program Manager');
    expect(bioElement).not.toHaveTextContent('Awaiting resume ingestion');
  });

  it('displays dynamic locations joined from searchBrief.location.mustHave', () => {
    render(
      <ProfileView
        profile={mockProfile}
        user={{ displayName: 'Nicholas Ng' }}
        onSaveProfile={vi.fn()}
        isChatActive={false}
      />,
    );

    expect(screen.getByText('San Francisco, CA • Remote')).toBeInTheDocument();
  });

  it('computes dynamic profile strength when readinessScore is 0', () => {
    render(
      <ProfileView
        profile={mockProfile}
        user={{ displayName: 'Nicholas Ng' }}
        onSaveProfile={vi.fn()}
        isChatActive={false}
      />,
    );

    const badge = screen.getByTestId('profile-strength-badge');
    expect(badge).toHaveTextContent(/Profile strength: (Strong|Exceptional) \([7-9][0-9]\/100\)/);
  });

  it('safely handles empty name strings for avatar initial without crashing', () => {
    const emptyNameProfile = { ...mockProfile, name: '' };
    render(
      <ProfileView
        profile={emptyNameProfile}
        user={{ displayName: '' }}
        onSaveProfile={vi.fn()}
        isChatActive={false}
      />,
    );

    expect(screen.getByText('U')).toBeInTheDocument();
  });
});

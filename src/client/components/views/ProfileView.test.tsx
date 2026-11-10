import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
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
      targetCompanies: {
        similarTo: [],
        wouldLike: [],
        exclusions: [],
        companyStage: { value: 'Growth-stage preferred; enterprise least preferred', provenance: 'ai' },
      },
      targetJobs: {
        exampleRoleTitles: [{ text: 'Senior TPM', provenance: 'user' }],
        levelFloor: { value: 'Staff', provenance: 'user' },
        exclusions: [],
      },
      location: {
        mustHave: [
          { text: 'San Francisco, CA', provenance: 'user' },
          { text: 'Remote', provenance: 'user' },
        ],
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

  it('filters out dummy extraction placeholders and displays real candidate role and company', () => {
    const dummyExperienceProfile: Profile = {
      ...mockProfile,
      experience: [
        { id: '1', role: 'Extracted Experience', company: 'Analyzed from Resume', period: 'Past - Present' },
      ],
      nextRole: 'Senior Technical Program Manager',
    };

    render(
      <ProfileView
        profile={dummyExperienceProfile}
        user={{ displayName: 'Nicholas Ng' }}
        onSaveProfile={vi.fn()}
        isChatActive={false}
      />,
    );

    // Verify it displayed nextRole instead of 'Extracted Experience'
    expect(screen.getByText('Senior Technical Program Manager')).toBeInTheDocument();
    expect(screen.queryByText('Extracted Experience')).not.toBeInTheDocument();
    expect(screen.queryByText('Analyzed from Resume')).not.toBeInTheDocument();

    // Verify 'Where you have worked' section is completely removed
    expect(screen.queryByText(/Where Nicholas Ng worked/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Where you have worked/i)).not.toBeInTheDocument();
  });

  it('renders a readable title when nextRole is a legacy JSON object string', () => {
    const legacyProfile = {
      ...mockProfile,
      experience: [],
      nextRole: JSON.stringify({
        floor_title: 'Technical Program Manager',
        target_title_two_years: 'Lead/Group Program Manager',
        scope: 'One program owned deeply but reaching across several teams.',
      }),
    } as unknown as Profile;

    render(
      <ProfileView
        profile={legacyProfile}
        user={{ displayName: 'Nicholas Ng' }}
        onSaveProfile={vi.fn()}
        isChatActive={false}
      />,
    );

    expect(screen.getByText('Technical Program Manager')).toBeInTheDocument();
    expect(screen.queryByText(/"floor_title"/)).not.toBeInTheDocument();
  });

  it('uses a field-agnostic skills section heading', () => {    render(
      <ProfileView
        profile={mockProfile}
        user={{ displayName: 'Nicholas Ng' }}
        onSaveProfile={vi.fn()}
        isChatActive={false}
      />,
    );

    expect(screen.getByText('Skills & Tools')).toBeInTheDocument();
    expect(screen.queryByText('Technical Leadership & Program Toolkit')).not.toBeInTheDocument();
    expect(screen.getByText('Company stage: Growth-stage preferred; enterprise least preferred')).toBeInTheDocument();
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

  it('displays a compact location summary from searchBrief.location.mustHave', () => {
    render(
      <ProfileView
        profile={mockProfile}
        user={{ displayName: 'Nicholas Ng' }}
        onSaveProfile={vi.fn()}
        isChatActive={false}
      />,
    );

    expect(screen.getByText('San Francisco, CA · Remote')).toBeInTheDocument();
  });

  it('truncates a verbose legacy location signal instead of rendering the sentence', () => {
    const baseBrief = mockProfile.searchBrief!;
    const verboseLocationProfile = {
      ...mockProfile,
      searchBrief: {
        ...baseBrief,
        location: {
          ...baseBrief.location!,
          mustHave: [],
          wouldLike: [
            { text: 'Bay Area (SF / Peninsula / South Bay) is the primary geography', provenance: 'ai' },
            { text: 'Sacramento area is workable as a secondary location — parents live there', provenance: 'ai' },
          ],
        },
      },
    } as unknown as Profile;

    render(
      <ProfileView
        profile={verboseLocationProfile}
        user={{ displayName: 'Nicholas Ng' }}
        onSaveProfile={vi.fn()}
        isChatActive={false}
      />,
    );

    expect(screen.queryByText(/parents live there/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/primary geography/i)).not.toBeInTheDocument();
  });

  it('computes dynamic profile strength and opens dimensional breakdown popover on click', () => {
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

    // Popover is initially closed
    expect(screen.queryByTestId('profile-strength-breakdown-popover')).not.toBeInTheDocument();

    // Click badge to open popover
    fireEvent.click(badge);
    const popover = screen.getByTestId('profile-strength-breakdown-popover');
    expect(popover).toBeInTheDocument();
    expect(within(popover).getByText('Strength Breakdown')).toBeInTheDocument();
    expect(within(popover).getByText('Bio & Executive Narrative')).toBeInTheDocument();
    expect(within(popover).getByText('Core Skills')).toBeInTheDocument();
    expect(within(popover).getByText('Compensation Calibration')).toBeInTheDocument();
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

  it('renders the preferences editor directly when initialTab="editor" is provided', () => {
    render(
      <ProfileView
        profile={mockProfile}
        user={{ displayName: 'Nicholas Ng' }}
        onSaveProfile={vi.fn()}
        isChatActive={false}
        initialTab="editor"
      />,
    );

    expect(screen.getByText('Advanced — raw profile JSON')).toBeInTheDocument();
    expect(screen.getByTestId('search-brief-view')).toBeInTheDocument();
  });

  it('labels the editor tab "Edit preferences"', () => {
    render(
      <ProfileView
        profile={mockProfile}
        user={{ displayName: 'Nicholas Ng' }}
        onSaveProfile={vi.fn()}
        isChatActive={false}
      />,
    );

    expect(screen.getByRole('button', { name: 'Edit preferences' })).toBeInTheDocument();
  });
});

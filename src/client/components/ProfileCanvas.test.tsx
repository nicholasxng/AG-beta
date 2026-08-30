import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ProfileCanvas } from './ProfileCanvas';
import { UserProfile } from '../types';

describe('ProfileCanvas', () => {
  it('renders "No Profile Extracted Yet" when status is PENDING with empty data', () => {
    const profile: UserProfile = { status: 'PENDING' };
    render(<ProfileCanvas profile={profile} />);
    expect(screen.getByText(/No Profile Extracted Yet/i)).toBeInTheDocument();
  });

  it('renders profile data when status is VERIFYING or COMPLETE', () => {
    const profile: UserProfile = {
      status: 'VERIFYING',
      experience: 'Software Engineer at TechCorp',
      skills: ['React', 'Node.js'],
      intangibles: 'Fast learner',
      motivations: 'Building great products',
      nextRole: 'Senior Frontend Engineer',
    };
    render(<ProfileCanvas profile={profile} />);

    expect(screen.getByText('Senior Frontend Engineer')).toBeInTheDocument();
    expect(screen.getByText('Software Engineer at TechCorp')).toBeInTheDocument();
    expect(screen.getByText('React')).toBeInTheDocument();
    expect(screen.getByText('Node.js')).toBeInTheDocument();
    expect(screen.getByText('Fast learner')).toBeInTheDocument();
    expect(screen.getByText('Building great products')).toBeInTheDocument();
  });

  it('renders timeline items when experience is an array of structured items', () => {
    const profile: UserProfile = {
      status: 'COMPLETE',
      nextRole: 'Principal Architect',
      experience: [
        { id: '1', role: 'Staff Engineer', company: 'Acme Corp', period: '2022 - Present', aiNote: 'Led core platform' },
      ],
      skills: ['TypeScript'],
    };
    render(<ProfileCanvas profile={profile} />);

    expect(screen.getByText('Principal Architect')).toBeInTheDocument();
    expect(screen.getByText('Staff Engineer')).toBeInTheDocument();
    expect(screen.getByText('Acme Corp')).toBeInTheDocument();
    expect(screen.getByText('2022 - Present')).toBeInTheDocument();
    expect(screen.getByText('Led core platform')).toBeInTheDocument();
  });
});


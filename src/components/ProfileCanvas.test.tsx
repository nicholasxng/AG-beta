import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ProfileCanvas } from './ProfileCanvas';
import { UserProfile } from '../agents/onboardingWorkflow';

describe('ProfileCanvas', () => {
  it('renders "Waiting for resume upload..." when status is PENDING', () => {
    const profile: UserProfile = { status: 'PENDING' };
    render(<ProfileCanvas profile={profile} />);
    expect(screen.getByText(/Waiting for resume upload.../i)).toBeInTheDocument();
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
    
    expect(screen.getByText('Your Profile Canvas')).toBeInTheDocument();
    expect(screen.getByText('Senior Frontend Engineer')).toBeInTheDocument();
    expect(screen.getByText('Software Engineer at TechCorp')).toBeInTheDocument();
    expect(screen.getByText('React')).toBeInTheDocument();
    expect(screen.getByText('Node.js')).toBeInTheDocument();
    expect(screen.getByText('Fast learner')).toBeInTheDocument();
    expect(screen.getByText('Building great products')).toBeInTheDocument();
  });

  it('renders "Analyzing..." placeholders when fields are missing', () => {
    const profile: UserProfile = {
      status: 'VERIFYING',
    };
    render(<ProfileCanvas profile={profile} />);
    
    const analyzingElements = screen.getAllByText('Analyzing...');
    expect(analyzingElements.length).toBeGreaterThan(0);
  });
});

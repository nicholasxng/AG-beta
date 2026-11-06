import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ProfileFitCalibration } from './ProfileFitCalibration';

// Tests: ProfileFitCalibration renders fit categories and handles empty lists (docs/designs/ui-patterns.md 2.1)
describe('ProfileFitCalibration Component', () => {
  it('renders all fit categories and their items when populated', () => {
    render(
      <ProfileFitCalibration
        fitExcellent={[{ text: 'Distributed systems experience', provenance: 'user' }]}
        fitGood={[{ text: 'TypeScript proficiency', provenance: 'user' }]}
        fitBorderline={[{ text: 'Relocation required', provenance: 'user' }]}
        fitNotAFit={[{ text: 'Strictly on-site roles', provenance: 'user' }]}
      />,
    );

    expect(screen.getByText('Fit & Culture Calibration')).toBeInTheDocument();
    expect(screen.getByText('Excellent Match')).toBeInTheDocument();
    expect(screen.getByText('Distributed systems experience')).toBeInTheDocument();
    expect(screen.getByText('Good Match')).toBeInTheDocument();
    expect(screen.getByText('TypeScript proficiency')).toBeInTheDocument();
    expect(screen.getByText('Borderline / Trade-offs')).toBeInTheDocument();
    expect(screen.getByText('Relocation required')).toBeInTheDocument();
    expect(screen.getByText('Not a Fit (Hard Stop)')).toBeInTheDocument();
    expect(screen.getByText('Strictly on-site roles')).toBeInTheDocument();
  });

  it('does not render category sections when fit arrays are empty', () => {
    render(
      <ProfileFitCalibration
        fitExcellent={[]}
        fitGood={[]}
        fitBorderline={[]}
        fitNotAFit={[]}
      />,
    );

    expect(screen.getByText('Fit & Culture Calibration')).toBeInTheDocument();
    expect(screen.queryByText('Excellent Match')).not.toBeInTheDocument();
    expect(screen.queryByText('Good Match')).not.toBeInTheDocument();
    expect(screen.queryByText('Borderline / Trade-offs')).not.toBeInTheDocument();
    expect(screen.queryByText('Not a Fit (Hard Stop)')).not.toBeInTheDocument();
  });
});

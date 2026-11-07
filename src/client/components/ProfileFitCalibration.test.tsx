import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ProfileFitCalibration } from './ProfileFitCalibration';

// Tests: ProfileFitCalibration renders fit categories and handles empty lists (docs/designs/ui-patterns.md 2.1)
describe('ProfileFitCalibration Component', () => {
  it('renders all fit categories and scopes items to their sections when populated', () => {
    render(<ProfileFitCalibration
      fitExcellent={[{ text: 'Distributed systems experience', provenance: 'user' }]}
      fitGood={[{ text: 'TypeScript proficiency', provenance: 'user' }]}
      fitBorderline={[{ text: 'Relocation required', provenance: 'user' }]}
      fitNotAFit={[{ text: 'Strictly on-site roles', provenance: 'user' }]}
    />);

    expect(screen.getByText('Fit & Culture Calibration')).toBeInTheDocument();
    const exc = screen.getByText('Excellent Match').closest('.rounded-lg') as HTMLElement;
    expect(within(exc).getByText('Distributed systems experience')).toBeInTheDocument();
    const good = screen.getByText('Good Match').closest('.rounded-lg') as HTMLElement;
    expect(within(good).getByText('TypeScript proficiency')).toBeInTheDocument();
    const bord = screen.getByText('Borderline / Trade-offs').closest('.rounded-lg') as HTMLElement;
    expect(within(bord).getByText('Relocation required')).toBeInTheDocument();
    const notFit = screen.getByText('Not a Fit (Hard Stop)').closest('.rounded-lg') as HTMLElement;
    expect(within(notFit).getByText('Strictly on-site roles')).toBeInTheDocument();
  });

  it('renders only the populated category in mixed-state profiles', () => {
    render(<ProfileFitCalibration
      fitExcellent={[]}
      fitGood={[{ text: 'TypeScript proficiency', provenance: 'user' }]}
      fitBorderline={[]}
      fitNotAFit={[]}
    />);
    const good = screen.getByText('Good Match').closest('.rounded-lg') as HTMLElement;
    expect(within(good).getByText('TypeScript proficiency')).toBeInTheDocument();
    expect(screen.queryByText('Excellent Match')).not.toBeInTheDocument();
    expect(screen.queryByText('Borderline / Trade-offs')).not.toBeInTheDocument();
    expect(screen.queryByText('Not a Fit (Hard Stop)')).not.toBeInTheDocument();
  });

  it('does not render category sections when fit arrays are empty', () => {
    render(<ProfileFitCalibration fitExcellent={[]} fitGood={[]} fitBorderline={[]} fitNotAFit={[]} />);
    expect(screen.getByText('Fit & Culture Calibration')).toBeInTheDocument();
    expect(screen.queryByText('Excellent Match')).not.toBeInTheDocument();
    expect(screen.queryByText('Good Match')).not.toBeInTheDocument();
    expect(screen.queryByText('Borderline / Trade-offs')).not.toBeInTheDocument();
    expect(screen.queryByText('Not a Fit (Hard Stop)')).not.toBeInTheDocument();
  });
});

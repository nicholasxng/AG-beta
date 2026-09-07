import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Briefcase } from 'lucide-react';
import { NavItem } from './NavItem';

describe('NavItem (AGY-183)', () => {
  it('renders expanded mode with label, icon, and numeric badge', () => {
    const handleClick = vi.fn();
    render(
      <NavItem
        id="jobs"
        icon={Briefcase}
        label="Jobs"
        badge="6"
        active={true}
        collapsed={false}
        onClick={handleClick}
      />,
    );

    expect(screen.getByText('Jobs')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Jobs/i }));
    expect(handleClick).toHaveBeenCalledWith('jobs');
  });

  it('renders collapsed mode with floating hover tooltip and collapsed dot indicator', () => {
    const handleClick = vi.fn();
    const { container } = render(
      <NavItem
        id="jobs"
        icon={Briefcase}
        label="Jobs"
        badge="6"
        active={false}
        collapsed={true}
        onClick={handleClick}
      />,
    );

    const button = screen.getByRole('button', { name: /Jobs/i });
    expect(button).toHaveAttribute('title', 'Jobs');

    // Floating hover tooltip exists
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip).toBeInTheDocument();
    expect(tooltip).toHaveTextContent('Jobs');

    // Dot indicator exists for collapsed badge
    const dot = container.querySelector('.rounded-full.bg-blue-500, .rounded-full.bg-brand-primary');
    expect(dot).toBeInTheDocument();

    fireEvent.click(button);
    expect(handleClick).toHaveBeenCalledWith('jobs');
  });

  it('triggers onClick on Enter and Space keyboard navigation', () => {
    const handleClick = vi.fn();
    render(
      <NavItem
        id="inbox"
        icon={Briefcase}
        label="Inbox"
        collapsed={false}
        onClick={handleClick}
      />,
    );

    const item = screen.getByRole('button', { name: /Inbox/i });
    fireEvent.keyDown(item, { key: 'Enter' });
    expect(handleClick).toHaveBeenCalledWith('inbox');

    fireEvent.keyDown(item, { key: ' ' });
    expect(handleClick).toHaveBeenCalledWith('inbox');
  });
});

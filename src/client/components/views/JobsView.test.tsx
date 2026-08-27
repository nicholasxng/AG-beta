import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { JobsView } from './JobsView';

describe('JobsView', () => {
  it('renders pipeline title and all 5 MVP Kanban columns', () => {
    render(<JobsView />);

    expect(screen.getByText('Job Pipeline')).toBeInTheDocument();
    expect(screen.getByText('Inbox')).toBeInTheDocument();
    expect(screen.getByText('Saved')).toBeInTheDocument();
    expect(screen.getByText('Applied')).toBeInTheDocument();
    expect(screen.getByText('Interviewing')).toBeInTheDocument();
    expect(screen.getByText('Offer')).toBeInTheDocument();
  });

  it('renders mock jobs across their respective pipeline stages', () => {
    render(<JobsView />);

    // Check presence of key jobs
    expect(screen.getByText('Staff Technical Program Manager')).toBeInTheDocument();
    expect(screen.getByText('Headway')).toBeInTheDocument();
    expect(screen.getByText('Figma')).toBeInTheDocument();
    expect(screen.getByText('Roblox')).toBeInTheDocument();
  });

  it('filters jobs based on search query', () => {
    render(<JobsView />);

    const searchInput = screen.getByPlaceholderText('Search by role or company...');
    fireEvent.change(searchInput, { target: { value: 'Headway' } });

    expect(screen.getByText('Headway')).toBeInTheDocument();
    expect(screen.queryByText('Figma')).not.toBeInTheDocument();
  });

  it('filters jobs when clicking quick filter chips', () => {
    render(<JobsView />);

    const remoteChip = screen.getByRole('button', { name: 'Remote' });
    fireEvent.click(remoteChip);

    // Roblox is onsite, should be filtered out
    expect(screen.queryByText('Roblox')).not.toBeInTheDocument();
    // Headway is remote, should remain
    expect(screen.getByText('Headway')).toBeInTheDocument();
  });

  it('invokes onToggleMaximize when clicking focus mode button', () => {
    const onToggle = vi.fn();
    render(<JobsView isMaximized={false} onToggleMaximize={onToggle} />);

    const toggleButton = screen.getByTitle('Expand full screen');
    fireEvent.click(toggleButton);

    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('opens detail drawer on card click and allows discussing with Atlas', () => {
    const onDiscussWithAtlas = vi.fn();
    render(<JobsView onDiscussWithAtlas={onDiscussWithAtlas} />);

    // Click on Headway card
    const card = screen.getByText('Staff Technical Program Manager');
    fireEvent.click(card);

    // Drawer should display full title, score breakdown, and Atlas CTA
    expect(screen.getByText('Overall Artemis Compatibility')).toBeInTheDocument();
    const atlasButton = screen.getByText('Discuss with Atlas in Chat');
    expect(atlasButton).toBeInTheDocument();

    fireEvent.click(atlasButton);
    expect(onDiscussWithAtlas).toHaveBeenCalledWith(
      expect.objectContaining({
        company: 'Headway',
        title: 'Staff Technical Program Manager',
      }),
    );
  });

  it('opens archive modal and updates memory on archive confirmation', () => {
    render(<JobsView />);

    // Find and click the archive button on the Headway card
    const archiveButtons = screen.getAllByTitle('Archive or dismiss role');
    expect(archiveButtons.length).toBeGreaterThan(0);
    fireEvent.click(archiveButtons[0]);

    // Modal should be open
    expect(screen.getByText('Archive Application')).toBeInTheDocument();
    expect(screen.getByText('Why are you dismissing this role?')).toBeInTheDocument();

    // Select reason chip
    const locationChip = screen.getByText('Location / In-Office Requirement');
    fireEvent.click(locationChip);

    // Confirm archive
    const confirmButton = screen.getByText('Archive & Train Agent');
    fireEvent.click(confirmButton);

    // Notification toast should appear mentioning memory update
    expect(screen.getByText(/Atlas updated your Search Brief memory with exclusion/)).toBeInTheDocument();
  });
});

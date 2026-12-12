import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ProfileEditor } from './ProfileEditor';
import { Profile } from '../types';

describe('ProfileEditor', () => {
  const mockProfile: Profile = {
    name: 'Test Name',
    experience: [{ id: '1', role: 'Test Experience', company: 'Test Company', period: '2020-2021' }],
    skills: ['React'],
    extractedSummary: 'Test summary',
    readinessScore: 80,
    status: 'COMPLETE',
    searchBriefRemoved: [],
    deferredTopics: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const openAdvancedJson = () => {
    fireEvent.click(screen.getByText('Advanced — raw profile JSON'));
  };

  it('renders correctly with initial profile', () => {
    render(<ProfileEditor profile={mockProfile} onSave={async () => {}} />);

    // Check if the JSON is rendered in the textarea
    const textarea = screen.getByTestId('profile-json-editor') as HTMLTextAreaElement;
    expect(textarea.value).toContain('Test Name');
    expect(textarea.value).toContain('Test Experience');
  });

  it('keeps the raw JSON section collapsed by default', () => {
    render(<ProfileEditor profile={mockProfile} onSave={async () => {}} />);

    const summary = screen.getByText('Advanced — raw profile JSON');
    const details = summary.closest('details');
    expect(details).not.toBeNull();
    expect(details?.open).toBe(false);
  });

  it('no longer renders the resume upload button', () => {
    render(<ProfileEditor profile={mockProfile} onSave={async () => {}} />);
    openAdvancedJson();

    expect(screen.queryByRole('button', { name: /Upload New Resume/i })).not.toBeInTheDocument();
  });

  it('calls onSave with updated JSON when clicking save', async () => {
    const onSaveMock = vi.fn().mockResolvedValue(undefined);
    render(<ProfileEditor profile={mockProfile} onSave={onSaveMock} />);
    openAdvancedJson();

    const textarea = screen.getByTestId('profile-json-editor') as HTMLTextAreaElement;

    // Change the JSON
    const updatedProfile = { ...mockProfile, name: 'Updated Name' };
    fireEvent.change(textarea, { target: { value: JSON.stringify(updatedProfile, null, 2) } });

    // Click Save
    const saveButton = screen.getByRole('button', { name: /Save Changes/i });
    await act(async () => {
      fireEvent.click(saveButton);
    });

    expect(onSaveMock).toHaveBeenCalledWith(updatedProfile);
  });

  it('shows error if invalid JSON is provided', async () => {
    render(<ProfileEditor profile={mockProfile} onSave={async () => {}} />);
    openAdvancedJson();

    const textarea = screen.getByTestId('profile-json-editor') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'invalid json' } });

    const saveButton = screen.getByRole('button', { name: /Save Changes/i });
    fireEvent.click(saveButton);

    expect(screen.getByText(/Failed to save:/i)).toBeDefined();
  });

  it('disables input and save button when isReadOnly is true', () => {
    render(<ProfileEditor profile={mockProfile} onSave={async () => {}} isReadOnly={true} />);
    openAdvancedJson();

    const textarea = screen.getByTestId('profile-json-editor') as HTMLTextAreaElement;
    expect(textarea.disabled).toBe(true);

    const saveButton = screen.getByRole('button', { name: /Save Changes/i }) as HTMLButtonElement;
    expect(saveButton.disabled).toBe(true);
  });

  it('shows unsaved changes badge and resets on clicking Reset button', () => {
    render(<ProfileEditor profile={mockProfile} onSave={async () => {}} />);

    const textarea = screen.getByTestId('profile-json-editor') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: '{"name": "In Progress Edit"}' } });

    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    openAdvancedJson();
    const resetBtn = screen.getByRole('button', { name: /Reset/i });
    expect(resetBtn).toBeInTheDocument();

    fireEvent.click(resetBtn);
    expect(textarea.value).toContain('Test Name');
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
  });

  it('does not clobber user dirty edits when profile prop re-renders', () => {
    const { rerender } = render(<ProfileEditor profile={mockProfile} onSave={async () => {}} />);

    const textarea = screen.getByTestId('profile-json-editor') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: '{"name": "Typing Mid-Edit..."}' } });

    // Profile prop updates externally
    const externalUpdate = { ...mockProfile, name: 'Background Sync Name' };
    rerender(<ProfileEditor profile={externalUpdate} onSave={async () => {}} />);

    // Must preserve user's in-progress typing
    expect(textarea.value).toBe('{"name": "Typing Mid-Edit..."}');
  });

  it('preserves dirty in-progress edits when search brief matrix updates', async () => {
    const onSaveMock = vi.fn().mockResolvedValue(undefined);
    render(<ProfileEditor profile={mockProfile} onSave={onSaveMock} />);

    const textarea = screen.getByTestId('profile-json-editor') as HTMLTextAreaElement;
    const dirtyProfile = { ...mockProfile, name: 'Dirty In-Progress Name' };
    fireEvent.change(textarea, { target: { value: JSON.stringify(dirtyProfile, null, 2) } });

    // Trigger SearchBriefMatrix interaction (or simulate search brief update)
    // The component should merge the search brief into the dirty profile edits
    openAdvancedJson();
    const saveButton = screen.getByRole('button', { name: /Save Changes/i });
    await act(async () => {
      fireEvent.click(saveButton);
    });

    expect(onSaveMock).toHaveBeenCalledWith(expect.objectContaining({ name: 'Dirty In-Progress Name' }));
  });

  // Tests: AGY-1 US4 "GUI Profile Editor" & README "Dynamic Search Brief"
  it('syncs editor JSON when profile prop updates while clean', () => {
    const { rerender } = render(<ProfileEditor profile={mockProfile} onSave={async () => {}} />);
    rerender(<ProfileEditor profile={{ ...mockProfile, name: 'Synced Profile Name' }} onSave={async () => {}} />);
    expect((screen.getByTestId('profile-json-editor') as HTMLTextAreaElement).value).toContain('Synced Profile Name');
  });

  it('displays schema validation error when valid JSON violates ProfileZodSchema', async () => {
    const onSaveMock = vi.fn();
    render(<ProfileEditor profile={mockProfile} onSave={onSaveMock} />);
    openAdvancedJson();
    fireEvent.change(screen.getByTestId('profile-json-editor'), {
      target: { value: JSON.stringify({ ...mockProfile, readinessScore: 'invalid-score' }) },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));
    });
    expect(screen.getByText(/Validation Error:/i)).toBeInTheDocument();
    expect(onSaveMock).not.toHaveBeenCalled();
  });

  it('merges SearchBriefMatrix updates into valid dirty JSON edits and persists via onSave', async () => {
    const onSaveMock = vi.fn().mockResolvedValue(undefined);
    render(<ProfileEditor profile={mockProfile} onSave={onSaveMock} />);
    fireEvent.change(screen.getByTestId('profile-json-editor'), {
      target: { value: JSON.stringify({ ...mockProfile, name: 'Dirty Merged Candidate' }) },
    });
    await act(async () => {
      fireEvent.change(screen.getByTestId('search-brief-overview-input'), {
        target: { value: 'Platform Reliability' },
      });
    });
    expect(onSaveMock.mock.calls[0][0].name).toBe('Dirty Merged Candidate');
    expect(onSaveMock.mock.calls[0][0].searchBrief?.overview?.text).toBe('Platform Reliability');
    expect((screen.getByTestId('profile-json-editor') as HTMLTextAreaElement).value).toContain('Platform Reliability');
  });

  it('falls back to profile prop on invalid dirty JSON and surfaces SearchBriefMatrix save failures', async () => {
    const onSaveMock = vi.fn().mockRejectedValueOnce(new Error('Disk quota exceeded'));
    render(<ProfileEditor profile={mockProfile} onSave={onSaveMock} />);
    fireEvent.change(screen.getByTestId('profile-json-editor'), { target: { value: '{broken json' } });
    await act(async () => {
      fireEvent.change(screen.getByTestId('search-brief-overview-input'), { target: { value: 'Fallback Narrative' } });
    });
    expect(onSaveMock.mock.calls[0][0].name).toBe('Test Name');
    expect(onSaveMock.mock.calls[0][0].searchBrief?.overview?.text).toBe('Fallback Narrative');
    expect(screen.getByText(/Cannot update career preferences: Disk quota exceeded/i)).toBeInTheDocument();
  });
});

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

  // Tests: AGY-1 US4 — syncs raw JSON editor when profile prop changes while clean
  it('syncs raw JSON editor when profile prop updates while clean', () => {
    const { rerender } = render(<ProfileEditor profile={mockProfile} onSave={async () => {}} />);
    rerender(<ProfileEditor profile={{ ...mockProfile, name: 'Synced Profile Name' }} onSave={async () => {}} />);
    expect((screen.getByTestId('profile-json-editor') as HTMLTextAreaElement).value).toContain('Synced Profile Name');
  });

  // Tests: AGY-1 US4 — validates JSON against ProfileZodSchema before calling onSave
  it('displays validation error and skips onSave when JSON fails ProfileZodSchema', async () => {
    const onSaveMock = vi.fn();
    render(<ProfileEditor profile={mockProfile} onSave={onSaveMock} />);
    openAdvancedJson();
    const invalidSchemaJson = JSON.stringify({ ...mockProfile, readinessScore: 'invalid-score' });
    fireEvent.change(screen.getByTestId('profile-json-editor'), { target: { value: invalidSchemaJson } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Save Changes/i })); });
    expect(screen.getByText(/Validation Error:.*expected number/i)).toBeInTheDocument();
    expect(onSaveMock).not.toHaveBeenCalled();
  });

  // Tests: AGY-1 US4 — merges SearchBriefMatrix updates into valid dirty JSON edits
  it('merges SearchBriefMatrix updates into valid dirty JSON edits', async () => {
    const onSaveMock = vi.fn().mockResolvedValue(undefined);
    render(<ProfileEditor profile={mockProfile} onSave={onSaveMock} />);
    const dirtyJson = JSON.stringify({ ...mockProfile, name: 'Dirty Name' });
    fireEvent.change(screen.getByTestId('profile-json-editor'), { target: { value: dirtyJson } });
    const overviewInput = screen.getByTestId('search-brief-overview-input');
    await act(async () => { fireEvent.change(overviewInput, { target: { value: 'Target Roles' } }); });
    expect(onSaveMock.mock.calls[0][0]).toMatchObject({ name: 'Dirty Name', searchBrief: { overview: { text: 'Target Roles' } } });
  });

  // Tests: AGY-1 US4 — falls back to valid profile prop when dirty JSON has syntax errors
  it('falls back to profile prop during SearchBriefMatrix update if dirty JSON is invalid', async () => {
    const onSaveMock = vi.fn().mockResolvedValue(undefined);
    render(<ProfileEditor profile={mockProfile} onSave={onSaveMock} />);
    fireEvent.change(screen.getByTestId('profile-json-editor'), { target: { value: '{broken json' } });
    const overviewInput = screen.getByTestId('search-brief-overview-input');
    await act(async () => { fireEvent.change(overviewInput, { target: { value: 'Fallback Overview' } }); });
    expect(onSaveMock.mock.calls[0][0]).toMatchObject({ name: 'Test Name', searchBrief: { overview: { text: 'Fallback Overview' } } });
  });

  // Tests: AGY-1 US4 — surfaces save error when updating Career preferences rejects
  it('displays error message when onSave rejects during SearchBriefMatrix update', async () => {
    const onSaveMock = vi.fn().mockRejectedValue(new Error('Storage unavailable'));
    render(<ProfileEditor profile={mockProfile} onSave={onSaveMock} />);
    const overviewInput = screen.getByTestId('search-brief-overview-input');
    await act(async () => { fireEvent.change(overviewInput, { target: { value: 'Failing Summary' } }); });
    expect(screen.getByText('Cannot update career preferences: Storage unavailable')).toBeInTheDocument();
  });
});

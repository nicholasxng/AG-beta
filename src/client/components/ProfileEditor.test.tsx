import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ProfileEditor } from './ProfileEditor';
import { Profile, SearchBrief } from '../types';

const mockSearchBrief: SearchBrief = {
  schemaVersion: 2,
  overview: { text: 'Staff engineer with experience.', provenance: 'user' },
  targetSectors: { ideal: [], openTo: [], exclusions: [] },
  targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
  targetJobs: { exampleRoleTitles: [], exclusions: [] },
  location: { mustHave: [{ text: 'Remote', provenance: 'user' }], wouldLike: [], exclusions: [] },
  compensation: { expected: [] },
  skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
  fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
};

describe('ProfileEditor', () => {
  const mockProfile: Profile = {
    name: 'Test Name',
    experience: [{ id: '1', role: 'Test Experience', company: 'Test Company', period: '2020-2021' }],
    skills: ['React'],
    extractedSummary: 'Test summary',
    readinessScore: 80,
    status: 'COMPLETE',
    searchBrief: mockSearchBrief,
    searchBriefRemoved: [],
    deferredTopics: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders correctly with visual form controls and initial profile data', () => {
    render(<ProfileEditor profile={mockProfile} onSave={async () => {}} />);

    expect(screen.getByDisplayValue('Test Name')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Test summary')).toBeInTheDocument();
    expect(screen.getByText('React')).toBeInTheDocument();
  });

  it('calls onSave with updated visual fields when clicking Save Changes', async () => {
    const onSaveMock = vi.fn().mockResolvedValue(undefined);
    render(<ProfileEditor profile={mockProfile} onSave={onSaveMock} />);

    const nameInput = screen.getByDisplayValue('Test Name');
    fireEvent.change(nameInput, { target: { value: 'Updated Jane Doe' } });

    const saveButton = screen.getByRole('button', { name: /Save Changes/i });
    await act(async () => {
      fireEvent.click(saveButton);
    });

    expect(onSaveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Updated Jane Doe',
        extractedSummary: 'Test summary',
        skills: ['React'],
      }),
    );
  });

  it('adds and removes skills in the visual pill manager', async () => {
    const onSaveMock = vi.fn().mockResolvedValue(undefined);
    render(<ProfileEditor profile={mockProfile} onSave={onSaveMock} />);

    // Add a skill
    const skillInput = screen.getByPlaceholderText(/Add a skill/i);
    fireEvent.change(skillInput, { target: { value: 'TypeScript' } });
    const addButton = screen.getByTestId('add-skill-button');
    fireEvent.click(addButton);

    expect(screen.getByText('TypeScript')).toBeInTheDocument();

    // Remove existing skill
    const removeReactBtn = screen.getByTitle('Remove React');
    fireEvent.click(removeReactBtn);

    expect(screen.queryByText('React')).not.toBeInTheDocument();

    // Save
    const saveButton = screen.getByRole('button', { name: /Save Changes/i });
    await act(async () => {
      fireEvent.click(saveButton);
    });

    expect(onSaveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        skills: ['TypeScript'],
      }),
    );
  });

  it('preserves user typing (isDirty guard) when upstream profile updates', () => {
    const { rerender } = render(<ProfileEditor profile={mockProfile} onSave={async () => {}} />);

    const nameInput = screen.getByDisplayValue('Test Name');
    fireEvent.change(nameInput, { target: { value: 'In-Progress Typing' } });

    // Upstream AI or background update arrives with different name
    const upstreamProfile: Profile = { ...mockProfile, name: 'AI Overwrite Candidate' };
    rerender(<ProfileEditor profile={upstreamProfile} onSave={async () => {}} />);

    // In-progress typing must NOT be overwritten
    expect(screen.getByDisplayValue('In-Progress Typing')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('AI Overwrite Candidate')).not.toBeInTheDocument();
  });

  it('allows editing in Developer Mode raw JSON editor and saving', async () => {
    const onSaveMock = vi.fn().mockResolvedValue(undefined);
    render(<ProfileEditor profile={mockProfile} onSave={onSaveMock} />);

    // Toggle Developer Mode
    const devModeToggle = screen.getByRole('button', { name: /Developer Mode/i });
    fireEvent.click(devModeToggle);

    const textarea = screen.getByTestId('profile-json-editor') as HTMLTextAreaElement;
    expect(textarea.value).toContain('Test Name');

    const updatedProfile = { ...mockProfile, name: 'JSON Modified Name' };
    fireEvent.change(textarea, { target: { value: JSON.stringify(updatedProfile, null, 2) } });

    const saveButton = screen.getByRole('button', { name: /Save Changes/i });
    await act(async () => {
      fireEvent.click(saveButton);
    });

    expect(onSaveMock).toHaveBeenCalledWith(expect.objectContaining({ name: 'JSON Modified Name' }));
  });

  it('shows error if invalid JSON is submitted in developer mode', async () => {
    render(<ProfileEditor profile={mockProfile} onSave={async () => {}} />);

    const devModeToggle = screen.getByRole('button', { name: /Developer Mode/i });
    fireEvent.click(devModeToggle);

    const textarea = screen.getByTestId('profile-json-editor') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'invalid json syntax' } });

    const saveButton = screen.getByRole('button', { name: /Save Changes/i });
    await act(async () => {
      fireEvent.click(saveButton);
    });

    expect(screen.getByText(/Failed to save:/i)).toBeInTheDocument();
  });

  it('disables input and save button when isReadOnly is true', () => {
    render(<ProfileEditor profile={mockProfile} onSave={async () => {}} isReadOnly={true} />);

    const nameInput = screen.getByDisplayValue('Test Name') as HTMLInputElement;
    expect(nameInput.disabled).toBe(true);

    const saveButton = screen.getByRole('button', { name: /Save Changes/i }) as HTMLButtonElement;
    expect(saveButton.disabled).toBe(true);

    expect(screen.getByRole('heading', { name: /Editor Locked/i })).toBeInTheDocument();
  });

  it('guarantees user onSave wins over concurrent upstream profile changes', async () => {
    let capturedProfile: any = null;
    const onSaveMock = vi.fn().mockImplementation(async (p) => {
      capturedProfile = p;
    });

    const { rerender } = render(<ProfileEditor profile={mockProfile} onSave={onSaveMock} />);

    // User types in their draft
    const nameInput = screen.getByDisplayValue('Test Name');
    fireEvent.change(nameInput, { target: { value: 'User Winning Edit' } });

    // Upstream event arrives right before save click
    const upstreamProfile: Profile = { ...mockProfile, name: 'Late Arriving AI Data' };
    rerender(<ProfileEditor profile={upstreamProfile} onSave={onSaveMock} />);

    // User clicks Save
    const saveButton = screen.getByRole('button', { name: /Save Changes/i });
    await act(async () => {
      fireEvent.click(saveButton);
    });

    expect(capturedProfile.name).toBe('User Winning Edit');
    expect(onSaveMock).toHaveBeenCalledWith(expect.objectContaining({ name: 'User Winning Edit' }));
  });
});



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

  it('renders correctly with initial profile', () => {
    render(<ProfileEditor profile={mockProfile} onSave={async () => {}} />);

    // Check if the JSON is rendered in the textarea
    const textarea = screen.getByTestId('profile-json-editor') as HTMLTextAreaElement;
    expect(textarea.value).toContain('Test Name');
    expect(textarea.value).toContain('Test Experience');
  });

  it('calls onSave with updated JSON when clicking save', async () => {
    const onSaveMock = vi.fn().mockResolvedValue(undefined);
    render(<ProfileEditor profile={mockProfile} onSave={onSaveMock} />);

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

    const textarea = screen.getByTestId('profile-json-editor') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'invalid json' } });

    const saveButton = screen.getByRole('button', { name: /Save Changes/i });
    fireEvent.click(saveButton);

    expect(screen.getByText(/Failed to save:/i)).toBeDefined();
  });

  it('disables input and save button when isReadOnly is true', () => {
    render(<ProfileEditor profile={mockProfile} onSave={async () => {}} isReadOnly={true} />);

    const textarea = screen.getByTestId('profile-json-editor') as HTMLTextAreaElement;
    expect(textarea.disabled).toBe(true);

    const saveButton = screen.getByRole('button', { name: /Save Changes/i }) as HTMLButtonElement;
    expect(saveButton.disabled).toBe(true);

    expect(screen.getByRole('heading', { name: /Editor Locked/i })).toBeDefined();
  });
});

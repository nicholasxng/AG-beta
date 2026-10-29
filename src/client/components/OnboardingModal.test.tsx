import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OnboardingModal } from './OnboardingModal';
// Mock the dependencies
vi.mock('../lib/apiClient', () => ({
  uploadResumeApi: vi.fn(),
  initOnboardingThreadApi: vi.fn().mockResolvedValue({ thread_id: 'test-thread', profile: {} }),
}));

vi.mock('motion/react', () => ({
  motion: {
    div: ({ children, ...props }: any) => <div {...props}>{children}</div>,
    p: ({ children, ...props }: any) => <p {...props}>{children}</p>,
  },
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));

vi.mock('../lib/storage', () => ({
  uploadResumeToStorage: vi.fn(),
}));

describe('OnboardingModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders welcome step initially', () => {
    render(<OnboardingModal onComplete={() => {}} />);
    expect(screen.getByText(/Hey I'm Atlas/i)).toBeDefined();
    expect(screen.getByRole('button', { name: /Get started/i })).toBeDefined();
  });

  it('can be dismissed from the welcome step without dead-ending the user', async () => {
    const onComplete = vi.fn();
    render(<OnboardingModal onComplete={onComplete} />);

    fireEvent.click(screen.getByRole('button', { name: /skip for now/i }));

    // Skips via handleFinish so an empty thread exists before the modal closes
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith('test-thread', {}));
  });

  it('navigates from welcome to intent step', () => {
    render(<OnboardingModal onComplete={() => {}} />);
    const getStartedButton = screen.getByRole('button', { name: /Get started/i });
    fireEvent.click(getStartedButton);

    expect(screen.getByText(/What would you like help with/i)).toBeDefined();
    // 'Next' button should be disabled initially
    const nextButton = screen.getByRole('button', { name: /Next/i }) as HTMLButtonElement;
    expect(nextButton.disabled).toBe(true);
  });

  it('enables next button when an intent is selected', () => {
    render(<OnboardingModal onComplete={() => {}} />);
    // Go to intent step
    fireEvent.click(screen.getByRole('button', { name: /Get started/i }));

    // Select an intent
    const intentOption = screen.getByText(/Find a new role/i);
    fireEvent.click(intentOption);

    const nextButton = screen.getByRole('button', { name: /Next/i }) as HTMLButtonElement;
    expect(nextButton.disabled).toBe(false);
  });

  it('navigates to upload step after intent is selected', () => {
    render(<OnboardingModal onComplete={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Get started/i }));
    fireEvent.click(screen.getByText(/Find a new role/i));
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));

    expect(screen.getByText(/Got a resume to hand/i)).toBeDefined();
  });

  it('calls onComplete with resolved thread id when skipping upload', async () => {
    const onCompleteMock = vi.fn();
    render(<OnboardingModal onComplete={onCompleteMock} />);

    // Go to upload step
    fireEvent.click(screen.getByRole('button', { name: /Get started/i }));
    fireEvent.click(screen.getByText(/Find a new role/i));
    fireEvent.click(screen.getByRole('button', { name: /Next/i }));

    // Click Skip
    const skipButton = screen.getByRole('button', { name: /Skip for now/i });
    fireEvent.click(skipButton);

    await waitFor(() => {
      expect(onCompleteMock).toHaveBeenCalledWith('test-thread', {});
    });
  });
});

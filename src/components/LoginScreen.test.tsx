import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { LoginScreen } from './LoginScreen';

describe('LoginScreen', () => {
  it('renders branding and sign in button', () => {
    render(<LoginScreen handleLogin={() => {}} isAuthLoading={false} />);
    
    expect(screen.getByText(/Hey I'm Atlas/i)).toBeDefined();
    expect(screen.getByRole('button', { name: /Sign in with Google/i })).toBeDefined();
  });

  it('calls handleLogin on button click', () => {
    const handleLoginMock = vi.fn();
    render(<LoginScreen handleLogin={handleLoginMock} isAuthLoading={false} />);
    
    const button = screen.getByRole('button', { name: /Sign in with Google/i });
    fireEvent.click(button);
    
    expect(handleLoginMock).toHaveBeenCalledTimes(1);
  });

  it('disables button and shows loading text when isAuthLoading is true', () => {
    render(<LoginScreen handleLogin={() => {}} isAuthLoading={true} />);
    
    const button = screen.getByRole('button', { name: /Authenticating/i }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });
});

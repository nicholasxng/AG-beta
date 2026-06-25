/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Coach from './Coach';

window.HTMLElement.prototype.scrollIntoView = vi.fn();

vi.mock('../hooks/useAgentWorkflow', () => ({
  useWorkflowState: vi.fn(() => ({
    background: "mock bg",
    assessedJobs: [],
    generatedResume: ""
  }))
}));

describe('Coach', () => {
  beforeEach(() => {
    global.fetch = vi.fn() as any;
  });

  it('renders and calls fetch on send', async () => {
    (global.fetch as any).mockResolvedValueOnce({
      json: async () => ({ reply: "Hello from mock coach" })
    });

    const mockUpdateMessages = vi.fn();
    render(<Coach 
      profile={{ extractedSummary: "Summary", skills: [], experience: [], readinessScore: 0, name: "" }}
      onUpdateProfile={vi.fn()}
      messages={[]}
      onUpdateMessages={mockUpdateMessages}
    />);
    
    expect(screen.getByText('Account Partner Setup')).toBeTruthy();
    
    const input = screen.getByPlaceholderText(/Describe your technical/i);
    fireEvent.change(input, { target: { value: 'Hi' } });
    
    const sendButton = screen.getByRole('button', { name: /Use Microphone/i }); // Just ensuring it mounts
    
    // Send button has text "Send" inside a span
    const sendBtn = screen.getByText('Send').closest('button');
    expect(sendBtn).toBeTruthy();
    fireEvent.click(sendBtn as any);
    
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/chat/coach', expect.anything());
    });
  });
});

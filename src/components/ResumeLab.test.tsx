/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import ResumeLab from './ResumeLab';

const mockOriginalResume = {
  role: "Dev",
  company: "Tech",
  period: "2020",
  bullets: ["Did things"]
};
const mockTailoredResume = {
  role: "Engineer",
  company: "TechCorp",
  period: "2020",
  bullets: ["Engineered things"]
};
const mockEdits: any[] = [];

describe('ResumeLab', () => {
  it('renders correctly and has upload button', () => {
    render(<ResumeLab 
      originalResume={mockOriginalResume}
      tailoredResume={mockTailoredResume}
      edits={mockEdits}
      onAcceptEdit={vi.fn()}
      onRejectEdit={vi.fn()}
      onAcceptAll={vi.fn()}
      onRejectAll={vi.fn()}
      onRetailor={vi.fn()}
    />);
    
    expect(screen.getByText('Resume Lab Workspace')).toBeTruthy();
    expect(screen.getByText(/Upload PDF/i)).toBeTruthy();
  });
});

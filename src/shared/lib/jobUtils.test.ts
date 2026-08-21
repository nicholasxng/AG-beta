import { describe, it, expect } from 'vitest';
import { getJobId } from './jobUtils';
import type { Job } from '../types';

describe('jobUtils', () => {
  // Tests: getJobId logic (company/title combination, replacement, truncation, fallbacks)
  describe('getJobId', () => {
    it('should generate a valid ID with title and company', () => {
      const job: Job = { title: 'Software Engineer', company: 'Acme Corp' };
      expect(getJobId(job)).toBe('acme-corp-software-engineer');
    });

    it('should fallback to "unknown" for missing company', () => {
      const job: Job = { title: 'Backend Dev' };
      expect(getJobId(job)).toBe('unknown-backend-dev');
    });

    it('should fallback to "untitled" for missing title', () => {
      const job: Job = { company: 'Tech Inc', title: '' };
      expect(getJobId(job)).toBe('tech-inc-untitled');
    });

    it('should fallback to "unknown" and "untitled" when both are missing', () => {
      const job: Job = { title: '' };
      expect(getJobId(job)).toBe('unknown-untitled');
    });

    it('should replace special characters with hyphens', () => {
      const job: Job = { title: 'C++ Developer (Senior)!', company: 'Company @123' };
      // "Company @123-C++ Developer (Senior)!" -> "company--123-c---developer--senior--"
      expect(getJobId(job)).toBe('company--123-c---developer--senior--');
    });

    it('should slice to 100 characters', () => {
      const longString = 'a'.repeat(60);
      const job: Job = { title: longString, company: longString };
      const id = getJobId(job);
      expect(id.length).toBe(100);
      expect(id).toBe(`${longString}-${longString}`.slice(0, 100));
    });
  });
});

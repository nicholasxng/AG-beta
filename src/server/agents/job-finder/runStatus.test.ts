import { describe, it, expect } from 'vitest';
import { deriveRunStatus } from './jobFinderRunner';

function context(isDegraded: boolean, searchBrief: 'present' | 'missing' = 'present') {
  return {
    isDegraded,
    statusFlags: { searchBrief, resume: 'present', memories: 'present' },
  } as any;
}

describe('deriveRunStatus', () => {
  it('returns PARTIAL when the Search Brief is missing', () => {
    expect(deriveRunStatus(context(false, 'missing'), 5, [])).toBe('PARTIAL');
  });

  it('returns PARTIAL for a degraded run with zero qualifying yield', () => {
    expect(deriveRunStatus(context(true), 0, [])).toBe('PARTIAL');
  });

  it('returns SUCCESS for a degraded run that still qualified a role', () => {
    expect(deriveRunStatus(context(true), 1, [])).toBe('SUCCESS');
  });

  it('returns SUCCESS for a healthy zero-yield run', () => {
    expect(deriveRunStatus(context(false), 0, [])).toBe('SUCCESS');
  });

  it('returns PARTIAL when a stage failure occurred', () => {
    expect(deriveRunStatus(context(false), 2, ['PROVIDER_FAILURE'])).toBe('PARTIAL');
  });
});

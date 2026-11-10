import { describe, it, expect } from 'vitest';
import { formatLocationSummary } from './formatLocationSummary';

describe('formatLocationSummary', () => {
  it('prefers must-have locations', () => {
    expect(
      formatLocationSummary({
        mustHave: [{ text: 'San Francisco Bay Area' }, { text: 'Remote' }],
        wouldLike: [{ text: 'Sacramento' }],
      }),
    ).toBe('San Francisco Bay Area · Remote');
  });

  it('falls back to would-like locations, capped at two', () => {
    expect(
      formatLocationSummary({
        mustHave: [],
        wouldLike: [{ text: 'San Francisco Bay Area' }, { text: 'Sacramento' }, { text: 'Seattle' }],
      }),
    ).toBe('San Francisco Bay Area · Sacramento');
  });

  it('truncates a verbose legacy signal instead of showing a sentence', () => {
    const summary = formatLocationSummary({
      wouldLike: [{ text: 'Bay Area (SF / Peninsula / South Bay) is the primary geography' }],
    });

    expect(summary.length).toBeLessThanOrEqual(28);
    expect(summary.endsWith('…')).toBe(true);
    expect(summary).not.toContain('primary geography');
  });

  it('falls back when no location signals exist', () => {
    expect(formatLocationSummary(undefined)).toBe('Location Flexible');
    expect(formatLocationSummary({})).toBe('Location Flexible');
    expect(formatLocationSummary({ wouldLike: [{ text: '   ' }] })).toBe('Location Flexible');
  });

  it('dedupes a value that appears in both lists', () => {
    expect(
      formatLocationSummary({ mustHave: [{ text: 'Remote' }], wouldLike: [{ text: 'remote' }] }),
    ).toBe('Remote');
  });
});

import { describe, it, expect } from 'vitest';
import { serializeBriefToMarkdown } from './serializeBriefToMarkdown';
import { SearchBrief } from '../types';

describe('serializeBriefToMarkdown', () => {
  it('returns empty string if no brief is provided', () => {
    expect(serializeBriefToMarkdown()).toBe('');
  });

  it('serializes a complete brief with section narratives correctly', () => {
    const mockBrief: SearchBrief = {
      schemaVersion: 2,
      overview: { text: 'A seasoned cloud engineer.', provenance: 'ai' },
      targetSectors: {
        ideal: [{ text: 'Fintech', provenance: 'user' }],
        openTo: [{ text: 'Healthtech', provenance: 'user' }],
        exclusions: [{ text: 'Defense', provenance: 'user' }],
      },
      targetCompanies: {
        similarTo: [{ text: 'Vercel', provenance: 'user' }],
        wouldLike: [],
        exclusions: [],
      },
      targetJobs: {
        exampleRoleTitles: [{ text: 'Staff Platform Engineer', provenance: 'user' }],
        levelFloor: { value: 'Staff', provenance: 'user' },
        exclusions: [],
      },
      location: {
        mustHave: [{ text: 'Remote', provenance: 'user' }],
        wouldLike: [],
        exclusions: [],
      },
      compensation: {
        minimum: { value: '$150k', provenance: 'user' },
        expected: [{ text: '$180k', provenance: 'user' }],
      },
      skillsAndTools: {
        wantsToWorkWith: [{ text: 'TypeScript', provenance: 'user' }],
        exclusions: [],
      },
      fitCalibration: {
        excellent: [{ text: 'High Autonomy', provenance: 'user' }],
        good: [{ text: 'Fast Paced', provenance: 'user' }],
        borderline: [],
        notAFit: [],
      },
    };

    const markdown = serializeBriefToMarkdown(mockBrief);
    
    // Check for overview
    expect(markdown).toContain('A seasoned cloud engineer.');
    
    // Check for derived narratives in the markdown output
    expect(markdown).toContain('Ideally targeting roles in Fintech, while remaining open to opportunities in Healthtech.');
    expect(markdown).toContain('Looking for opportunities at companies similar to Vercel.');
    expect(markdown).toContain('Targeting roles such as Staff Platform Engineer.');
    expect(markdown).toContain('Must be located in or support Remote.');
    expect(markdown).toContain('Expected compensation is around $180k.');
    expect(markdown).toContain('Strongly prefers working with TypeScript.');
    
    // Check that lists render correctly
    expect(markdown).toContain('- **Excellent:** High Autonomy');
    expect(markdown).toContain('- **Good:** Fast Paced');
    expect(markdown).toContain('- **Ideal:** Fintech');
    expect(markdown).toContain('- **Open to:** Healthtech');
    expect(markdown).toContain('- **Exclusions (Hard stop):** Defense');
    expect(markdown).toContain('- **Level floor (Hard stop):** Staff');
    expect(markdown).toContain('- **Minimum (Hard stop):** $150k');
  });

  it('handles empty calibration arrays without rendering empty-tier bullet lines', () => {
    const briefWithEmptyCalibration: SearchBrief = {
      schemaVersion: 2,
      overview: { text: 'Seasoned principal architect.', provenance: 'ai' },
      targetSectors: { ideal: [], openTo: [], exclusions: [] },
      targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
      targetJobs: { exampleRoleTitles: [], exclusions: [] },
      location: { mustHave: [], wouldLike: [], exclusions: [] },
      compensation: { expected: [] },
      skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
      fitCalibration: {
        excellent: [],
        good: [],
        borderline: [],
        notAFit: [],
      },
    };

    const markdown = serializeBriefToMarkdown(briefWithEmptyCalibration);
    
    expect(markdown).toContain('Seasoned principal architect.');
    expect(markdown).toContain('## Fit calibration');
    expect(markdown).not.toContain('- **Excellent:**');
    expect(markdown).not.toContain('- **Good:**');
    expect(markdown).not.toContain('- **Borderline:**');
    expect(markdown).not.toContain('- **Not a fit:**');
  });
});

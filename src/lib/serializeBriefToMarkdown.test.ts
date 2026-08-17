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
        similarTo: [],
        wouldLike: [],
        exclusions: [],
      },
      targetJobs: {
        exampleRoleTitles: [],
        levelFloor: { value: 'Staff', provenance: 'user' },
        exclusions: [],
      },
      location: {
        mustHave: [],
        wouldLike: [],
        exclusions: [],
      },
      compensation: {
        minimum: { value: '$150k', provenance: 'user' },
        expected: [],
      },
      skillsAndTools: {
        wantsToWorkWith: [],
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
    
    // Check for derived narratives in the markdown output for the other sections
    expect(markdown).toContain('Ideally targeting roles in Fintech, while remaining open to opportunities in Healthtech. Strictly excluding roles in Defense.');
    expect(markdown).toContain('The strict level floor is Staff, with no exceptions for down-leveling.');
    expect(markdown).toContain('The absolute minimum baseline is $150k.');
    expect(markdown).not.toContain('Excellent fit: High Autonomy.');
    
    // Check that lists render correctly
    expect(markdown).toContain('- **Excellent:** High Autonomy');
    expect(markdown).toContain('- **Good:** Fast Paced');
    expect(markdown).toContain('- **Ideal:** Fintech');
    expect(markdown).toContain('- **Open to:** Healthtech');
    expect(markdown).toContain('- **Exclusions (Hard stop):** Defense');
  });
});

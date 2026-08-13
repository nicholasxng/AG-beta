import { describe, it, expect } from 'vitest';
import { mergeSearchBrief, SearchBriefDelta } from './mergeSearchBrief';
import { SearchBrief } from '../types';

describe('mergeSearchBrief', () => {
  const getEmptyBrief = (): SearchBrief => ({
    location: { excellent: [], good: [], borderline: [], not_a_fit: [] },
    compensation: { excellent: [], good: [], borderline: [], not_a_fit: [] },
    culture: { excellent: [], good: [], borderline: [], not_a_fit: [] },
    role: { excellent: [], good: [], borderline: [], not_a_fit: [] },
  });

  it('adds a new signal', () => {
    const { newBrief, newTombstones, pendingOverrides } = mergeSearchBrief(
      getEmptyBrief(),
      [{ type: 'add', category: 'location', fitLevel: 'excellent', text: 'SF', provenance: 'ai' }],
      []
    );
    expect(newBrief.location.excellent).toHaveLength(1);
    expect(newBrief.location.excellent[0]).toEqual({ text: 'SF', provenance: 'ai', evidence: undefined });
    expect(newTombstones).toHaveLength(0);
    expect(pendingOverrides).toHaveLength(0);
  });

  it('deduplicates and user wins over ai', () => {
    let brief = getEmptyBrief();
    brief.location.excellent.push({ text: 'SF', provenance: 'ai' });
    const { newBrief } = mergeSearchBrief(
      brief,
      [{ type: 'add', category: 'location', fitLevel: 'excellent', text: 'sf', provenance: 'user' }],
      []
    );
    expect(newBrief.location.excellent).toHaveLength(1);
    expect(newBrief.location.excellent[0].provenance).toBe('user');
  });

  it('ai remove user requires pending override', () => {
    let brief = getEmptyBrief();
    brief.location.excellent.push({ text: 'SF', provenance: 'user' });
    const { newBrief, pendingOverrides } = mergeSearchBrief(
      brief,
      [{ type: 'remove', category: 'location', fitLevel: 'excellent', text: 'SF', provenance: 'ai', evidenceQuote: 'Hates SF' }],
      []
    );
    // Matrix unchanged
    expect(newBrief.location.excellent).toHaveLength(1);
    // Generates pending override
    expect(pendingOverrides).toHaveLength(1);
    expect(pendingOverrides[0].removal).toBe('SF');
  });

  it('tombstone blocks AI add', () => {
    const { newBrief } = mergeSearchBrief(
      getEmptyBrief(),
      [{ type: 'add', category: 'location', fitLevel: 'excellent', text: 'SF', provenance: 'ai' }],
      [{ category: 'location', text: 'SF' }]
    );
    expect(newBrief.location.excellent).toHaveLength(0);
  });

  it('user add clears tombstone', () => {
    const { newBrief, newTombstones } = mergeSearchBrief(
      getEmptyBrief(),
      [{ type: 'add', category: 'location', fitLevel: 'excellent', text: 'SF', provenance: 'user' }],
      [{ category: 'location', text: 'SF' }]
    );
    expect(newBrief.location.excellent).toHaveLength(1);
    expect(newTombstones).toHaveLength(0);
  });

  it('user remove adds tombstone', () => {
    let brief = getEmptyBrief();
    brief.location.excellent.push({ text: 'SF', provenance: 'user' });
    const { newBrief, newTombstones } = mergeSearchBrief(
      brief,
      [{ type: 'remove', category: 'location', fitLevel: 'excellent', text: 'SF', provenance: 'user' }],
      []
    );
    expect(newBrief.location.excellent).toHaveLength(0);
    expect(newTombstones).toHaveLength(1);
    expect(newTombstones[0].text).toBe('SF');
  });
});

import { describe, it, expect } from 'vitest';
import { mergeSearchBrief, createEmptySearchBrief, findSignal, findEmptySections } from './mergeSearchBrief';
describe('mergeSearchBrief (1:1 SearchBrief Schema)', () => {
  it('creates an empty SearchBrief with schemaVersion 2', () => {
    const brief = createEmptySearchBrief();
    expect(brief.schemaVersion).toBe(2);
    expect(brief.targetSectors.ideal).toEqual([]);
    expect(brief.compensation.minimum).toBeUndefined();
  });

  it('adds a new signal to array sub-field', () => {
    const { newBrief, newTombstones, pendingOverrides } = mergeSearchBrief(
      createEmptySearchBrief(),
      [{ type: 'add', category: 'location', subCategory: 'mustHave', text: 'San Francisco, CA', provenance: 'ai' }],
      []
    );
    expect(newBrief.location.mustHave).toHaveLength(1);
    expect(newBrief.location.mustHave[0]).toEqual({
      text: 'San Francisco, CA',
      provenance: 'ai',
      evidence: undefined,
    });
    expect(newTombstones).toHaveLength(0);
    expect(pendingOverrides).toHaveLength(0);
  });

  it('B1 Regression: set on array field is safely handled as add without corrupting array', () => {
    const initial = createEmptySearchBrief();
    const { newBrief } = mergeSearchBrief(
      initial,
      [{ type: 'set', category: 'location', subCategory: 'mustHave', text: 'Seattle, WA', provenance: 'ai' }],
      []
    );
    expect(Array.isArray(newBrief.location.mustHave)).toBe(true);
    expect(newBrief.location.mustHave).toHaveLength(1);
    expect(newBrief.location.mustHave[0].text).toBe('Seattle, WA');
  });

  it('sets a scalar field with provenance', () => {
    const { newBrief } = mergeSearchBrief(
      createEmptySearchBrief(),
      [{ type: 'set', category: 'compensation', subCategory: 'minimum', text: '$180,000', provenance: 'ai' }],
      []
    );
    expect(newBrief.compensation.minimum?.value).toBe('$180,000');
    expect(newBrief.compensation.minimum?.provenance).toBe('ai');
  });

  it('scalar field user provenance overrides AI provenance', () => {
    let brief = createEmptySearchBrief();
    brief.compensation.minimum = { value: '$150,000', provenance: 'ai', updatedAt: '2026-08-14' };

    const { newBrief } = mergeSearchBrief(
      brief,
      [{ type: 'set', category: 'compensation', subCategory: 'minimum', text: '$180,000', provenance: 'user' }],
      []
    );
    expect(newBrief.compensation.minimum?.value).toBe('$180,000');
    expect(newBrief.compensation.minimum?.provenance).toBe('user');
  });

  it('scalar field AI cannot overwrite user provenance without pending override', () => {
    let brief = createEmptySearchBrief();
    brief.compensation.minimum = { value: '$180,000', provenance: 'user', updatedAt: '2026-08-14' };

    const { newBrief, pendingOverrides } = mergeSearchBrief(
      brief,
      [{ type: 'set', category: 'compensation', subCategory: 'minimum', text: '$150,000', provenance: 'ai', evidenceQuote: 'Maybe 150k' }],
      []
    );
    expect(newBrief.compensation.minimum?.value).toBe('$180,000');
    expect(pendingOverrides).toHaveLength(1);
    expect(pendingOverrides[0].removal).toBe('$180,000');
    expect(pendingOverrides[0].replacement).toBe('$150,000');
  });

  it('N2 Regression: AI scalar removal emits pending override when user scalar exists', () => {
    let brief = createEmptySearchBrief();
    brief.compensation.minimum = { value: '$200,000', provenance: 'user', updatedAt: '2026-08-14' };

    const { newBrief, pendingOverrides } = mergeSearchBrief(
      brief,
      [{ type: 'remove', category: 'compensation', subCategory: 'minimum', text: '$200,000', provenance: 'ai' }],
      []
    );
    expect(newBrief.compensation.minimum?.value).toBe('$200,000');
    expect(pendingOverrides).toHaveLength(1);
    expect(pendingOverrides[0].removal).toBe('$200,000');
  });

  it('deduplicates and user wins over ai in array signals', () => {
    let brief = createEmptySearchBrief();
    brief.location.mustHave.push({ text: 'SF', provenance: 'ai' });
    const { newBrief } = mergeSearchBrief(
      brief,
      [{ type: 'add', category: 'location', subCategory: 'mustHave', text: 'sf', provenance: 'user' }],
      []
    );
    expect(newBrief.location.mustHave).toHaveLength(1);
    expect(newBrief.location.mustHave[0].provenance).toBe('user');
  });

  it('ai remove user requires pending override', () => {
    let brief = createEmptySearchBrief();
    brief.location.mustHave.push({ text: 'SF', provenance: 'user' });
    const { newBrief, pendingOverrides } = mergeSearchBrief(
      brief,
      [{ type: 'remove', category: 'location', subCategory: 'mustHave', text: 'SF', provenance: 'ai', evidenceQuote: 'Hates SF' }],
      []
    );
    // Brief unchanged
    expect(newBrief.location.mustHave).toHaveLength(1);
    // Generates pending override
    expect(pendingOverrides).toHaveLength(1);
    expect(pendingOverrides[0].removal).toBe('SF');
  });

  it('tombstone blocks AI add in same subCategory', () => {
    const { newBrief } = mergeSearchBrief(
      createEmptySearchBrief(),
      [{ type: 'add', category: 'location', subCategory: 'mustHave', text: 'SF', provenance: 'ai' }],
      [{ category: 'location', subCategory: 'mustHave', text: 'SF' }]
    );
    expect(newBrief.location.mustHave).toHaveLength(0);
  });

  it('B2 Regression: tombstone on (targetCompanies, wouldLike) does NOT block add to (targetCompanies, exclusions)', () => {
    const { newBrief } = mergeSearchBrief(
      createEmptySearchBrief(),
      [{ type: 'add', category: 'targetCompanies', subCategory: 'exclusions', text: 'Consultancies', provenance: 'ai' }],
      [{ category: 'targetCompanies', subCategory: 'wouldLike', text: 'Consultancies' }]
    );
    expect(newBrief.targetCompanies.exclusions).toHaveLength(1);
    expect(newBrief.targetCompanies.exclusions[0].text).toBe('Consultancies');
  });

  it('user add clears tombstone', () => {
    const { newBrief, newTombstones } = mergeSearchBrief(
      createEmptySearchBrief(),
      [{ type: 'add', category: 'location', subCategory: 'mustHave', text: 'SF', provenance: 'user' }],
      [{ category: 'location', subCategory: 'mustHave', text: 'SF' }]
    );
    expect(newBrief.location.mustHave).toHaveLength(1);
    expect(newTombstones).toHaveLength(0);
  });

  it('user remove adds tombstone', () => {
    let brief = createEmptySearchBrief();
    brief.location.mustHave.push({ text: 'SF', provenance: 'user' });
    const { newBrief, newTombstones } = mergeSearchBrief(
      brief,
      [{ type: 'remove', category: 'location', subCategory: 'mustHave', text: 'SF', provenance: 'user' }],
      []
    );
    expect(newBrief.location.mustHave).toHaveLength(0);
    expect(newTombstones).toHaveLength(1);
    expect(newTombstones[0].text).toBe('SF');
    expect(newTombstones[0].category).toBe('location');
    expect(newTombstones[0].subCategory).toBe('mustHave');
  });

  it('findSignal searches across all subcategories', () => {
    let brief = createEmptySearchBrief();
    brief.targetSectors.exclusions.push({ text: 'Defense / Weapons', provenance: 'user' });
    const found = findSignal(brief, 'targetSectors', 'defense / weapons');
    expect(found).not.toBeNull();
    expect(found?.subCategory).toBe('exclusions');
    expect(found?.signal.provenance).toBe('user');
  });

  it('findEmptySections detects empty blocks', () => {
    let brief = createEmptySearchBrief();
    const empty = findEmptySections(brief);
    expect(empty).toContain('targetSectors');
    expect(empty).toContain('compensation');

    brief.compensation.minimum = { value: '$180k', provenance: 'user', updatedAt: '2026-08-14' };
    const updatedEmpty = findEmptySections(brief);
    expect(updatedEmpty).not.toContain('compensation');
  });

  // Tests: Dynamic Search Brief subCategory migration and provenance updates
  it('moves existing signal across subcategories when user re-assigns it', () => {
    let brief = createEmptySearchBrief();
    brief.location.wouldLike.push({ text: 'Seattle, WA', provenance: 'ai' });
    const { newBrief } = mergeSearchBrief(
      brief,
      [{ type: 'add', category: 'location', subCategory: 'mustHave', text: 'Seattle, WA', provenance: 'user', evidenceQuote: 'Relocating soon' }],
      []
    );
    expect(newBrief.location.wouldLike).toHaveLength(0);
    expect(newBrief.location.mustHave).toHaveLength(1);
    expect(newBrief.location.mustHave[0]).toEqual({
      text: 'Seattle, WA',
      provenance: 'user',
      evidence: 'Relocating soon',
    });
  });

  // Tests: Dynamic Search Brief overview updates and user override immunity
  it('updates top-level overview and prevents AI from overwriting user overview', () => {
    const { newBrief: userBrief } = mergeSearchBrief(
      createEmptySearchBrief(),
      [{ type: 'set', category: 'overview', subCategory: '', text: 'Senior Distributed Systems Architect', provenance: 'user' }],
      []
    );
    expect(userBrief.overview?.text).toBe('Senior Distributed Systems Architect');
    expect(userBrief.overview?.provenance).toBe('user');

    const { newBrief: unoverwritten } = mergeSearchBrief(
      userBrief,
      [{ type: 'set', category: 'overview', subCategory: '', text: 'Junior Developer', provenance: 'ai' }],
      []
    );
    expect(unoverwritten.overview?.text).toBe('Senior Distributed Systems Architect');
    expect(unoverwritten.overview?.provenance).toBe('user');
  });

  // Tests: Fallback handling when invalid or missing subcategory is supplied
  it('falls back to default array subcategory when invalid subcategory is provided', () => {
    const { newBrief } = mergeSearchBrief(
      createEmptySearchBrief(),
      [{ type: 'add', category: 'location', subCategory: 'nonExistentSubCategory', text: 'Austin, TX', provenance: 'user' }],
      []
    );
    expect(newBrief.location.mustHave).toHaveLength(1);
    expect(newBrief.location.mustHave[0].text).toBe('Austin, TX');
    expect((newBrief.location as any).nonExistentSubCategory).toBeUndefined();
  });

  // Tests: AI removal of AI-generated array signals removes cleanly without pending override
  it('removes AI array signal when requested by AI without creating tombstone or pending override', () => {
    let brief = createEmptySearchBrief();
    brief.location.mustHave.push({ text: 'Boston, MA', provenance: 'ai' });
    const { newBrief, newTombstones, pendingOverrides } = mergeSearchBrief(
      brief,
      [{ type: 'remove', category: 'location', subCategory: 'mustHave', text: 'Boston, MA', provenance: 'ai' }],
      []
    );
    expect(newBrief.location.mustHave).toHaveLength(0);
    expect(newTombstones).toHaveLength(0);
    expect(pendingOverrides).toHaveLength(0);
  });

  // Tests: User removal of scalar fields clears value to undefined
  it('removes scalar field value when user requests removal', () => {
    let brief = createEmptySearchBrief();
    brief.compensation.minimum = { value: '$220,000', provenance: 'user', updatedAt: '2026-08-14' };
    const { newBrief } = mergeSearchBrief(
      brief,
      [{ type: 'remove', category: 'compensation', subCategory: 'minimum', text: '$220,000', provenance: 'user' }],
      []
    );
    expect(newBrief.compensation.minimum).toBeUndefined();
  });

  // Tests: findSignal returns null for invalid category or missing section object
  it('findSignal returns null for invalid category or missing section object', () => {
    const brief = createEmptySearchBrief();
    expect(findSignal(brief, 'nonExistentCategory', 'anything')).toBeNull();

    const corruptedBrief = { ...brief, location: undefined } as unknown as typeof brief;
    expect(findSignal(corruptedBrief, 'location', 'San Francisco')).toBeNull();
  });

  // Tests: findEmptySections handles undefined brief, missing section objects, and blank scalar values
  it('findEmptySections handles undefined brief, missing section objects, and blank scalar values', () => {
    const allSections = findEmptySections(undefined);
    expect(allSections).toContain('targetSectors');
    expect(allSections).toContain('location');
    expect(allSections).toHaveLength(7);

    let brief = createEmptySearchBrief();
    delete (brief as any).location;
    const missingSectionEmpty = findEmptySections(brief);
    expect(missingSectionEmpty).toContain('location');

    // Scalar with empty string or whitespace does not count as content
    brief = createEmptySearchBrief();
    brief.compensation.minimum = { value: '   ', provenance: 'user' };
    const whitespaceScalarEmpty = findEmptySections(brief);
    expect(whitespaceScalarEmpty).toContain('compensation');
  });

  // Tests: AI overview delta sets overview when existing text is empty or AI-originated
  it('allows AI to populate empty overview and update AI-originated overview', () => {
    const emptyBrief = createEmptySearchBrief();
    const { newBrief: populatedBrief } = mergeSearchBrief(
      emptyBrief,
      [{ type: 'add', category: 'overview', subCategory: '', text: 'Foundational AI Architect', provenance: 'ai' }],
      []
    );
    expect(populatedBrief.overview?.text).toBe('Foundational AI Architect');
    expect(populatedBrief.overview?.provenance).toBe('ai');

    const { newBrief: updatedBrief } = mergeSearchBrief(
      populatedBrief,
      [{ type: 'set', category: 'overview', subCategory: '', text: 'Senior AI Engineer', provenance: 'ai' }],
      []
    );
    expect(updatedBrief.overview?.text).toBe('Senior AI Engineer');
    expect(updatedBrief.overview?.provenance).toBe('ai');
  });
});

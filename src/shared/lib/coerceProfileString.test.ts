import { describe, it, expect } from 'vitest';
import { coerceProfileString } from './coerceProfileString';

describe('coerceProfileString', () => {
  it('returns a plain string unchanged', () => {
    expect(coerceProfileString('Technical Program Manager')).toBe('Technical Program Manager');
  });

  it('unwraps a stringified role object', () => {
    // The shape a legacy onboarding write left in user_profiles.nextRole.
    const value = JSON.stringify({
      floor_title: 'Technical Program Manager',
      target_title_two_years: 'Lead/Group Program Manager',
      scope: 'One program owned deeply across several teams.',
    });

    expect(coerceProfileString(value)).toBe('Technical Program Manager');
  });

  it('unwraps an object role value', () => {
    expect(coerceProfileString({ floor_title: 'Staff Engineer', scope: '…' })).toBe('Staff Engineer');
  });

  it('joins array values', () => {
    expect(coerceProfileString(['Staff Engineer', 'Engineering Manager'])).toBe(
      'Staff Engineer, Engineering Manager',
    );
  });

  it('reads nested title lists', () => {
    expect(coerceProfileString({ exampleRoleTitles: [{ text: 'Principal Engineer' }] })).toBe(
      'Principal Engineer',
    );
  });

  it('returns undefined for empty values', () => {
    expect(coerceProfileString(undefined)).toBeUndefined();
    expect(coerceProfileString('')).toBeUndefined();
    expect(coerceProfileString('   ')).toBeUndefined();
    expect(coerceProfileString({})).toBeUndefined();
  });

  it('treats malformed JSON-looking text as plain text', () => {
    expect(coerceProfileString('{not valid json')).toBe('{not valid json');
  });

  // Tests: recursion guard terminates when nesting depth exceeds 3
  it('returns undefined when recursion depth exceeds 3', () => {
    // 4 levels of wrapping: level 0 -> level 1 -> level 2 -> level 3 -> level 4 (exceeds 3)
    const deeplyNested = {
      value: {
        value: {
          value: {
            value: 'Staff Engineer',
          },
        },
      },
    };
    expect(coerceProfileString(deeplyNested)).toBeUndefined();
  });

  // Tests: array filtering yields undefined when all elements evaluate to empty/undefined
  it('returns undefined for an array containing only empty or whitespace items', () => {
    expect(coerceProfileString(['', '   ', undefined])).toBeUndefined();
    expect(coerceProfileString([])).toBeUndefined();
  });
});

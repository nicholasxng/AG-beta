import { describe, it, expect } from 'vitest';
import { resolveAtsBoardToken, ATS_COMPANY_ALIASES } from './atsTokenResolver.js';

describe('ATS Board Token Resolver', () => {
  it('resolves known company aliases cleanly', () => {
    expect(resolveAtsBoardToken('Scale AI')).toBe('scaleai');
    expect(resolveAtsBoardToken('OpenAI')).toBe('openai');
    expect(resolveAtsBoardToken('Stripe, Inc.')).toBe('stripe');
    expect(resolveAtsBoardToken('Perplexity AI')).toBe('perplexity');
    expect(resolveAtsBoardToken('DataDog Inc.')).toBe('datadog');
    expect(resolveAtsBoardToken('Netflix')).toBe('netflix');
    expect(resolveAtsBoardToken('Disney')).toBe('disney');
    expect(resolveAtsBoardToken('Google')).toBe('google');
    expect(resolveAtsBoardToken('JP Morgan')).toBe('jpmorgan');
    expect(resolveAtsBoardToken('United Healthcare')).toBe('unitedhealth');
  });

  it('normalizes arbitrary company names with punctuation and suffixes', () => {
    expect(resolveAtsBoardToken('Acme Corp.')).toBe('acme');
    expect(resolveAtsBoardToken('Linear Technologies')).toBe('linear');
    expect(resolveAtsBoardToken('Foo-Bar Labs LLC')).toBe('foobarlabs');
    expect(resolveAtsBoardToken('Retool')).toBe('retool');
  });

  it('handles empty or invalid inputs gracefully', () => {
    expect(resolveAtsBoardToken('')).toBe('');
    expect(resolveAtsBoardToken(null as any)).toBe('');
  });
});

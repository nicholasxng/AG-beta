import { describe, it, expect } from 'vitest';
import { extractCompanyFromUrl, capitalizeSlug } from './urlUtils';

describe('urlUtils', () => {
  describe('capitalizeSlug', () => {
    it('capitalizes simple slugs', () => {
      expect(capitalizeSlug('stripe')).toBe('Stripe');
    });

    it('capitalizes hyphenated slugs', () => {
      expect(capitalizeSlug('scale-ai')).toBe('Scale Ai');
    });

    it('capitalizes underscored slugs', () => {
      expect(capitalizeSlug('hugging_face')).toBe('Hugging Face');
    });

    it('handles mixed casing and multi-word slugs', () => {
      expect(capitalizeSlug('open-AI-research')).toBe('Open AI Research');
    });
  });

  describe('extractCompanyFromUrl', () => {
    it('extracts company from Greenhouse URLs', () => {
      expect(extractCompanyFromUrl('https://boards.greenhouse.io/stripe/jobs/12345')).toBe('Stripe');
      expect(extractCompanyFromUrl('https://boards.greenhouse.io/v1/boards/stripe/jobs/12345')).toBe('Stripe');
      expect(extractCompanyFromUrl('https://boards.greenhouse.io/scale-ai/jobs/67890')).toBe('Scale Ai');
    });

    it('extracts company from Lever URLs', () => {
      expect(extractCompanyFromUrl('https://jobs.lever.co/figma/abc-123')).toBe('Figma');
      expect(extractCompanyFromUrl('https://jobs.lever.co/datadog-inc/xyz-789')).toBe('Datadog Inc');
    });

    it('extracts company from Ashby URLs', () => {
      expect(extractCompanyFromUrl('https://jobs.ashbyhq.com/linear/456')).toBe('Linear');
      expect(extractCompanyFromUrl('https://jobs.ashbyhq.com/openai/789')).toBe('Openai');
    });

    it('extracts company from Gem URLs (superset ATS)', () => {
      expect(extractCompanyFromUrl('https://jobs.gem.com/anthropic/pos-1')).toBe('Anthropic');
      expect(extractCompanyFromUrl('https://jobs.gem.com/perplexity-ai/pos-2')).toBe('Perplexity Ai');
    });

    it('extracts company from Workable URLs (superset ATS)', () => {
      expect(extractCompanyFromUrl('https://careers.workable.com/scale-ai/111')).toBe('Scale Ai');
      expect(extractCompanyFromUrl('https://apply.workable.com/mistral/222')).toBe('Mistral');
    });

    it('extracts company from career subdomains', () => {
      expect(extractCompanyFromUrl('https://careers.netflix.com/jobs/123')).toBe('Netflix');
      expect(extractCompanyFromUrl('https://jobs.apple.com/en-us/details/456')).toBe('Apple');
    });

    it('extracts company from direct employer domains', () => {
      expect(extractCompanyFromUrl('https://stripe.com/careers')).toBe('Stripe');
    });

    it('returns "Direct Employer" for invalid or unparseable URLs', () => {
      expect(extractCompanyFromUrl('not-a-url')).toBe('Direct Employer');
      expect(extractCompanyFromUrl('')).toBe('Direct Employer');
    });

    it('returns fallback parsed value when slug capture is empty or missing', () => {
      // Testing missing match[1] logic branches in urlUtils
      expect(extractCompanyFromUrl('https://boards.greenhouse.io/')).toBe('Greenhouse');
      expect(extractCompanyFromUrl('https://jobs.lever.co/')).toBe('Lever');
      expect(extractCompanyFromUrl('https://jobs.ashbyhq.com/')).toBe('Ashbyhq');
      expect(extractCompanyFromUrl('https://jobs.gem.com/')).toBe('Gem');
      expect(extractCompanyFromUrl('https://careers.workable.com/')).toBe('Workable');
    });

    it('returns Direct Employer when domain parts filter to empty', () => {
      expect(extractCompanyFromUrl('https://jobs.careers.com/')).toBe('Direct Employer');
    });
    it('returns Direct Employer when hostname has only one part', () => {
      expect(extractCompanyFromUrl('https://localhost/jobs')).toBe('Direct Employer');
      expect(extractCompanyFromUrl('https://intranet/careers')).toBe('Direct Employer');
    });

  });
});

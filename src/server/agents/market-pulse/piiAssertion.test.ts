import { describe, it, expect } from 'vitest';
import { assertPhemeQueryNoPII, assertPhemeQueryNoPIIOrThrow, PhemePiiAssertionError } from './piiAssertion';
import { IntelligenceDossierSchema } from './types';

describe('Pheme Schema Validation', () => {
  it('validates a 4-section IntelligenceDossier', () => {
    const validDossier = {
      id: 'dos-1',
      missionId: 'msn-1',
      candidateId: 'cand-1',
      topicOrEntity: 'FinOps Kubernetes',
      generatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
      isStale: false,
      executiveSummary: 'FinOps has matured toward automated Kubernetes pod cost attribution.',
      sections: {
        standard: {
          heading: 'Industry Standard',
          summary: 'Kubecost and CloudZero are industry standards.',
          bulletPoints: ['Standardized metrics', 'Daily tracking'],
        },
        modernEdge: {
          heading: 'Modern Differentiators',
          summary: 'Automated spot fleet autoscaling with Karpenter.',
          bulletPoints: ['Karpenter dynamic allocation'],
        },
        traps: {
          heading: 'Dated Habits',
          summary: 'Quarterly manual spreadsheets.',
          bulletPoints: ['Do not cite manual spreadsheets'],
        },
        positioningPlaybook: {
          heading: 'Positioning Playbook',
          summary: 'Pitch unit economics.',
          bulletPoints: ['Frame cost as throughput metric'],
        },
      },
      citations: [
        {
          title: 'FinOps Foundation',
          url: 'https://finops.org/report',
          tier: 'primary',
        },
      ],
      overallConfidence: 'high',
    };

    const parsed = IntelligenceDossierSchema.safeParse(validDossier);
    expect(parsed.success).toBe(true);
  });

});

describe('Pheme Outbound PII Assertion Guard', () => {
  const mockCandidateContext = {
    candidateId: 'user-123',
    candidateName: 'Jane Doe',
    currentEmployer: 'Stripe',
    targetCompanies: ['Netflix', 'Apple'],
    curatedTopics: ['FinOps'],
    primaryRole: 'Staff TPM',
    seniorityLevel: 'Staff',
    isSparse: false,
    sparseReason: null,
  };

  it('passes clean technical queries targeting target companies or topics', () => {
    const result = assertPhemeQueryNoPII('Netflix distributed playback architecture 2026', mockCandidateContext);
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it('detects and flags candidate email addresses', () => {
    const result = assertPhemeQueryNoPII('Search for jane.doe@example.com engineering updates', mockCandidateContext);
    expect(result.passed).toBe(false);
    expect(result.violations).toContain('Query contains an email address pattern.');
  });

  it('detects and flags phone numbers', () => {
    const result = assertPhemeQueryNoPII('Call (555) 234-5678 for Netflix engineering director', mockCandidateContext);
    expect(result.passed).toBe(false);
    expect(result.violations).toContain('Query contains a telephone number pattern.');
  });

  it('detects and flags candidate current employer to prevent competitive surveillance leaks', () => {
    const result = assertPhemeQueryNoPII('Compare Stripe infrastructure team with Netflix', mockCandidateContext);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes('Stripe'))).toBe(true);
  });

  it('detects and flags candidate name parts', () => {
    const result = assertPhemeQueryNoPII('Jane engineering lead FinOps', mockCandidateContext);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes('Jane'))).toBe(true);
  });

  it('assertPhemeQueryNoPIIOrThrow throws PhemePiiAssertionError on violation', () => {
    expect(() => {
      assertPhemeQueryNoPIIOrThrow('Stripe platform team updates', mockCandidateContext);
    }).toThrow(PhemePiiAssertionError);
  });
});

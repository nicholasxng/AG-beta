import { describe, it, expect } from 'vitest';
import {
  assertPhemeQueryNoPII,
  assertPhemeQueryNoPIIOrThrow,
  PhemePiiAssertionError,
} from './piiAssertion';
import {
  MarketSignalSchema,
  ResearchMissionSchema,
  IntelligenceDossierSchema,
  CustomArticleInsightSchema,
  CurationTelemetrySchema,
  DossierFeedbackTelemetrySchema,
} from './types';

describe('Pheme Schema Validation', () => {
  it('validates a correct MarketSignal', () => {
    const validSignal = {
      id: 'sig-1',
      candidateId: 'cand-1',
      statement: 'Stripe expanding platform team',
      strategicImplication: 'Highlight distributed systems skills',
      targetEntity: 'Stripe',
      entityType: 'company',
      sourceUrl: 'https://stripe.com/blog/scaling',
      sourceTitle: 'Scaling at Stripe',
      sourceTier: 'primary',
      confidence: 'high',
      retrievedAt: new Date().toISOString(),
      provenance: {
        evaluatedCount: 5,
        passedGateCount: 1,
      },
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const parsed = MarketSignalSchema.safeParse(validSignal);
    expect(parsed.success).toBe(true);
  });

  it('rejects MarketSignal with invalid source tier or negative provenance count', () => {
    const invalidSignal = {
      id: 'sig-1',
      candidateId: 'cand-1',
      statement: 'Stripe expanding',
      strategicImplication: 'So what',
      targetEntity: 'Stripe',
      entityType: 'company',
      sourceUrl: 'https://stripe.com',
      sourceTitle: 'Title',
      sourceTier: 'invalid_tier',
      confidence: 'high',
      retrievedAt: new Date().toISOString(),
      provenance: {
        evaluatedCount: -1,
        passedGateCount: 0,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const parsed = MarketSignalSchema.safeParse(invalidSignal);
    expect(parsed.success).toBe(false);
  });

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

  it('validates CustomArticleInsight enforcing strictly 2 to 5 takeaways', () => {
    const validInsight = {
      id: 'ins-1',
      candidateId: 'cand-1',
      sourceReference: 'https://example.com/article',
      sourceUrl: 'https://example.com/article',
      extractedTitle: 'Title',
      takeaways: [
        {
          insight: 'Insight 1',
          tacticalApplication: 'Action 1',
          appliesToCompanies: ['Google'],
          appliesToRoles: ['TPM'],
        },
        {
          insight: 'Insight 2',
          tacticalApplication: 'Action 2',
          appliesToCompanies: [],
          appliesToRoles: [],
        },
      ],
      confidence: 'medium',
      ingestedAt: new Date().toISOString(),
    };

    expect(CustomArticleInsightSchema.safeParse(validInsight).success).toBe(true);

    // Rejects with only 1 takeaway (< 2)
    const tooFewTakeaways = {
      ...validInsight,
      takeaways: [validInsight.takeaways[0]],
    };
    expect(CustomArticleInsightSchema.safeParse(tooFewTakeaways).success).toBe(false);

    // Rejects with 6 takeaways (> 5)
    const tooManyTakeaways = {
      ...validInsight,
      takeaways: Array(6).fill(validInsight.takeaways[0]),
    };
    expect(CustomArticleInsightSchema.safeParse(tooManyTakeaways).success).toBe(false);
  });

  it('validates CurationTelemetry and DossierFeedbackTelemetry', () => {
    const validCuration = {
      candidateId: 'cand-1',
      rollingWindowStartDate: new Date().toISOString(),
      totalSurfaced: 10,
      totalRetained: 7,
      totalSavedToPrep: 2,
      totalDismissed: 1,
      dismissalReasons: { irrelevant: 1 },
      precisionRatio: 0.9,
      updatedAt: new Date().toISOString(),
    };
    expect(CurationTelemetrySchema.safeParse(validCuration).success).toBe(true);

    const validFeedback = {
      dossierId: 'dos-1',
      candidateId: 'cand-1',
      usefulnessRating: 5,
      feedbackNotes: 'Very helpful',
      traceableActions: [
        {
          actionType: 'resume_edit',
          description: 'Added FinOps bullets to resume',
          recordedAt: new Date().toISOString(),
        },
      ],
      recordedAt: new Date().toISOString(),
    };
    expect(DossierFeedbackTelemetrySchema.safeParse(validFeedback).success).toBe(true);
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
    const result = assertPhemeQueryNoPII(
      'Netflix distributed playback architecture 2026',
      mockCandidateContext
    );
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it('detects and flags candidate email addresses', () => {
    const result = assertPhemeQueryNoPII(
      'Search for jane.doe@example.com engineering updates',
      mockCandidateContext
    );
    expect(result.passed).toBe(false);
    expect(result.violations).toContain('Query contains an email address pattern.');
  });

  it('detects and flags phone numbers', () => {
    const result = assertPhemeQueryNoPII(
      'Call (555) 234-5678 for Netflix engineering director',
      mockCandidateContext
    );
    expect(result.passed).toBe(false);
    expect(result.violations).toContain('Query contains a telephone number pattern.');
  });

  it('detects and flags candidate current employer to prevent competitive surveillance leaks', () => {
    const result = assertPhemeQueryNoPII(
      'Compare Stripe infrastructure team with Netflix',
      mockCandidateContext
    );
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes('Stripe'))).toBe(true);
  });

  it('detects and flags candidate name parts', () => {
    const result = assertPhemeQueryNoPII(
      'Jane engineering lead FinOps',
      mockCandidateContext
    );
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes('Jane'))).toBe(true);
  });

  it('assertPhemeQueryNoPIIOrThrow throws PhemePiiAssertionError on violation', () => {
    expect(() => {
      assertPhemeQueryNoPIIOrThrow(
        'Stripe platform team updates',
        mockCandidateContext
      );
    }).toThrow(PhemePiiAssertionError);
  });
});

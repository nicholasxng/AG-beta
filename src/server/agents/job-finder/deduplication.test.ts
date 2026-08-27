import { describe, it, expect, beforeEach } from 'vitest';
import { adminDb } from '../../api/lib/firestore-admin.js';
import { filterUnreturnedCandidates } from './deduplication.js';
import { computeCanonicalIdentityHash, parseLocationString } from './canonicalIdentity.js';
import { ListingCandidate } from './types.js';

describe('Firestore Cross-Lifecycle Deduplication Integration Suite (T023 / US2 / AGY-147)', () => {
  const candidateId = 'test-dedup-candidate-123';

  beforeEach(async () => {
    // Clear out any test fixtures for this candidate
    const existingListings = await adminDb
      .collection(`user_profiles/${candidateId}/job_listings`)
      .get();
    const batch = adminDb.batch();
    existingListings.docs.forEach((doc: any) => batch.delete(doc.ref));
    await batch.commit();
  });

  it('filters out candidates that already exist across any lifecycle state (PENDING_PRESENTATION, PRESENTED, DISMISSED, APPLIED)', async () => {
    const historicalJobs = [
      {
        company: 'Stripe',
        title: 'Senior Software Engineer',
        location: { isRemote: true, city: 'San Francisco', state: 'CA' },
        url: 'https://jobs.stripe.com/101',
        presentationStatus: 'PENDING_PRESENTATION',
      },
      {
        company: 'Linear',
        title: 'Product Engineer',
        location: { isRemote: true },
        url: 'https://jobs.linear.app/202',
        presentationStatus: 'PRESENTED',
      },
      {
        company: 'Figma',
        title: 'Staff Infrastructure Engineer',
        location: { isRemote: false, city: 'San Francisco', state: 'CA' },
        url: 'https://jobs.figma.com/303',
        presentationStatus: 'DISMISSED',
      },
      {
        company: 'Vercel',
        title: 'Frontend Engineer',
        location: { isRemote: true },
        url: 'https://vercel.com/careers/404',
        presentationStatus: 'APPLIED',
      },
    ];

    // Seed historical documents in Firestore
    const batch = adminDb.batch();
    for (const job of historicalJobs) {
      const hash = computeCanonicalIdentityHash({
        company: job.company,
        title: job.title,
        location: job.location.isRemote ? 'remote' : `${job.location.city} ${job.location.state}`,
        url: job.url,
      });
      const ref = adminDb.doc(`user_profiles/${candidateId}/job_listings/${hash}`);
      batch.set(ref, {
        identityHash: hash,
        candidateId,
        company: job.company,
        title: job.title,
        presentationStatus: job.presentationStatus,
        createdAt: new Date().toISOString(),
      });
    }
    await batch.commit();

    // Now supply incoming candidate batch with 4 duplicates (with slightly varied titles/urls) + 1 brand new job
    const incomingCandidates: ListingCandidate[] = [
      {
        company: 'Stripe, Inc.',
        title: 'Sr. SWE',
        url: 'https://jobs.stripe.com/101?utm_campaign=hiring',
        location: { isRemote: true },
        publishedAt: '2026-08-20',
        retrievedAt: new Date().toISOString(),
        descriptionText: 'Stripe senior engineer role',
        source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
      },
      {
        company: 'Linear',
        title: 'Product Engineer',
        url: 'https://jobs.linear.app/202/',
        location: { isRemote: true },
        publishedAt: '2026-08-21',
        retrievedAt: new Date().toISOString(),
        descriptionText: 'Linear product engineer role',
        source: { type: 'DIRECT_ATS', atsProvider: 'ashby', sourcePlatform: 'ashby' },
      },
      {
        company: 'Figma Inc',
        title: 'Staff Infrastructure Engineer',
        url: 'https://jobs.figma.com/303',
        location: { isRemote: false, city: 'San Francisco', state: 'CA' },
        publishedAt: '2026-08-19',
        retrievedAt: new Date().toISOString(),
        descriptionText: 'Figma staff infra role',
        source: { type: 'DIRECT_ATS', atsProvider: 'lever', sourcePlatform: 'lever' },
      },
      {
        company: 'Vercel, Inc.',
        title: 'FE Eng',
        url: 'https://vercel.com/careers/404',
        location: { isRemote: true },
        publishedAt: '2026-08-18',
        retrievedAt: new Date().toISOString(),
        descriptionText: 'Vercel frontend role',
        source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
      },
      {
        company: 'Retool',
        title: 'Senior Backend Engineer',
        url: 'https://jobs.retool.com/505',
        location: { isRemote: true },
        publishedAt: '2026-08-22',
        retrievedAt: new Date().toISOString(),
        descriptionText: 'Retool backend engineer role (Brand New)',
        source: { type: 'DIRECT_ATS', atsProvider: 'ashby', sourcePlatform: 'ashby' },
      },
    ];

    const unreturned = await filterUnreturnedCandidates(candidateId, incomingCandidates);

    expect(unreturned).toHaveLength(1);
    expect(unreturned[0].candidate.company).toBe('Retool');
    expect(unreturned[0].candidate.title).toBe('Senior Backend Engineer');
    expect(unreturned[0].identityHash).toHaveLength(64);
    expect(unreturned[0].candidate.identityHash).toBe(unreturned[0].identityHash);
  });

  it('deduplicates intra-batch candidate collisions', async () => {
    const candidateA: ListingCandidate = {
      company: 'Datadog',
      title: 'Sr. Software Engineer',
      url: 'https://careers.datadoghq.com/123?utm_source=google',
      location: { isRemote: true },
      publishedAt: '2026-08-20',
      retrievedAt: new Date().toISOString(),
      descriptionText: 'Datadog Senior SWE',
      source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
    };

    const candidateB: ListingCandidate = {
      company: 'Datadog, Inc.',
      title: 'Senior Software Engineer',
      url: 'https://careers.datadoghq.com/123/',
      location: { isRemote: true },
      publishedAt: '2026-08-20',
      retrievedAt: new Date().toISOString(),
      descriptionText: 'Datadog Senior Software Engineer duplicate',
      source: { type: 'DIRECT_ATS', atsProvider: 'greenhouse', sourcePlatform: 'greenhouse' },
    };

    const unreturned = await filterUnreturnedCandidates(candidateId, [candidateA, candidateB]);
    expect(unreturned).toHaveLength(1);
    expect(unreturned[0].candidate.company).toBe('Datadog');
    expect(unreturned[0].identityHash).toHaveLength(64);
  });

  it('deduplicates cross-channel listings with matching URLs and location format drift (SC-003 / FR-014)', async () => {
    const candidateGrounding: ListingCandidate = {
      company: 'OpenAI',
      title: 'Senior Technical Program Manager - Security',
      url: 'https://openai.com/careers/senior-technical-program-manager-security',
      location: parseLocationString('US, San Francisco', 'remote'),
      publishedAt: null,
      retrievedAt: new Date().toISOString(),
      descriptionText: 'OpenAI Security TPM via Search Grounding',
      source: { type: 'SEARCH_GROUNDED', sourcePlatform: 'google_search_grounding' },
    };

    const candidateATS: ListingCandidate = {
      company: 'OpenAI Corporation',
      title: 'Senior Technical Program Manager - Security',
      url: 'https://openai.com/careers/senior-technical-program-manager-security/',
      location: parseLocationString('San Francisco, CA (Remote)', 'remote'),
      publishedAt: '2026-08-20',
      retrievedAt: new Date().toISOString(),
      descriptionText: 'OpenAI Security TPM via Direct ATS',
      source: { type: 'DIRECT_ATS', atsProvider: 'ashby', sourcePlatform: 'ashby' },
    };

    const unreturned = await filterUnreturnedCandidates(candidateId, [candidateGrounding, candidateATS]);
    expect(unreturned).toHaveLength(1);
    expect(unreturned[0].candidate.company).toBe('OpenAI');
    expect(unreturned[0].candidate.title).toBe('Senior Technical Program Manager - Security');
  });
});

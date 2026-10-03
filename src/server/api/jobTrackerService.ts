import { adminDb } from './lib/firestore-admin';
import { FieldValue } from 'firebase-admin/firestore';
import {
  TrackedJobApplication,
  TrackedJobApplicationPatch,
  TrackedJobApplicationPatchSchema,
  ArchiveFeedback,
  ArchiveFeedbackSchema,
} from '../../shared/types';
import logger from '../lib/logger';
import { distillFeedback } from './feedbackDistiller';
import { isLinkTrulyActive } from '../lib/link_checker';

export async function getTrackedJobs(userId: string): Promise<TrackedJobApplication[]> {
  if (!userId || userId.trim() === '') {
    throw new Error('userId is required to fetch tracked jobs');
  }

  const listingsRef = adminDb
    .collection('user_profiles')
    .doc(userId)
    .collection('job_listings');

  const snapshot = await listingsRef.get();
  if (snapshot.empty) {
    return [];
  }

  const jobs: TrackedJobApplication[] = [];

  for (const doc of snapshot.docs) {
    const data = doc.data() as any;
    // Exclude dismissed jobs that are not archived applications
    if (data.presentationStatus === 'DISMISSED' && data.stage !== 'archived') {
      continue;
    }

    const job: TrackedJobApplication = {
      ...data,
      identityHash: data.identityHash || doc.id,
      stage: data.stage || 'inbox',
    };
    jobs.push(job);
  }

  return jobs;
}

export async function updateJobListing(
  userId: string,
  identityHash: string,
  patch: TrackedJobApplicationPatch,
): Promise<TrackedJobApplication> {
  if (!userId || userId.trim() === '') {
    throw new Error('userId is required to update job listing');
  }
  if (!identityHash || identityHash.trim() === '') {
    throw new Error('identityHash is required to update job listing');
  }

  const validatedPatch = TrackedJobApplicationPatchSchema.parse(patch);

  const docRef = adminDb
    .collection('user_profiles')
    .doc(userId)
    .collection('job_listings')
    .doc(identityHash);

  const snap = await docRef.get();
  if (!snap.exists) {
    throw new Error('Job listing not found');
  }

  const existingData = snap.data() || {};
  const updatePayload: Record<string, any> = {
    ...validatedPatch,
    lastUpdated: new Date().toISOString(),
  };

  // If transitioning to 'applied' and no appliedDate provided, auto-stamp ISO timestamp
  if (
    validatedPatch.stage === 'applied' &&
    !validatedPatch.appliedDate &&
    !existingData.appliedDate
  ) {
    updatePayload.appliedDate = updatePayload.lastUpdated;
  }

  await docRef.set(updatePayload, { merge: true });

  return {
    ...existingData,
    ...updatePayload,
    identityHash,
  } as TrackedJobApplication;
}

export async function archiveJobListing(
  userId: string,
  identityHash: string,
  feedback?: ArchiveFeedback,
): Promise<{
  success: boolean;
  identityHash: string;
  memoryUpdated?: boolean;
  exclusionsAppended?: string[];
}> {
  if (!userId || userId.trim() === '') {
    throw new Error('userId is required to archive job listing');
  }
  if (!identityHash || identityHash.trim() === '') {
    throw new Error('identityHash is required to archive job listing');
  }

  const validatedFeedback = feedback ? ArchiveFeedbackSchema.parse(feedback) : undefined;

  const docRef = adminDb
    .collection('user_profiles')
    .doc(userId)
    .collection('job_listings')
    .doc(identityHash);

  const snap = await docRef.get();
  if (!snap.exists) {
    throw new Error('Job listing not found');
  }

  const existingData = snap.data() as TrackedJobApplication;

  if (validatedFeedback?.permanentDelete) {
    await docRef.delete();
    logger.info(`[jobTrackerService] Permanently deleted job ${identityHash} for user ${userId}`);
    return { success: true, identityHash, memoryUpdated: false, exclusionsAppended: [] };
  }

  const updatePayload: Record<string, any> = {
    stage: 'archived',
    presentationStatus: 'DISMISSED',
    lastUpdated: new Date().toISOString(),
  };

  if (validatedFeedback) {
    updatePayload.archiveFeedback = validatedFeedback;
  }

  await docRef.set(updatePayload, { merge: true });
  logger.info(`[jobTrackerService] Archived job ${identityHash} for user ${userId}`);

  let memoryUpdated = false;
  let exclusionsAppended: string[] = [];

  if (validatedFeedback) {
    try {
      const distillation = await distillFeedback(
        userId,
        { ...existingData, ...updatePayload, identityHash },
        validatedFeedback,
      );
      memoryUpdated = distillation.memoryUpdated;
      exclusionsAppended = distillation.exclusionsAppended;
    } catch (distillErr: any) {
      logger.warn(
        `[jobTrackerService] Distillation failed for job ${identityHash}, proceeding with successful archive:`,
        distillErr?.message || distillErr,
      );
    }
  }

  return {
    success: true,
    identityHash,
    memoryUpdated,
    exclusionsAppended,
  };
}

export interface ReverifyTrackedJobsResult {
  verifiedCount: number;
  staleCount: number;
  results: Array<{
    identityHash: string;
    title: string;
    company: string;
    isStale: boolean;
    reason?: string;
  }>;
}

export async function reverifyTrackedJobs(
  userId: string,
  targetIdentityHash?: string
): Promise<ReverifyTrackedJobsResult> {
  if (!userId || userId.trim() === '') {
    throw new Error('userId is required to reverify tracked jobs');
  }

  const jobs = await getTrackedJobs(userId);
  // Restrict to active pipeline cards (exclude archived)
  let candidateJobs = jobs.filter((j) => j.stage !== 'archived');
  if (targetIdentityHash) {
    candidateJobs = candidateJobs.filter((j) => j.identityHash === targetIdentityHash);
  }

  const results: ReverifyTrackedJobsResult['results'] = [];
  let staleCount = 0;
  const CHUNK_SIZE = 4;

  for (let i = 0; i < candidateJobs.length; i += CHUNK_SIZE) {
    const chunk = candidateJobs.slice(i, i + CHUNK_SIZE);
    await Promise.allSettled(
      chunk.map(async (job) => {
        const jobUrl = job.applicationUrl || job.canonicalUrl;
        if (!jobUrl) return;

        const check = await isLinkTrulyActive(jobUrl, job.title, job.company);
        const docRef = adminDb
          .collection('user_profiles')
          .doc(userId)
          .collection('job_listings')
          .doc(job.identityHash);

        const now = new Date().toISOString();

        if (!check.active && !check.isIndeterminate) {
          staleCount++;
          await docRef.set(
            {
              isStale: true,
              staleReason: check.reason || 'Requisition no longer active',
              staleCheckedAt: now,
              lastUpdated: now,
            },
            { merge: true }
          );
          results.push({
            identityHash: job.identityHash,
            title: job.title,
            company: job.company,
            isStale: true,
            reason: check.reason,
          });
        } else {
          await docRef.set(
            {
              isStale: false,
              staleReason: FieldValue.delete(),
              staleCheckedAt: now,
              lastUpdated: now,
            },
            { merge: true }
          );
          results.push({
            identityHash: job.identityHash,
            title: job.title,
            company: job.company,
            isStale: false,
          });
        }
      })
    );
  }

  logger.info(
    `[jobTrackerService] Reverified ${results.length} tracked jobs for user ${userId} (${staleCount} stale)`
  );

  return {
    verifiedCount: results.length,
    staleCount,
    results,
  };
}



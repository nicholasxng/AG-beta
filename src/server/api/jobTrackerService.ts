import { adminDb } from './lib/firestore-admin';
import {
  TrackedJobApplication,
  TrackedJobApplicationPatch,
  TrackedJobApplicationPatchSchema,
  ArchiveFeedback,
  ArchiveFeedbackSchema,
  ApplicationSimulation,
  SimulationProgress,
  SimulationVerdict,
} from '../../shared/types';
import { ATS_TRUTH_GUARDRAIL_NOTICE } from '../agents/job-finder/prompts';
import logger from '../lib/logger';
import { distillFeedback } from './feedbackDistiller';
import { simulateApplication, computeCvVersionHash, SimulatorOptions } from '../agents/job-finder/simulator';
import { JobFinderContextSource } from '../agents/job-finder/contextSource';
import type { CandidateContextSnapshot, ListingCandidate } from '../agents/job-finder/types';
import type { ContextSource } from '../agents/_agent-kit/types';

/**
 * Normalizes job listing documents from Firestore into a canonical TrackedJobApplication.
 * Preserves authentic simulation payloads when present, but does NOT fabricate synthetic
 * rubrics, non-discrete points, or unearned verdicts on legacy documents lacking simulation.
 * Legacy listings instead present needsResimulation: true with simulation: undefined.
 */
export function normalizeJobListing(
  data: any,
  docId: string,
): TrackedJobApplication {
  const identityHash = data.identityHash || docId;
  const stage = data.stage || 'inbox';
  const simulation: ApplicationSimulation | undefined = data.simulation
    ? {
        ...data.simulation,
        jobId: data.simulation.jobId || identityHash,
      }
    : undefined;

  const simulationProgress: SimulationProgress = data.simulationProgress || {
    completedPunchlistIds: [],
    updatedAt: new Date().toISOString(),
  };

  const needsResimulation: boolean = simulation ? Boolean(simulation.needsResimulation) : true;

  return {
    ...data,
    identityHash,
    stage,
    simulation,
    simulationProgress,
    needsResimulation,
  } as TrackedJobApplication;
}

/**
 * @deprecated Retained for backwards compatibility; delegates to normalizeJobListing.
 */
export function normalizeLegacyListingSimulation(
  data: any,
  docId: string,
): ApplicationSimulation | undefined {
  return normalizeJobListing(data, docId).simulation;
}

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

    jobs.push(normalizeJobListing(data, doc.id));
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

  const updatedSnap = await docRef.get();
  const rawData =
    updatedSnap && typeof updatedSnap.data === 'function' && updatedSnap.data()
      ? updatedSnap.data()
      : { ...existingData, ...updatePayload };
  return normalizeJobListing(rawData, identityHash);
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

export async function togglePunchlistItem(
  userId: string,
  identityHash: string,
  punchlistId: string,
  completed: boolean,
): Promise<{
  identityHash: string;
  simulationProgress: SimulationProgress;
}> {
  if (!userId || userId.trim() === '') {
    throw new Error('userId is required to toggle punchlist item');
  }
  if (!identityHash || identityHash.trim() === '') {
    throw new Error('identityHash is required to toggle punchlist item');
  }
  if (!punchlistId || punchlistId.trim() === '') {
    throw new Error('punchlistId is required to toggle punchlist item');
  }

  const docRef = adminDb
    .collection('user_profiles')
    .doc(userId)
    .collection('job_listings')
    .doc(identityHash);

  return await adminDb.runTransaction(async (transaction: any) => {
    const snap = await transaction.get(docRef);
    if (!snap.exists) {
      throw new Error('Job listing not found');
    }

    const data = snap.data() || {};

    if (data.simulation?.verdict === 'mismatch') {
      throw new Error('Cannot toggle punchlist item on mismatch listing');
    }

    const availablePunchlist = data.simulation?.tailoringPunchlist || [];
    const itemExists = availablePunchlist.some((item: any) => item.id === punchlistId);
    if (!itemExists) {
      throw new Error(`Punchlist item '${punchlistId}' not found on job listing`);
    }

    const currentProgress = (data.simulationProgress || {}) as Partial<SimulationProgress>;
    const currentCompleted: string[] = Array.isArray(currentProgress.completedPunchlistIds)
      ? [...currentProgress.completedPunchlistIds]
      : [];

    let nextCompleted: string[];
    if (completed) {
      nextCompleted = currentCompleted.includes(punchlistId)
        ? currentCompleted
        : [...currentCompleted, punchlistId];
    } else {
      nextCompleted = currentCompleted.filter((id) => id !== punchlistId);
    }

    const updatedProgress: SimulationProgress = {
      completedPunchlistIds: nextCompleted,
      updatedAt: new Date().toISOString(),
    };

    // Perform partial update on simulationProgress and lastUpdated without mutating simulation
    transaction.set(
      docRef,
      {
        simulationProgress: updatedProgress,
        lastUpdated: updatedProgress.updatedAt,
      },
      { merge: true },
    );

    return {
      identityHash,
      simulationProgress: updatedProgress,
    };
  });
}

export async function resimulateJobListing(
  userId: string,
  identityHash: string,
  options?: {
    simulatorOptions?: SimulatorOptions;
    contextSource?: ContextSource<CandidateContextSnapshot>;
  },
): Promise<{
  identityHash: string;
  simulation: ApplicationSimulation;
  simulationProgress: SimulationProgress;
}> {
  if (!userId || userId.trim() === '') {
    throw new Error('userId is required to re-simulate job listing');
  }
  if (!identityHash || identityHash.trim() === '') {
    throw new Error('identityHash is required to re-simulate job listing');
  }

  const docRef = adminDb
    .collection('user_profiles')
    .doc(userId)
    .collection('job_listings')
    .doc(identityHash);

  const docSnap = await docRef.get();
  if (!docSnap.exists) {
    throw new Error('Job listing not found');
  }

  const data = docSnap.data() || {};

  const contextSource = options?.contextSource ?? new JobFinderContextSource();
  const context = await contextSource.hydrate(userId);

  const candidate: ListingCandidate = {
    identityHash,
    company: data.company || 'Unknown Company',
    title: data.title || 'Unknown Title',
    normalizedTitle: data.normalizedTitle || data.title || 'Unknown Title',
    level: data.level || 'mid',
    url: data.applicationUrl || data.canonicalUrl || 'https://example.com',
    canonicalUrl: data.canonicalUrl,
    reqId: data.reqId,
    location: data.location || { isRemote: false },
    publishedSalary: data.publishedSalary,
    descriptionText: data.descriptionText || '',
    source: data.source || { type: 'SEARCH_GROUNDED' },
    retrievedAt: data.retrievedAt || new Date().toISOString(),
    publishedAt: data.publishedAt,
  };

  const newSimulation = await simulateApplication(candidate, context, options?.simulatorOptions);

  const updatedProgress: SimulationProgress = {
    completedPunchlistIds: [],
    updatedAt: new Date().toISOString(),
  };

  await docRef.set(
    {
      simulation: newSimulation,
      simulationProgress: updatedProgress,
      needsResimulation: newSimulation.needsResimulation,
      lastUpdated: updatedProgress.updatedAt,
    },
    { merge: true },
  );

  return {
    identityHash,
    simulation: newSimulation,
    simulationProgress: updatedProgress,
  };
}


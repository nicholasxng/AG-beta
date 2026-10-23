import express from 'express';
import { z } from 'zod';
import { runJobDiscovery } from '../agents/job-finder/jobFinderRunner';
import { findActiveCandidatesWithBriefs } from '../agents/job-finder/contextSource';
import {
  getTrackedJobs,
  updateJobListing,
  archiveJobListing,
  togglePunchlistItem,
  resimulateJobListing,
} from './jobTrackerService';
import {
  TrackedJobApplicationPatchSchema,
  ArchiveFeedbackSchema,
} from '../../shared/types';
import { verifyThreadOwnership, requireAuth, isMockEnv } from './auth';
import logger from '../lib/logger';

const router = express.Router();

// Autonomous & On-Demand Job Discovery Route (Feature 008 / Artemis / AGY-184)
router.post('/discover', async (req, res) => {
  let candidateId: string | undefined = req.body?.candidateId;
  const schedulerSecretHeader = req.headers['x-scheduler-secret'];

  // 1. Dual-Channel Authentication
  let isSchedulerAuth = false;
  if (schedulerSecretHeader) {
    if (!process.env.SCHEDULER_SECRET || schedulerSecretHeader !== process.env.SCHEDULER_SECRET) {
      return res.status(401).json({ success: false, error: 'Unauthorized: Invalid scheduler secret' });
    }
    isSchedulerAuth = true;
  } else if (req.headers.authorization) {
    try {
      const uid = await verifyThreadOwnership(req, candidateId);
      candidateId = candidateId || uid;
    } catch {
      return res.status(401).json({ success: false, error: 'Unauthorized: Invalid ID token' });
    }
  } else if (isMockEnv()) {
    isSchedulerAuth = true;
  } else {
    return res.status(401).json({ success: false, error: 'Unauthorized: Missing authentication credentials' });
  }

  const forceRun = req.body?.forceRun === true || req.query?.forceRun === 'true';

  // 2. Multi-Candidate Sweep Mode (triggered when candidateId is omitted in scheduler / admin invocation)
  if (!candidateId && isSchedulerAuth) {
    try {
      const candidateIds = await findActiveCandidatesWithBriefs();
      if (candidateIds.length === 0) {
        return res.json({
          success: true,
          mode: 'SWEEP',
          sweptCount: 0,
          totalJobsPersisted: 0,
          results: [],
        });
      }

      const results = [];
      let totalJobsPersisted = 0;

      for (const uid of candidateIds) {
        try {
          const runResult = await runJobDiscovery(uid, { forceRun });
          results.push({
            candidateId: uid,
            status: runResult.status,
            jobsDiscoveredCount: runResult.jobsDiscoveredCount,
            jobsPersistedCount: runResult.jobsPersistedCount,
            diagnostics: runResult.diagnostics,
          });
          totalJobsPersisted += runResult.jobsPersistedCount;
        } catch (err: any) {
          logger.warn('[JobDiscovery] Error during candidate sweep iteration', {
            candidateId: uid,
            error: err.message,
          });
          results.push({
            candidateId: uid,
            status: 'FAILED',
            jobsDiscoveredCount: 0,
            jobsPersistedCount: 0,
            error: err.message || 'Error during candidate discovery run',
          });
        }
      }

      return res.json({
        success: true,
        mode: 'SWEEP',
        sweptCount: results.length,
        totalJobsPersisted,
        results,
      });
    } catch (error: any) {
      return res.status(500).json({
        success: false,
        error: error.message || 'Internal server error during discovery sweep',
      });
    }
  }

  // 3. Single Candidate Mode
  candidateId = candidateId || process.env.ADMIN_UID || 'admin-user';

  try {
    const result = await runJobDiscovery(candidateId, { forceRun });
    return res.json({
      success: true,
      executionRecord: {
        date: result.date,
        status: result.status,
        jobsDiscoveredCount: result.jobsDiscoveredCount,
        jobsPersistedCount: result.jobsPersistedCount,
        contextSourceFlags: result.contextSourceFlags,
        piiAssertionPassed: result.piiAssertionPassed,
        diagnostics: result.diagnostics,
      },
    });
  } catch (error: any) {
    if (error.message && error.message.includes('ACTIVE_LOCK_HELD')) {
      return res.status(409).json({
        success: false,
        error: 'Discovery run already in progress for this candidate',
        leaseExpiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      });
    }
    return res.status(500).json({
      success: false,
      error: error.message || 'Internal server error during discovery run',
    });
  }
});

// ============================================================================
// Job Application Pipeline Endpoints (Feature 009 / AGY-158 / AGY-167)
// ============================================================================

const TogglePunchlistItemSchema = z.object({
  punchlistId: z.string().min(1),
  completed: z.boolean(),
});

// List tracked jobs
router.get('/', requireAuth, async (req, res) => {
  const userId = (req as any).user?.uid;
  try {
    const rawJobs = await getTrackedJobs(userId);
    const stageFilter = req.query.stage as string | undefined;
    const includeArchived = req.query.includeArchived === 'true';

    let filtered = rawJobs;
    if (stageFilter && stageFilter !== 'all') {
      filtered = filtered.filter((j) => j.stage === stageFilter);
    } else if (!includeArchived && (!stageFilter || stageFilter === 'all')) {
      filtered = filtered.filter((j) => j.stage !== 'archived');
    }

    // Compute baseline counts across all matching stage/archive listings.
    // Listings that were never screened (no simulation) are neither qualifying nor
    // mismatch: they get their own bucket so the UI can gate on them.
    const totalCount = filtered.length;
    const qualifyingCount = filtered.filter(
      (j) => j.simulation !== undefined && j.simulation.verdict !== 'mismatch',
    ).length;
    const mismatchCount = filtered.filter(
      (j) => j.simulation !== undefined && j.simulation.verdict === 'mismatch',
    ).length;
    const pendingResimulationCount = filtered.filter(
      (j) =>
        j.needsResimulation === true ||
        j.simulation?.needsResimulation === true ||
        j.simulation === undefined ||
        j.simulation?.evaluationMode === 'provisional_no_resume' ||
        j.simulation?.evaluationMode === 'heuristic_fallback',
    ).length;

    // Filter by includeMismatches (default true). Excludes confirmed mismatches only;
    // unscreened listings (simulation absent) are not mismatches and must remain visible.
    const includeMismatches = req.query.includeMismatches !== 'false';
    if (!includeMismatches) {
      filtered = filtered.filter((j) => j.simulation?.verdict !== 'mismatch');
    }

    // Filter by verdict if specified
    const verdictFilter = req.query.verdict as string | undefined;
    if (verdictFilter) {
      filtered = filtered.filter((j) => j.simulation?.verdict === verdictFilter);
    }

    res.json({
      jobs: filtered,
      total: filtered.length,
      totalCount,
      qualifyingCount,
      mismatchCount,
      pendingResimulationCount,
    });
  } catch (error: any) {
    logger.error(`[GET /api/jobs] Error fetching jobs for ${userId}: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

// Toggle punchlist item completed state
router.patch('/:identityHash/punchlist', requireAuth, async (req, res) => {
  const userId = (req as any).user?.uid;
  const { identityHash } = req.params;

  try {
    const validated = TogglePunchlistItemSchema.parse(req.body);
    const result = await togglePunchlistItem(
      userId,
      identityHash,
      validated.punchlistId,
      validated.completed,
    );
    res.json(result);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }
    if (error.message === 'Job listing not found') {
      return res.status(404).json({ error: 'Job listing not found' });
    }
    if (
      error.message?.includes('Cannot toggle punchlist item on mismatch listing') ||
      error.message?.includes('not found on job listing')
    ) {
      return res.status(400).json({ error: error.message });
    }
    logger.error(`[PATCH /api/jobs/${identityHash}/punchlist] Error: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

// Re-simulate job with updated CV
router.post('/:identityHash/resimulate', requireAuth, async (req, res) => {
  const userId = (req as any).user?.uid;
  const { identityHash } = req.params;

  try {
    const result = await resimulateJobListing(userId, identityHash);
    res.json(result);
  } catch (error: any) {
    if (error.message === 'Job listing not found') {
      return res.status(404).json({ error: 'Job listing not found' });
    }
    logger.error(`[POST /api/jobs/${identityHash}/resimulate] Error: ${error.message}`);
    res.status(500).json({ error: error.message || 'Internal server error during re-simulation' });
  }
});

// Update tracked job
router.patch('/:identityHash', requireAuth, async (req, res) => {
  const userId = (req as any).user?.uid;
  const { identityHash } = req.params;

  try {
    const validatedPatch = TrackedJobApplicationPatchSchema.parse(req.body);
    const updated = await updateJobListing(userId, identityHash, validatedPatch);
    res.json(updated);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }
    if (error.message === 'Job listing not found') {
      return res.status(404).json({ error: 'Job listing not found' });
    }
    logger.error(`[PATCH /api/jobs/${identityHash}] Error: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

// Archive tracked job
router.post('/:identityHash/archive', requireAuth, async (req, res) => {
  const userId = (req as any).user?.uid;
  const { identityHash } = req.params;

  try {
    const feedback =
      req.body && Object.keys(req.body).length > 0
        ? ArchiveFeedbackSchema.parse(req.body)
        : undefined;

    const result = await archiveJobListing(userId, identityHash, feedback);
    res.json({
      success: result.success,
      identityHash: result.identityHash,
      memoryUpdated: result.memoryUpdated ?? false,
      exclusionsAppended: result.exclusionsAppended ?? [],
    });

  } catch (error: any) {
    if (error.name === 'ZodError') {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }
    if (error.message === 'Job listing not found') {
      return res.status(404).json({ error: 'Job listing not found' });
    }
    logger.error(`[POST /api/jobs/${identityHash}/archive] Error: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});


export default router;

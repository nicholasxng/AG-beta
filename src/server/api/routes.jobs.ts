import express from 'express';
import { runJobDiscovery } from '../agents/job-finder/jobFinderRunner';
import { findActiveCandidatesWithBriefs } from '../agents/job-finder/contextSource';
import { getTrackedJobs, updateJobListing, archiveJobListing, reverifyTrackedJobs } from './jobTrackerService';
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

    res.json({
      jobs: filtered,
      total: filtered.length,
    });
  } catch (error: any) {
    logger.error(`[GET /api/jobs] Error fetching jobs for ${userId}: ${error.message}`);
    res.status(500).json({ error: error.message });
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

// Reverify tracked jobs for link activity and staleness
router.post('/reverify', requireAuth, async (req, res) => {
  const userId = (req as any).user?.uid;
  const { identityHash } = req.body || {};

  try {
    const result = await reverifyTrackedJobs(userId, identityHash);
    res.json(result);
  } catch (error: any) {
    logger.error(`[POST /api/jobs/reverify] Error: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

export default router;

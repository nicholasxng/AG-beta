import express from 'express';
import { requireAuth } from './auth';
import { adminDb } from './lib/firestore-admin';
import { createAndDispatchMission } from '../agents/market-pulse/missionWorker';
import {
  getOrCreateDailyDigest,
  DigestUpstreamUnavailableError,
} from '../agents/market-pulse/digestService';
import logger from '../lib/logger';

const router = express.Router();

// ============================================================================
// Pheme research-mission & Daily News Digest routes
//
// ADR 009: Atlas is the only front door. The signal-lifecycle surface
// (/briefing, /dismiss, /save-to-prep, /sweep, /feedback) is deleted with the
// legacy market-intel dashboard. What remains is the mission/dossier read path
// and the conversational Daily News Digest feed (AGY-413).
// ============================================================================

// 0. GET /api/market-intel/digest (T014 / AGY-413)
router.get('/digest', requireAuth, async (req, res) => {
  const candidateId = (req as any).user.uid;
  const localDate = typeof req.query.localDate === 'string' ? req.query.localDate : undefined;
  const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
  const rawLimit = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : undefined;
  const limit = typeof rawLimit === 'number' && !Number.isNaN(rawLimit) ? rawLimit : undefined;

  try {
    const feed = await getOrCreateDailyDigest({
      candidateId,
      localDate,
      cursor,
      limit,
    });
    return res.status(200).json(feed);
  } catch (error: any) {
    logger.error('[GET /api/market-intel/digest] Error:', {
      candidateId,
      error: error?.message,
    });
    if (error instanceof DigestUpstreamUnavailableError || error?.statusCode === 503) {
      return res.status(503).json({
        error:
          error.message ||
          'Unable to prepare your daily digest right now. Please try again or ask Atlas in chat.',
      });
    }
    return res.status(500).json({ error: error?.message || 'Internal Server Error' });
  }
});

// 1. POST /api/market-intel/missions (T026 / T033)
router.post('/missions', requireAuth, async (req, res) => {
  const prompt = req.body?.prompt || req.body?.rawPrompt;
  if (!prompt || typeof prompt !== 'string' || prompt.trim().length === 0) {
    return res.status(400).json({ error: 'A valid research prompt is required' });
  }

  const candidateId = (req as any).user.uid;
  try {
    const result = await createAndDispatchMission(candidateId, prompt.trim());
    res.status(202).json({
      missionId: result.missionId,
      status: 'queued',
      acknowledgedMessage: result.acknowledgedMessage,
    });
  } catch (error: any) {
    logger.error('[POST /api/market-intel/missions] Error:', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// 2. GET /api/market-intel/missions/:id (T026 / T033)
router.get('/missions/:id', requireAuth, async (req, res) => {
  const missionId = req.params.id;
  const candidateId = (req as any).user.uid;

  try {
    const missionRef = adminDb.doc(`user_profiles/${candidateId}/research_missions/${missionId}`);
    const missionSnap = await missionRef.get();

    if (!missionSnap.exists) {
      return res.status(404).json({ error: 'Research mission not found' });
    }

    const mission = { id: missionSnap.id, ...missionSnap.data() };

    // MEDIUM-7: Stale queued mission TTL recovery (auto-fail if queued > 15m)
    if ((mission as any).status === 'queued' && (mission as any).requestedAt) {
      const ageMs = Date.now() - new Date((mission as any).requestedAt).getTime();
      if (ageMs > 15 * 60 * 1000) {
        const timeoutDiagnostics = {
          reason: 'QUEUED_TIMEOUT',
          message: 'Mission timed out in queue without being processed by a worker.',
          timestamp: new Date().toISOString(),
        };
        await missionRef.update({
          status: 'failed',
          progressState: 'Failed',
          errorDiagnostics: timeoutDiagnostics,
        });
        (mission as any).status = 'failed';
        (mission as any).progressState = 'Failed';
        (mission as any).errorDiagnostics = timeoutDiagnostics;
      }
    }

    let dossier = null;

    if ((mission as any).dossierId) {
      const dossierRef = adminDb.doc(
        `user_profiles/${candidateId}/intelligence_dossiers/${(mission as any).dossierId}`,
      );
      const dossierSnap = await dossierRef.get();
      if (dossierSnap.exists) {
        dossier = { id: dossierSnap.id, ...dossierSnap.data() };
      }
    }

    res.json({ mission, dossier });
  } catch (error: any) {
    logger.error(`[GET /api/market-intel/missions/${missionId}] Error:`, { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// 3. GET /api/market-intel/dossiers/:id (T033 convenience)
router.get('/dossiers/:id', requireAuth, async (req, res) => {
  const dossierId = req.params.id;
  const candidateId = (req as any).user.uid;

  try {
    const dossierRef = adminDb.doc(`user_profiles/${candidateId}/intelligence_dossiers/${dossierId}`);
    const dossierSnap = await dossierRef.get();

    if (!dossierSnap.exists) {
      return res.status(404).json({ error: 'Intelligence dossier not found' });
    }

    res.json({ dossier: { id: dossierSnap.id, ...dossierSnap.data() } });
  } catch (error: any) {
    logger.error(`[GET /api/market-intel/dossiers/${dossierId}] Error:`, { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

export default router;

import express from 'express';
import { requireAuth } from './auth';
import { adminDb } from './lib/firestore-admin';
import { phemeService } from '../agents/market-pulse/phemeService';
import { PhemeContextSource } from '../agents/market-pulse/contextSource';
import { runMarketPulseSweep } from '../agents/market-pulse/marketPulseRunner';
import { createAndDispatchMission } from '../agents/market-pulse/missionWorker';
import { distillContent, PaywallOrInaccessibleError } from '../agents/market-pulse/distillationService';
import { DossierFeedbackTelemetrySchema } from '../agents/market-pulse/types';
import logger from '../lib/logger';

import { verifyThreadOwnership } from './auth';
const router = express.Router();

// ============================================================================
// Market Intelligence Routes (AGY-204 / US1 / T018)
// ============================================================================

// 1. GET /api/market-intel/briefing
router.get('/briefing', requireAuth, async (req, res) => {
  const candidateId = (req as any).user?.uid;
  if (!candidateId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    // 1. Fetch active market signals (limit 5)
    const signalsRef = adminDb.collection(`user_profiles/${candidateId}/market_signals`);
    let snap;
    try {
      snap = await signalsRef
        .where('status', '==', 'active')
        .orderBy('retrievedAt', 'desc')
        .limit(5)
        .get();
    } catch (queryErr) {
      snap = await signalsRef.where('status', '==', 'active').get();
    }

    const signals = snap.docs.map((d: any) => ({
      id: d.id,
      ...d.data(),
    }));

    // 2. Fetch curation telemetry for provenance counter
    const telemetrySnap = await adminDb
      .doc(`user_profiles/${candidateId}/market_telemetry/curation`)
      .get();
    const telemetry = telemetrySnap.exists ? telemetrySnap.data() : null;

    const evaluatedCount = telemetry?.evaluatedCount ?? signals.length;
    const passedGateCount = telemetry?.passedGateCount ?? signals.length;
    const lastSweepDate = telemetry?.lastSweepDate ?? signals[0]?.retrievedAt ?? null;

    const provenance = {
      lastSweepDate,
      evaluatedCount,
      passedGateCount,
      provenanceMessage: `${evaluatedCount} candidate ${evaluatedCount === 1 ? 'signal' : 'signals'} evaluated, ${passedGateCount} passed relevance gate`,
    };

    // 3. Sparse Profile Check (FR-015)
    const contextSource = new PhemeContextSource();
    const context = await contextSource.hydrate(candidateId);

    res.json({
      signals,
      provenance,
      isSparseProfile: context.isSparse,
      sparseReason: context.sparseReason,
    });
  } catch (error: any) {
    logger.error('[GET /api/market-intel/briefing] Error:', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// 2. POST /api/market-intel/signals/:signalId/dismiss
router.post('/signals/:signalId/dismiss', requireAuth, async (req, res) => {
  const candidateId = (req as any).user?.uid;
  const { signalId } = req.params;

  if (!candidateId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const signalRef = adminDb.doc(`user_profiles/${candidateId}/market_signals/${signalId}`);
    const snap = await signalRef.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Signal not found' });
    }

    const reason = req.body?.reason || 'irrelevant';
    const notes = req.body?.notes || '';
    const nowIso = new Date().toISOString();

    await signalRef.update({
      status: 'dismissed',
      dismissalFeedback: notes ? `${reason}: ${notes}` : reason,
      dismissalReason: reason,
      dismissalNotes: notes,
      dismissedAt: nowIso,
      updatedAt: nowIso,
    });

    res.json({
      success: true,
      signalId,
      status: 'dismissed',
    });
  } catch (error: any) {
    logger.error(`[POST /api/market-intel/signals/${signalId}/dismiss] Error:`, { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// 3. POST /api/market-intel/signals/:signalId/save-to-prep
router.post('/signals/:signalId/save-to-prep', requireAuth, async (req, res) => {
  const candidateId = (req as any).user?.uid;
  const { signalId } = req.params;

  if (!candidateId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const signalRef = adminDb.doc(`user_profiles/${candidateId}/market_signals/${signalId}`);
    const snap = await signalRef.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Signal not found' });
    }

    const data = snap.data() || {};
    const savedToCompany = data.targetEntity || 'Target Company';
    const nowIso = new Date().toISOString();

    await signalRef.update({
      status: 'saved_to_prep',
      savedToPrepAt: nowIso,
      savedAt: nowIso,
      updatedAt: nowIso,
    });

    res.json({
      success: true,
      signalId,
      status: 'saved_to_prep',
      savedToCompany,
    });
  } catch (error: any) {
    logger.error(`[POST /api/market-intel/signals/${signalId}/save-to-prep] Error:`, { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// 4. POST /api/market-intel/sweep (Dual-Channel Auth: T024A / CR-HIGH-2)
router.post('/sweep', async (req, res) => {
  let candidateId: string | undefined = req.body?.candidateId;
  const schedulerSecretHeader = req.headers['x-scheduler-secret'];

  // 1. Dual-Channel Authentication
  if (schedulerSecretHeader) {
    if (!process.env.SCHEDULER_SECRET || schedulerSecretHeader !== process.env.SCHEDULER_SECRET) {
      return res.status(401).json({ success: false, error: 'Unauthorized: Invalid scheduler secret' });
    }
  } else if (req.headers.authorization) {
    try {
      const uid = await verifyThreadOwnership(req, candidateId);
      candidateId = candidateId || uid;
    } catch {
      return res.status(401).json({ success: false, error: 'Unauthorized: Invalid ID token' });
    }
  } else {
    return res.status(401).json({ success: false, error: 'Unauthorized: Missing authentication credentials' });
  }

  const resolvedCandidateId: string =
    candidateId || (req as any).user?.uid || process.env.ADMIN_UID || 'default-candidate';
  const cadence = req.body?.cadence || 'weekly';

  try {
    const sweepResult = await runMarketPulseSweep(resolvedCandidateId, { cadence });
    res.json({
      success: sweepResult.status === 'SUCCESS',
      ...sweepResult,
    });
  } catch (error: any) {
    logger.error('[POST /api/market-intel/sweep] Error:', { error: error.message });
    res.status(500).json({ success: false, error: error.message });
  }
});

// 5. POST /api/market-intel/missions (T026 / T033)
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

// 6. GET /api/market-intel/missions/:id (T026 / T033)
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
      const dossierRef = adminDb.doc(`user_profiles/${candidateId}/intelligence_dossiers/${(mission as any).dossierId}`);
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

// 7. POST /api/market-intel/missions/:id/feedback (T026 / T033 / SC-006)
router.post('/missions/:id/feedback', requireAuth, async (req, res) => {
  const missionOrDossierId = req.params.id;
  const candidateId = (req as any).user.uid;
  const { usefulnessRating, feedbackNotes, traceableActions } = req.body;

  try {
    const rawPayload = {
      dossierId: missionOrDossierId,
      candidateId,
      usefulnessRating,
      feedbackNotes: typeof feedbackNotes === 'string' ? feedbackNotes : undefined,
      traceableActions: Array.isArray(traceableActions)
        ? traceableActions.map((a: any) => ({
            actionType: a.actionType || 'other',
            description: a.description || '',
            recordedAt: a.recordedAt || new Date().toISOString(),
          }))
        : [],
      recordedAt: new Date().toISOString(),
    };

    const parseResult = DossierFeedbackTelemetrySchema.safeParse(rawPayload);
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: parseResult.error.flatten(),
      });
    }

    const telemetryPayload = parseResult.data;
    // SC-006: Intentional write-only telemetry collection path for candidate feedback & traceable actions
    const telemetryRef = adminDb.doc(`user_profiles/${candidateId}/market_telemetry/dossier_${missionOrDossierId}`);
    await telemetryRef.set(telemetryPayload);

    res.json({ success: true, telemetry: telemetryPayload });
  } catch (error: any) {
    logger.error(`[POST /api/market-intel/missions/${missionOrDossierId}/feedback] Error:`, { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// 8. GET /api/market-intel/dossiers/:id (T033 convenience)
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

// 9. POST /api/market-intel/distill (AGY-204 / US3 / T041)
router.post('/distill', requireAuth, async (req, res) => {
  const candidateId = (req as any).user?.uid;
  const { url, textExcerpt } = req.body || {};

  if (!url && !textExcerpt) {
    return res.status(400).json({ error: 'url or textExcerpt is required' });
  }

  try {
    const result = await distillContent(candidateId, { url, textExcerpt });
    res.json({
      success: true,
      insightId: result.insightId,
      title: result.title,
      takeaways: result.takeaways,
      confidence: result.confidence,
    });
  } catch (error: any) {
    if (error instanceof PaywallOrInaccessibleError || error.code === 'PAYWALLED_OR_INACCESSIBLE') {
      return res.status(422).json({
        success: false,
        code: 'PAYWALLED_OR_INACCESSIBLE',
        error: error.message || 'Unable to access content from this URL. Please copy and paste the article text directly into chat.',
      });
    }

    logger.error('[POST /api/market-intel/distill] Error:', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});


export default router;

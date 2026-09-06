# Phase 1 Quickstart: Pheme Market Intelligence Agent

**Feature**: `AGY-204` (`010-pheme-market-intel`)  
**Date**: 2026-09-03  
**Status**: Approved  

---

## 1. Environment Setup

Add or verify the following environment variables in `.env`:

```bash
# Search Providers
EXA_API_KEY=your_exa_api_key_here            # Free tier: $10/mo recurring allowance
GEMINI_PRIMARY_MODEL=gemini-2.5-pro          # Or current primary model
GEMINI_FALLBACK_MODEL=gemini-2.5-flash

# Operational Settings
ADMIN_UID=your_dev_user_id                   # Development candidate UID
ENABLE_PHEME_SCHEDULER=true                  # Enables in-process ambient sweep loop
```

> **Note on Test & Mock Environments**: In unit tests or sandboxed test runs, running with `NODE_ENV=test` triggers `isMockEnv()` (from `src/server/config/env.ts`). The shared search infrastructure will automatically bypass live API calls and return deterministic fixture data without burning external quotas.

---

## 2. Running Local Ambient Sweeps Manually

To trigger an immediate ambient sweep for target companies or topics without waiting for the weekly/monthly scheduler:

```bash
# Weekly company sweep
curl -X POST http://localhost:3001/api/market-intel/sweep \
  -H "Content-Type: application/json" \
  -H "x-scheduler-secret: $SCHEDULER_SECRET" \
  -d '{"cadence": "weekly"}'

# Monthly topic sweep
curl -X POST http://localhost:3001/api/market-intel/sweep \
  -H "Content-Type: application/json" \
  -H "x-scheduler-secret: $SCHEDULER_SECRET" \
  -d '{"cadence": "monthly"}'
```

---

## 3. Commissioning an On-Demand Research Mission

To trigger an asynchronous deep research mission via curl:

```bash
curl -X POST http://localhost:3001/api/market-intel/missions \
  -H "Authorization: Bearer <AUTH_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"prompt": "What are the latest compliance rulings on Workday AI screening algorithms?"}'
```

Response:
```json
{
  "success": true,
  "missionId": "msn-workday-compliance-101",
  "status": "queued",
  "acknowledgedMessage": "Pheme is investigating compliance rulings on Workday AI screening. Your dossier will be ready shortly."
}
```

Poll for completed dossier:
```bash
curl -X GET http://localhost:3001/api/market-intel/missions/msn-workday-compliance-101 \
  -H "Authorization: Bearer <AUTH_TOKEN>"
```

---

## 4. Testing In-Chat Link Distillation

To test the full-doc "Distill-at-Ingest" endpoint with a public URL:

```bash
curl -X POST http://localhost:3001/api/market-intel/distill \
  -H "Authorization: Bearer <AUTH_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"url": "https://stripe.com/blog/infrastructure-scaling-2026"}'
```

## 5. Feedback Telemetry & Curation Precision (SC-006 & SC-007)

Submit dossier feedback:
```bash
curl -X POST http://localhost:3001/api/market-intel/missions/msn-workday-compliance-101/feedback \
  -H "Authorization: Bearer <AUTH_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "usefulnessRating": 5,
    "feedbackNotes": "Actionable positioning tips used during screen",
    "traceableActions": [
      { "actionType": "talking_point_used", "description": "Used during hiring manager interview" }
    ]
  }'
```

---

## 6. Verification & Testing Commands

Execute the test suites to verify system behavior, PII protection, schema validation, and SLA adherence:

```bash
# 1. Run all Pheme core unit, worker, and lifecycle integration tests
npx vitest run src/server/agents/market-pulse

# 2. Run E2E SLA lifecycle tests (SC-003 <2s ack, <60s compilation; SC-004 <15s distillation; SC-007 4-week precision)
npx vitest run src/server/agents/market-pulse/phemeLifecycle.test.ts

# 3. Run PII sanitization pre-flight tests (SC-005 zero candidate PII leaks)
npx vitest run src/server/agents/market-pulse/piiAssertion.test.ts

# 4. Run API route integration tests (missions, distill, market-intel, onboarding, supervisor)
npx vitest run src/server/api/routes.missions.test.ts src/server/api/routes.distill.test.ts src/server/api/routes.market-intel.test.ts src/server/api/routes.test.ts src/server/api/onboarding.test.ts

# 5. Run UI component tests (MarketIntelView, MarketBriefingCard, PhemeFtueBanner, PreInterviewDossierCard, JobsView)
npx vitest run src/client/components/views/MarketIntelView.test.tsx src/client/components/market-intel/MarketBriefingCard.test.tsx src/client/components/market-intel/PhemeFtueBanner.test.tsx src/client/components/market-intel/PreInterviewDossierCard.test.tsx src/client/components/views/JobsView.test.tsx

# 6. Run repository-wide TypeScript type check
npm run lint

# 7. Run Playwright E2E Pheme Journeys (dedicated view navigation, sweep, mission lifecycle, feedback)
npx playwright test e2e/marketIntel.spec.ts
```


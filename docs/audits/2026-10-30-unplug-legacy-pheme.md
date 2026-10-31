# Unplug the Legacy Pheme Frontend — Deletion Audit

**Date:** 2026-10-30
**Branch:** `refactor/delete-legacy-pheme-frontend`
**Authority:** [ADR 009](../adr/009-restore-account-manager-model.md) supersedes
[ADR 008](../adr/008-relocate-market-intel-to-dedicated-view.md).
**Scope:** pure deletion + the minimum call-site edits required to compile. No new
product code.
**Gates:** `npm run lint`, `npm test`, `npm run test:e2e`.

This is the mechanical half of ADR 009. The feed itself is the next branch
(`feat/atlas-market-radar`, under SpecKit).

---

## Delete — wrong product

| Item | Why |
|---|---|
| `src/client/components/views/MarketIntelView.tsx` + test | 3-tier dashboard ("Executive War Room"); the shape ADR 008 introduced and ADR 009 reverses |
| `src/client/components/market-intel/*` — `MarketBriefingCard`, `CustomInvestigationBlock`, `PreInterviewPromptStation`, `PreInterviewDossierCard`, `DossierEmptyState`, `PhemeFtueBanner`, `SignalCurationMenu` + their tests | curation menus, FTUE onboarding, duplicate investigation composer, pre-interview prompt station — all curation/onboarding surfaces the account-manager model does not need |
| `src/client/hooks/useMarketBriefing.ts`, `useResearchMission.ts` + tests | exist only to serve the deleted view |
| `src/client/lib/apiClient.ts` — `fetchMarketBriefingApi`, `dismissMarketSignalApi`, `saveMarketSignalToPrepApi`, `triggerMarketSweepApi`, `commissionResearchMissionApi`, `fetchResearchMissionApi`, `submitMissionFeedbackApi` and the `marketIntel` type imports | client side of the deleted product; no other consumer |
| `src/client/types/marketIntel.ts` | all remaining types served the deleted view/API |
| `src/client/components/AppShell.tsx` — `intel` view, nav item, focus-mode branches | a nav entry to a view that no longer exists |
| `e2e/marketIntel.spec.ts` | E2E of the deleted view |

## Delete — signals lifecycle (server)

| Item | Why |
|---|---|
| `src/server/agents/market-pulse/marketPulseRunner.ts` + test | custom sweep/ranking/gate pipeline; Exa is the retrieval layer ("unplumb on our end"). Also the only consumer of `buildRelevanceGatePrompt`. This is what removed the "watch target companies" sweep scoping (`context.targetCompanies.slice(0, 5)`). |
| `src/server/agents/market-pulse/helpers/searchExecution.ts` | extracted Exa/grounding fallback helper for the deleted runner; zero remaining importers |
| `src/server/api/routes.market-intel.ts` — `GET /briefing`, `POST /signals/:id/dismiss`, `POST /signals/:id/save-to-prep`, `POST /sweep`, `POST /missions/:id/feedback` | the signal lifecycle REST surface |
| `src/server/agents/market-pulse/phemeService.ts` — `getAtlasBriefingContext`, `calculateCurationTelemetry`, `detectChatIntelligenceIntent` | readers of `market_signals` + writer of `market_telemetry`. `detectChatIntelligenceIntent` was a regex keyword classifier with **zero production callers** and is exactly the hardwired-category pattern ADR 009 rejects. |
| `src/server/agents/market-pulse/prompts.ts` — `buildRelevanceGatePrompt`, `formatAtlasMarketPulseBlock` | feed the deleted sweep and the ambient-signal chat injection |
| `src/server/agents/account-partner/AccountPartner.ts` — `market_context` state annotation + `<ACTIVE_MARKET_PULSE>` injection | injects ambient signals into chat from a collection nothing writes any more |
| `src/server/api/routes.ts`, `src/server/api/onboarding.ts` — `getAtlasBriefingContext` hydration | call sites of the deleted reader |
| `src/server/agents/market-pulse/types.ts` — `MarketSignal`, `SignalLifecycleStatus`, `CurationTelemetry`/`MarketTelemetry`, `DossierFeedbackTelemetry`, `TraceableActionItem`, `DownstreamAction`, `AtlasMarketContext`, `ChatIntelligenceIntent`, `TakeawayItem`, `CustomArticleInsight` | schemas for the deleted lifecycle/distillation |
| `src/server/agents/market-pulse/phemeLifecycle.test.ts` (sections 2–3) | distillation SLA + curation telemetry; section 1 (mission/dossier lifecycle) is kept |

## Delete — dead scoring & synthesis

| Item | Why |
|---|---|
| `src/server/agents/job-finder/scoringEngine.ts` + test | orphaned LLM scorer (`advisorTake`/`verdictRationale` prose). **No production caller** — only its own test and `scripts/smoke-exa-artemis.ts`. Jev is the scorer. |
| `src/server/agents/job-finder/prompts.ts` — `buildBatchedScoringPrompt`, `ListingEvaluation`, `BatchedEvaluationResponse`, `ScoredDimension`, `CompanyMarketContext` + `prompts.test.ts` | prompt/parser for the deleted scorer only; the test file covered nothing else. The System 2 tailoring prompt and ATS diagnosis prompt stay. |
| `src/server/agents/market-pulse/distillationService.ts` + test, `buildDistillationPrompt`, `src/server/agents/account-partner/tools.ts::distillArticleOrUrl` | **decision: cut, do not reduce.** The takeaway synthesis is the career-coaching shape; ADR 009 wants raw sources. Reducing it to a raw "Get Contents" path is new code, which does not belong on a pure-deletion branch — the radar feature reintroduces an unsynthesized read path. This reverses the 2026-10-29 decision D3, which kept `distillContent` live precisely because the feature still existed. |
| `scripts/smoke-exa-artemis.ts` — `evaluateListingCandidatesBatched` usage | the scorer is gone; the script keeps its Exa discovery + dealbreaker checks |

## Keep — and why

| Item | Why |
|---|---|
| `src/server/lib/search/exaClient.ts`, `googleSearchClient.ts` | retrieval layer; extended by the radar feature |
| `src/server/agents/market-pulse/missionWorker.ts`, `phemeService.commissionMission`, `lookupDossier` tool | the Atlas → Pheme delegation seam and dossier persistence are the read path the new feed will consume |
| `GET/POST /api/market-intel/missions`, `GET /api/market-intel/dossiers/:id` + `routes.missions.test.ts` (minus `/feedback`) | the HTTP contract for that read path |
| `src/server/agents/market-pulse/contextSource.ts` | hydrates candidate context for missions and PII assertions. The audit draft called for deleting its "target-company scoping"; that scoping lived in `marketPulseRunner`, which is deleted. Removing `targetCompanies` from the context would break mission topic extraction and sparse-profile checks. |
| `src/server/agents/market-pulse/piiAssertion.ts` | PII guard on outbound research queries |
| `src/server/lib/jev/*`, `simulator.ts`, `tailoringAgent.ts` | job scoring/assessment (Jev + System 2) is out of scope and untouched |
| Firestore `research_missions`, `intelligence_dossiers` | dossier persistence, kept as above |
| Firestore `market_signals`, `market_telemetry` | **collections are not dropped.** No code writes them after this branch; existing docs are left in place rather than deleted in a code PR. A data cleanup can be run later if wanted. |

## Corrections to the draft audit

1. **`market-pulse/scheduler.ts` does not exist** on `main` (removed in the
   2026-10-29 dead-code lane). Only `marketPulseRunner.ts` is deleted here.
2. **`routes.market-intel.ts` holds eight routes, not five.** The draft listed
   the five signal-lifecycle routes; the missions/dossiers routes are kept and
   `routes.missions.test.ts` is trimmed rather than deleted.
3. **`distillationService` was already a live decision (D3).** This branch
   reverses it deliberately, per ADR 009 — recorded above rather than silently.
4. **`JobsView.test.tsx` mocks `fetchMarketBriefingApi`** even though the card
   was decoupled in AGY-215. That mock is dead and is removed with the API fn.

## QA note

If a test breaks on deletion, it was testing the wrong product — update or delete
it; do not carry it forward.

---

## Outcome

Executed 2026-10-30 on `refactor/delete-legacy-pheme-frontend`.

| Metric | Before | After |
|---|---|---|
| Test files | 105 | 93 |
| Tests | 1,176 | 1,009 |
| `npm run lint` (`tsc --noEmit --noUnusedLocals --noUnusedParameters`) | clean | clean |
| `npm run test:e2e` | — | 12 passed |

- **28 files deleted, 8,318 lines removed.** 30 files carry the required
  call-site/contract edits (including `terraform/` and the deployment runbook),
  plus 3 docs added and 4 updated.
- **167 tests deleted, 0 rewritten to serve the wrong product.** Every removed
  test asserted a deleted surface: the market-intel view/hooks/API, the signal
  lifecycle routes, the relevance gate, distillation, curation telemetry,
  ambient market-context injection, and the `ACTIVE_MARKET_PULSE` block.
- **No test was deleted to make a failure go away.** The only behaviour-touching
  test edits are `AppShell.test.tsx` (nav count 6 → 5, two Market Intel tests
  removed), `JobsView.test.tsx` (a dead mock and a negative assertion about a
  deleted component), and `job-finder/prompts.test.ts` (deleted whole — it tested
  only the removed batched-scoring prompt).
- **Three edits go beyond deleting call sites**, all to keep the code true
  rather than merely compiling: `AccountPartner.ts` lost the `market_context`
  state annotation (a LangGraph state channel nothing writes any more),
  `job-finder/prompts.ts` lost the now-callerless batched-scoring prompt and its
  schemas, and `scripts/smoke-exa-artemis.ts` lost its scoring step (it printed
  `advisorTake` fields the deleted scorer produced). The script now reports Exa
  discovery + dealbreaker survivors only.
- **Docs updated in the same PR:** ADR 009 added, ADR 008 marked superseded +
  annotated, ADR index row added, `docs/designs/system-architecture.md` §5
  rewritten (it documented the deleted view, sweep, telemetry, and pre-turn
  injection), and the spike writeup ported with a provenance note.
- **Infrastructure caught up:** `terraform/scheduler.tf`'s
  `weekly_market_intel_sweep` cron job and its two variables are deleted — it
  POSTed to the now-removed `/api/market-intel/sweep`, so leaving it would have
  produced a weekly 404 (and `terraform apply` would have recreated it).
  **Operational follow-up:** an already-provisioned GCP job must be deleted
  once: `gcloud scheduler jobs delete weekly-market-intel-sweep --location=<region>`.
  `SCHEDULER_SECRET` stays (Artemis daily discovery still uses it).
- **Firestore collections were not dropped.** `market_signals` and
  `market_telemetry` remain in existing documents; no code reads or writes them
  after this branch. Any cleanup of historical data is a separate ops choice.
- **Flake note (E2E only):** three full-suite runs during this branch produced
  two different red sets — `artemisSimulator` ×2 + `meetAndGreet` + `onboarding`
  once, and `onboarding` ×1 later — while running 2–4× slower than usual. Every
  failing spec passed in isolation and on re-run, and two full runs passed 12/12.
  No code was changed between those runs. The suite runs `fullyParallel` against
  one shared mock server, so timing-sensitive onboarding/SSE specs collide; this
  predates the branch. Recorded so a red E2E run is not misattributed to the
  deletion. Unit/integration (`npm test`) was green on every run.


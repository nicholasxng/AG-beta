# Implementation Plan: Conversational Daily News Digest (`AGY-413-daily-news-digest`)

**Branch**: `AGY-413-daily-news-digest` | **Date**: 2026-11-01 | **Spec**: [`spec.md`](./spec.md) | **Jira**: [AGY-413](https://nicholas-ng.atlassian.net/browse/AGY-413)

**Input**: Feature specification from `/specs/AGY-413-daily-news-digest/spec.md`

## Summary

Deliver the **Conversational Daily News Digest** (`AGY-413-daily-news-digest`), completing step 2 of [ADR 009](../../docs/adr/009-restore-account-manager-model.md) (as amended 2026-11-01). The Account Manager (Atlas) infers the candidate's evolving career and industry interests by combining their baseline profile (`PhemeContextSource`) with their sanitized recent chat conversation history, delegates multi-angle neural source retrieval to Pheme (`Exa`-only retrieval under `ProviderCircuitBreaker` with a 5–10 min cooldown and no per-request retry), and curates a daily append-only feed of real source articles (5–6 primary picks mixing direct matches and adjacent career angles, plus up to 4 overflow picks) accompanied by a 1–2 sentence grounded Account Manager pick note—with **zero** rigid signal categories, badges, or synthetic numeric scores. The feed renders in a dedicated read-only **`Digest`** sidebar destination showing the recent 72-hour window above the fold with **"See more"** archive/overflow pagination, non-destructive split-screen prepend revalidation after chat refreshes, and a 1-click **"Discuss with Atlas"** split-screen chat handoff.

## Technical Context

**Language/Version**: TypeScript 5.8 (Node.js 22 runtime, ES2022 target)

**Primary Dependencies**:
- **Frontend**: React 19, Vite 6, Tailwind CSS v4, Framer Motion, Lucide React (`Newspaper`, `MessageSquare`, `ExternalLink`)
- **Backend & Orchestration**: Express (`server.ts`), `@langchain/langgraph` (`StateGraph` + `FirestoreSaver`), OpenCode Go completion runtime (`callLLMWithResponse`, `createPartnerChatModels`), Zod schema validation
- **Search & Retrieval**: `exa-js` (`searchWithExa`, Exa-only retrieval for Daily Digest), `ProviderCircuitBreaker` (5–10 min cooldown, no per-request retry), `assertPhemeQueryNoPII` (does not touch `GEMINI_GROUNDING_*` or `missionWorker.ts`)

**Storage**:
- Cloud Firestore (`firebase-admin`): `user_profiles/{uid}/daily_digests/{editionId}` (append-only digest editions), `user_profiles/{uid}` (baseline profile/searchBrief), `user_profiles/{uid}/messages` (chat transcript history), `user_profiles/{uid}/runs/lock_daily_digest` (distributed lease lock with 60s TTL and 10s contention polling via `lockDocId = 'lock_daily_digest'`; job-finder keeps `runs/lock` and its 30m TTL)

**Testing**:
- Vitest (`npm test`, unit & integration), Supertest (API route contracts), React Testing Library (DOM component tests), Playwright (`npm run test:e2e`), Promptfoo (`npm run eval:prompts`, wired to include `evals/daily-digest/promptfooconfig.yaml` with frozen Exa candidate fixtures)

**Target Platform**: Google Cloud Run (containerized Node 22 + static Vite SPA bundle)

**Project Type**: Full-stack web application (`src/client`, `src/server`, `src/shared`)

**Performance Goals**:
- Digest view cached load (`GET /api/market-intel/digest` when today's edition exists): `< 300ms` p95
- On-demand cold daily digest generation (brief inference + 3 parallel Exa queries + curation): `< 8s` p95
- "See more" cursor pagination: `< 250ms` p95 (reads persisted two-tier stream, zero LLM/Exa calls)
- "Discuss with Atlas" UI split-screen dock + chat handoff prime (`SC-004`): `< 100ms` client dock (`< 2s` end-to-end handoff budget)

**Constraints**:
- **Sole Completion Runtime**: All brief inference, curation/pick-note generation, and chat turns MUST execute exclusively on OpenCode Go (`OPENCODE_PRIMARY_MODEL` -> `OPENCODE_FALLBACK_MODEL`).
- **Exa-Only Retrieval & Cost Governance**: Daily Digest retrieval uses Exa exclusively (3 queries max per edition, `numResults: 5` per query, `<= 10` AGY-193 base tier cap) governed by `ProviderCircuitBreaker` (5–10 min cooldown, no per-request retry). On Exa failure or open circuit, serve persisted editions + `refreshWarning` (`FR-012`). Do not touch `GEMINI_GROUNDING_*` or `missionWorker.ts`. Chat-triggered refreshes capped at 5 per calendar day (`MAX_DAILY_DIGEST_REFRESHES = 5`).
- **URL Liveness (`SC-001`)**: Satisfied by Exa live index retrieval + `https?://` URL format validation (`z.string().url()`); `link_checker.ts` is reserved for ATS job postings only.
- **ADR 009 Compliance**: Zero category tags/enums, zero direct/adjacent UI badges, zero numeric relevance scores, and no manual refresh/filter toolbar on the read-only `Digest` view.
- **Security & Provenance Grounding**: Outbound search queries checked by `assertPhemeQueryNoPII`; all external article text sanitized via `sanitizeUntrustedWebText` (stripping closing XML tags) and wrapped in `<UNTRUSTED_EXTERNAL_WEB_CONTENT>` / `<untrusted_external_content>` tags (`FR-016`); `whyPicked` notes verified against `chatTurnIndex` + post-parser attribution regex guard (`FR-007`).

**Scale/Scope**: Single-user personal cloud deployment on GCP; ~9 new/updated server & client modules, 1 new REST endpoint (`GET /api/market-intel/digest`), 1 extended chat endpoint (`POST /api/onboarding/message/:threadId`), 1 new Atlas tool (`refresh_daily_digest`), and 1 new right-panel view (`DigestView`).

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle | Pre-Research Status | Post-Design Status | Verification Notes |
| --- | --- | --- | --- |
| **I. LangGraph Workflow Purity** | PASS | PASS | `AccountPartner` stores `article_context` and `job_context` in `OnboardingStateAnnotation` with explicit nullable reducers `(prev, next) => (next === undefined ? prev : next)` and mutual-exclusion clearing in `onboarding.ts`; no log/string-parsing routing hacks. |
| **II. LLM Engineering Rigor** | PASS | PASS | Strict Zod schemas (`DigestInterestBriefSchema`, `DigestCurationResponseSchema`, `DigestArticleItemSchema`, `ArticleContextPayloadSchema`); `sourceIndex` referencing prevents URL/headline confabulation; `chatTurnIndex` + regex attribution guard prevents fabricated chat history in `whyPicked`. |
| **III. Graceful Degradation & Resilience** | PASS | PASS | Exa-only retrieval protected by `ProviderCircuitBreaker` (5–10 min cooldown, no per-request retry); on Exa failure or open circuit, serves persisted editions + `refreshWarning` (`FR-012`); lock-contention polling (`500ms` up to `10s`) on `runs/lock_daily_digest`; `SC-001` URL liveness satisfied by Exa index retrieval + URL format validation (`link_checker` is for job postings only). |
| **IV. Continuous Refactoring & Decomposition** | PASS | PASS | Clean separation: `digestBrief.ts` (inference + retrieval + curation + delimiter sanitization), `digestService.ts` (Firestore two-tier feed lifecycle & pagination), `DigestView.tsx` + `DigestArticleCard.tsx` + `useDailyDigest.ts` (isolated client state/UI under 250 LOC per file). |
| **V. Continuous Validation (TDD)** | PASS | PASS | Unit, Supertest contract, integration, Promptfoo (`evals/daily-digest/` wired into `npm run eval:prompts` with frozen Exa candidate fixtures), and Playwright E2E (`e2e/dailyDigest.spec.ts`) gates defined. |
| **VI. State Management & Render Optimization** | PASS | PASS | `useDailyDigest` hook manages digest fetch/pagination locally inside `DigestView` and subscribes to `chatStore.digestRefreshVersion` for silent prepend revalidation; `chatStore` (`useSyncExternalStore`) handles 1-click `pendingHandoff` with zero global React Context churn. |
| **VII. Surgical Feature Branching** | PASS | PASS | Developing on dedicated branch `AGY-413-daily-news-digest`. |
| **VIII. Design System Adherence** | PASS | PASS | Follows `DESIGN.md` Azure Minimalist system (`Epilogue` font, `#2563eb` primary, high-contrast white/dark surfaces, Framer Motion transitions). |
| **IX. Phase Retrospective & Ticket Sync** | PASS | PASS | Retrospective blocks recorded in `tasks.md` at the end of each implementation phase and synced with JIRA tickets. |

## Project Structure

### Documentation (this feature)

```text
specs/AGY-413-daily-news-digest/
├── spec.md              # Feature specification (clarified & tightened)
├── plan.md              # This implementation plan
├── research.md          # Phase 0 research decisions & rationale
├── data-model.md        # Phase 1 Zod schemas, Firestore layout & state machine
├── dependency_chart.md  # Phase 1 ASCII project & runtime dependency charts
├── quickstart.md        # Phase 1 verification & local run guide
├── contracts/
│   └── digest-api.md    # REST API, Chat handoff, Atlas tool & UI contracts
└── checklists/
    └── requirements.md  # Spec quality validation checklist (16/16 passing)
```

### Source Code (repository root)

```text
src/
├── shared/
│   └── types.ts                                      # Add ArticleContextPayloadSchema, DigestArticleItemSchema, DigestFeedResponseSchema
├── server/
│   ├── agents/
│   │   ├── _agent-kit/
│   │   │   └── leaseLock.ts                          # Add optional lockDocId = 'lock' to acquireLeaseLock/releaseLeaseLock & fix doc comment (runs/lock)
│   │   ├── account-partner/
│   │   │   ├── AccountPartner.ts                     # Add article_context nullable reducer & <ACTIVE_ARTICLE_CONTEXT> injection in casualChatNode
│   │   │   └── tools.ts                              # Add refreshDailyDigest tool (resolving configurable.userId ?? configurable.thread_id)
│   │   └── market-pulse/
│   │       ├── types.ts                              # Export digest domain types & schemas
│   │       ├── digestBrief.ts                        # NEW: interpretDigestBrief, briefToDigestQueries, filterAndDedupeSources, curateDigestArticles, sanitizeUntrustedWebText
│   │       ├── digestBrief.test.ts                   # NEW: Unit tests for brief inference, acronym handling, URL canonicalization/filtering, turn-index curation grounding, XML delimiter sanitization
│   │       ├── digestService.ts                      # NEW: getOrCreateDailyDigest (with runs/lock_daily_digest polling), refreshDailyDigestForCandidate, two-tier stream flattening + cursor pagination
│   │       ├── digestService.test.ts                 # NEW: Integration/service tests for append-only feed, 7-day dedupe (articles + overflowArticles), Day-1 overflow, lock contention wait, localDate clamping, rate cap, Exa circuit fallback
│   │       └── phemeService.ts                       # Expose getDailyDigest & refreshDailyDigest on PhemeService facade
│   └── api/
│       ├── routes.market-intel.ts                    # Add GET /api/market-intel/digest endpoint
│       ├── routes.digest.test.ts                     # NEW: Supertest API contract tests for GET /api/market-intel/digest
│       └── onboarding.ts                             # Pass userId: uid in configurable; accept & validate mutually-exclusive articleContext in POST /api/onboarding/message/:threadId and GET /history/:threadId
├── client/
│   ├── components/
│   │   ├── AppShell.tsx                              # Add 'digest' ViewState, Sidebar NavItem ('Digest'), and handleDiscussArticleWithAtlas handoff
│   │   ├── ChatInterface.tsx                         # Pass pendingHandoff.articleContext to sendOnboardingMessageApi, increment digestRefreshVersion on turn completion, render article context pill
│   │   ├── views/
│   │   │   ├── InboxView.tsx                         # Trim legacy "and intelligent digest alerts" copy
│   │   │   ├── DigestView.tsx                        # NEW: Read-only unified digest feed, empty/clarify state, error banner, "See more" pagination
│   │   │   └── DigestView.test.tsx                   # NEW: Component tests for DigestView states, loading skeleton, refreshWarning banner, prepend revalidation & ADR-009 invariants
│   │   └── digest/
│   │       ├── DigestArticleCard.tsx                 # NEW: Source article card with Account Manager pick note & 1-click "Discuss with Atlas"
│   │       └── DigestArticleCard.test.tsx            # NEW: Component tests for DigestArticleCard & <2s split-screen handoff dock
│   ├── hooks/
│   │   └── useDailyDigest.ts                         # NEW: Hook for loading digest (with manually formatted YYYY-MM-DD localDate), cursor pagination ("See more"), and non-destructive prepend revalidation
│   ├── lib/
│   │   ├── ChatStore.ts                              # Extend pendingHandoff with articleContext?: ArticleContextPayload and add digestRefreshVersion counter
│   │   └── apiClient.ts                              # Add fetchDailyDigestApi (sending localDate) and extend sendOnboardingMessageApi with articleContext
│   └── types.ts                                      # Re-export ArticleContextPayload & Digest types for client components
package.json                                          # Wire eval:digest into npm run eval:prompts so SC-003 executes in the standard gate
evals/
└── daily-digest/
    ├── promptfooconfig.yaml                          # NEW: Promptfoo suite for SC-003 (>=80% explicit per-fixture brief & curation rubric + injection defense)
    ├── fixtures.ts                                   # NEW: Frozen Exa candidate source fixtures for deterministic curation evaluation
    └── provider.ts                                   # NEW: Production-parity provider calling interpretDigestBrief & curateDigestArticles
e2e/
└── dailyDigest.spec.ts                               # NEW: Playwright E2E test for Digest tab, unified stream, See more, and <2s Discuss with Atlas handoff
```

**Structure Decision**: Extends the existing full-stack modular structure (`src/shared`, `src/server/agents/market-pulse`, `src/server/agents/account-partner`, `src/server/api`, `src/client/components/views`) without introducing new top-level packages or background cron infrastructure.

## Complexity Tracking

No Constitution Check violations. Zero entries required.

# Complete Project Dependency Chart (AGY-295 — Feature 015: OpenCode Go LLM Provider)

> **Retroactive artifact**: generated 2026-10-27 after implementation completion (42/42 tasks),
> with Jira keys assigned retroactively for audit (Epic AGY-295 → Stories AGY-296–299 → Tasks AGY-300–341).
> All statuses reflect final state. Legend: `[X]` complete · `[P]` parallelizable · `[USn]` user story.

```text
=======================================================================================================================
       EPIC: AGY-295 — 015: Migrate Primary LLM Provider to OpenCode Go with Environment-Driven Model Configuration
=======================================================================================================================

[ Phase 1: Setup (Shared Infrastructure) — AGY-303 ] (Completed)
   [X] T001 [AGY-303]: Promote @langchain/openai@1.4.7 (pinned) + pdf-parse@2.4.5 to direct deps, remove @types/pdf-parse
          │              (package.json, package-lock.json)
          │
          ├──────────────────────────────────────┐
          ▼                                      ▼
[ Phase 2: Foundational (Blocking) — AGY-300/301/302/304/305/306/307/309 ] (Completed)
   [X] T002 [AGY-302] [P]: Failing tests — provider/model/threshold resolution & graceful fallback (src/server/config/env.test.ts)
   [X] T003 [AGY-300] [P]: Failing tests — OpenCode routing, headers, telemetry, fence-stripping, failover (src/server/lib/llm.test.ts)
          │
          ├─► [X] T004 [AGY-301]: Extend Zod env schema (LLM_PROVIDER, OPENCODE_*, RESUME_OCR_MIN_CHARS) (src/server/config/env.ts)
          │      └─► [X] T005 [AGY-304]: resolveLlmProviderConfig / getLlmProviderConfig + provider-aware getLlmModels
          │                           (src/server/config/models.ts)
          │
          ├─► [X] T006 [AGY-309] [P]: Vitest isolation defaults (LLM_PROVIDER=gemini, OPENCODE_API_KEY='') (vitest.setup.ts)
          │
          └─► [X] T007 [AGY-305]: AsyncLocalStorage session context + withLlmSession + llmSessionMiddleware (src/server/lib/llm.ts)
                 │
                 └─► [X] T008 [AGY-307]: openCodeFetch interceptor + AllowanceUsageRecord telemetry (src/server/lib/llm.ts)
                        │
                        └─► [X] T009 [AGY-306]: Dual-provider routing + SSE streaming + JSON mode + 4-tier failover
                                       (src/server/lib/llm.ts)  [satisfies T002 + T003]
                                       │
          ┌────────────────────────────┴─────────────────────────────┬─────────────────────────────┐
          ▼                                                          ▼                             ▼
[ Phase 3: User Story 1 — Conversational Onboarding via OpenCode Go (P1 🎯 MVP) — AGY-297 ] (Completed)
   [X] T010 [AGY-313] [P] [US1]: Provider-factory mocks + synthesis-tag guard assertions (AccountPartner.test.ts)
   [X] T011 [AGY-314] [P] [US1]: Provider-factory mocks (onboardingWorkflow.test.ts)
          │
          └─► [X] T012 [AGY-317] [US1]: createPartnerChatModels factory (functionCalling + content-JSON fallback)
                    │                   (src/server/lib/llm.ts)
                    └─► [X] T013 [AGY-315] [US1]: Wire AccountPartner.ts across 7 call sites + synthesis tags
                              │
                              ├─► [X] T014 [AGY-316] [US1]: Session-wrap onboarding routes (src/server/api/onboarding.ts)
                              │
                              ├─► [X] T015 [AGY-319] [US1]: /api/chat/partner → callLLM + session-wrap chat/workflow routes
                              │                   (src/server/api/routes.ts)
                              │
                              └─► [X] T016 [AGY-321] [US1]: Verify streaming, session caching (1,792/1,816 cached tokens
                                            live), <500ms failover — quickstart Scenario C
                                                  │
[ Phase 4: User Story 2 — Fast Local PDF Extraction + OCR Safety Net (P1) — AGY-298 ] (Completed)
   [X] T017 [AGY-320] [P] [US2]: Tests — local extraction, OCR threshold, malformed buffers, .docx rejection (resume.test.ts)
   [X] T018 [AGY-322] [P] [US2]: Tests — PDF-only file validation (useOnboardingUpload.test.tsx)
   [X] T019 [AGY-318] [P] [US2]: Tests — upload flow, 8-byte buffer, PENDING degradation (onboarding.test.ts)
          │
          └─► [X] T020 [AGY-324] [US2]: extractResumeText local-first pipeline + Gemini OCR fallback
                    │                   (src/server/api/lib/resume.ts)  [depends T005]
                    └─► [X] T021 [AGY-323] [US2]: Integrate into /upload & /replace-resume + PENDING contract
                                  │               (src/server/api/onboarding.ts)  [depends T014 + T020]
                                  ├─► [X] T022 [AGY-325] [P] [US2]: Client PDF-only validation (useOnboardingUpload.tsx)
                                  ├─► [X] T023 [AGY-326] [P] [US2]: Accept/label PDF-only (OnboardingModal.tsx)
                                  ├─► [X] T024 [AGY-327] [P] [US2]: Accept .pdf (ProfileEditor.tsx)
                                  ├─► [X] T025 [AGY-328] [US2]: E2E journey (PDF-only, PENDING contract, 90s budget)
                                  │               (e2e/onboarding.spec.ts)  [depends T021 + T022]
                                  └─► [X] T026 [AGY-329] [US2]: Verify quickstart Scenarios A & B
                                                  │
[ Phase 5: User Story 3 — High-Capacity Job Evaluation & Market Intelligence (P2) — AGY-296 ] (Completed)
   [X] T027 [AGY-332] [P] [US3]: Route tests for callLLM routing + /api/models provider response (routes.test.ts)
   [X] T028 [AGY-334] [P] [US3]: Playwright /api/models fixture → provider-configured shape (artemisSimulator.spec.ts)
          │
          ├─► [X] T029 [AGY-333] [US3]: /api/tailor/resume → callLLM + provider/groundingModel on /api/models
          │                   (src/server/api/routes.ts)  [depends T009 + T015]
          ├─► [X] T030 [AGY-331] [US3]: Primary + fallback models for batched JSON scoring (scoringEngine.ts)  [depends T005]
          ├─► [X] T031 [AGY-330] [P] [US3]: Session-wrap runJobDiscovery (jobFinderRunner.ts)  [depends T007]
          ├─► [X] T032 [AGY-338] [P] [US3]: Session-wrap runMarketPulseSweep (marketPulseRunner.ts)  [depends T007]
          └─► [X] T033 [AGY-337] [US3]: Verify US3 routing + googleSearch stays on Gemini (spec US3)
                       [fix: 5 vi.mock('../../lib/llm') factories extended with withLlmSession passthrough]
                                                  │
[ Phase 6: User Story 4 — Env Config, Observability & Governance (P3) — AGY-299 ] (Completed)
   [X] T034 [AGY-335] [P] [US4]: Document provider env contract (.env.example)  [depends T004 + T005]
   [X] T035 [AGY-339] [P] [US4]: cloudbuild --update-env-vars + CI LLM_PROVIDER=gemini (cloudbuild.yaml)
   [X] T036 [AGY-336] [P] [US4]: AGENTS.md hybrid-architecture governance rewrite, gemini-2.5 rule preserved (FR-008)
   [X] T037 [AGY-340] [P] [US4]: OpenCode secret + Cloud Run env docs (docs/deployment/gcp-cloud-run.md)
   [X] T038 [AGY-341] [US4]: Verify SC-003 env model swap (model-a → model-x live) + FR-007 telemetry  [depends T034]
                                                  │
[ Phase 7: Polish & Cross-Cutting Concerns — AGY-308/310/311/312 ] (Completed)
   [X] T039 [AGY-308] [P]: CHANGELOG [Unreleased] entry, Keep a Changelog format (CHANGELOG.md)
   [X] T040 [AGY-311] [P]: Telemetry secret-leakage audit (llm.ts, resume.ts) — no key/bearer in logs
   [X] T041 [AGY-312]: Full verification gate — lint clean · 1,249 unit · 16/16 E2E · 3/3 prompt evals (live)
   [X] T042 [AGY-310]: Phase retrospectives captured in tasks.md + pushed to Jira stories (Constitution IX)
          │
          ▼
=======================================================================================================================
                                      ▼ ALL PHASES COMPLETE (PHASES 1–7) · 42/42 TASKS ▼
              Gates: npm run lint ✅ · npm test 1,249 ✅ · npm run test:e2e 16/16 ✅ · eval:prompts 3/3 ✅
=======================================================================================================================
```

---

## Provider Routing & Data Flow (ASCII)

```text
[ Inbound LLM call (callLLM / createPartnerChatModels) ]
          │
          ▼
[ Provider resolution — getLlmProviderConfig() (src/server/config/models.ts) ]
   ├── LLM_PROVIDER=gemini OR OPENCODE_* missing ──► Gemini mode (+ one-time config notice)
   └── OPENCODE_API_KEY + OPENCODE_PRIMARY_MODEL ──► OpenCode mode
          │
          ▼
[ Routing rules — resolveTargetChain() (src/server/lib/llm.ts) ]
   ├── tools: googleSearch  ──────────────────► Gemini (grounding)  [FR-005]
   ├── multimodal inlineData (OCR) ───────────► Gemini (backup models, thinking MINIMAL)
   └── standard text / JSON / SSE ────────────► OpenCode Go chain:
          │
          ├── 1. OPENCODE_PRIMARY_MODEL  ──► 2. OPENCODE_FALLBACK_MODEL   (200ms reset backoff)
          │          │
          │          └─► 3. GEMINI_PRIMARY_MODEL ──► 4. GEMINI_FALLBACK_MODEL   (last resort)
          │
          ├── Headers: Authorization · User-Agent: atlas-agent/1.2.0 · x-opencode-session: ses_<threadId|bg_<candidateId>
          ├── Streaming: SSE data: frames → onChunk (detectRepetition guard)
          ├── Structured: response_format json_object · max_tokens 4096 · sanitizeJsonOutput fence strip
          └── Telemetry: [LLM Telemetry] {provider, model, sessionId, latencyMs, cached/uncached tokens, allowance headers}
                    │
                    ▼
[ Resume upload path (two-tier, FR-004) ]
   ├── Digital PDF ──► pdf-parse (PDFParse v2.4.5) <1s, 0 LLM calls ──► text ≥ RESUME_OCR_MIN_CHARS (150) ──► ingest
   ├── Scanned/low-text/parse error ──► Gemini multimodal OCR (thinkingBudget 0) ──► ingest
   └── Both tiers fail ──► PENDING profile + extraction_warning (manual-entry chat fallback)
```

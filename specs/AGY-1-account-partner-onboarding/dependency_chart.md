# Complete Project Dependency Chart (AGY-1)

```text
[ Phase 0: TDD & API Contracts ] (Completed)
   AGY-4: Initialize LangGraph orchestrator [Gemini 3.1 Pro]
   AGY-7: Define State schema [Gemini 3.1 Pro]
   AGY-19: Vitest unit tests for workflow [Gemini 3.1 Pro]
   AGY-5: POST /upload endpoint [Gemini 3.1 Pro]
   AGY-6: GET /stream/:threadId endpoint [Gemini 3.1 Pro]
   AGY-13: POST /message/:threadId endpoint [Gemini 3.1 Pro]

[ Phase 1: Shared UI Infrastructure ] (Completed)
   AGY-2: OnboardingModal (Base) [Gemini 3.1 Pro]
   AGY-3: LoadingAnimation (Base) [Gemini 3.1 Pro]
   AGY-48: LoginScreen [Gemini 3.5 Flash]
   AGY-49: Azure Minimalist design system (Global) [Gemini 3.5 Flash]

[ Phase 2: Resume Upload & Extraction MVP ] (Completed)
   AGY-8: ProfileCanvas UI [Gemini 3.1 Pro]
   AGY-10: `ingestResume` LangGraph Node [Gemini 3.1 Pro]
      │
      └─► AGY-62: Direct Gemini Multimodal extraction [Claude Sonnet 4.6 (Thinking)]
             │
             ├─► AGY-53: Fix legacy pdf-parse [Claude Sonnet 4.6 (Thinking)]
             └─► AGY-54: Fix frontend/backend thread_id contract [Claude Sonnet 4.6 (Thinking)]

[ Phase 2.5 & 2.6: Hardening & Testing ] (Completed)
   AGY-22, AGY-23: API Boundary & E2E Journey tests [Gemini 3.1 Pro]
   AGY-30, AGY-31: JSON parsing robustness & Adversarial tests [Claude Sonnet 4.6 (Thinking)]
   AGY-55, AGY-56: E2E timeouts & Video recording [Claude Sonnet 4.6 (Thinking)]
   AGY-39, AGY-40: Architectural gaps & MIME type checks [Gemini 3.1 Pro / Flash]

[ Phase 4: Final Profile Synthesis ] (Completed - Fast-tracked)
   AGY-35: `finalizeProfile` Node [Gemini 3.1 Pro]
   AGY-17: Firestore Persistence [Gemini 3.5 Flash]
   AGY-36: Vitest coverage [Claude Sonnet 4.6 (Thinking)]

[ Phase 3: Meet & Greet Backend/API ] (Completed)
   [x] AGY-21, AGY-24, AGY-28: Mock data clear & Logging setup [Gemini 3.5 Flash]
   [x] AGY-25: E2E Journey test [Claude Sonnet 4.6 (Thinking)]
   [x] AGY-63: Vitest unit tests for meetAndGreet [Claude Sonnet 4.6 (Thinking)]
      │
      └─► [x] AGY-14: LangGraph `meetAndGreet` Node [Claude Sonnet 4.6 (Thinking)]
            │
            ├─► [x] AGY-15: GET /stream API endpoint [Gemini 3.5 Flash]
            ├─► [x] AGY-16: POST /message API endpoint [Gemini 3.1 Pro]
            ├─► [x] AGY-26: LLM Model Fallback Routing [Gemini 3.1 Pro (High)]
            ├─► [x] AGY-73: Refactor LLM config to use environment variables [Gemini 3.5 Flash]
            └─► [x] AGY-27: `detectRepetition` Loop Guard [Gemini 3.1 Pro (High)]

[ Phase 3: Meet & Greet Frontend ] (Completed)
   (Depends on Backend APIs AGY-15 & AGY-16)
   [x] AGY-12: ChatInterface.tsx UI [Gemini 3.1 Pro (High)]
      │
      └─► [x] AGY-38: Chat Stream Recovery UI [Gemini 3.1 Pro (High)]

[ Phase 5: Profile Editor Additions ] (Completed)
   [x] AGY-32: Profile Editor Tab [Gemini 3.1 Pro]
   [x] AGY-33: Chat Session Lock Mechanism [Claude Sonnet 4.6 (Thinking)]
   [x] AGY-34: Save Logic & State Sync [Gemini 3.1 Pro]
   [x] AGY-57: SearchBriefMatrix UI [Gemini 3.5 Flash]
   [x] AGY-58: Vitest UI Unit Tests [Gemini 3.1 Pro (High)]
   [x] AGY-65: Extract candidate name and render in ProfileView [Gemini 3.1 Pro (High)]

[ Phase 6: Polish ] (Completed)
   [x] AGY-41: LoadingAnimation async states [Gemini 3.5 Flash]
   [x] AGY-20: Isolate Ephemeral State from Global Context [Gemini 3.1 Pro (High)]
   [x] AGY-29: Final UX Polish & Design System Alignment [Gemini 3.1 Pro (High)]
   [x] AGY-64: Enable strict TypeScript mode [Gemini 3.1 Pro (High)]

========================================================================
                          ▼ WE ARE HERE ▼
========================================================================

[ Phase 7: Resume Storage & Replacement ] (Completed)
   [x] AGY-66: Set up Firebase Storage & security rules [Gemini 3.1 Pro (High)]
      │
      ├─► [x] AGY-67: Update `POST /upload` for Firebase Storage [Gemini 3.1 Pro (High)]
      │
      └─► [x] AGY-68: Create `updateResume` LangGraph node [Gemini 3.1 Pro (High)]
             │
             ├─► [x] AGY-69: Implement `POST /replace-resume` endpoint [Gemini 3.1 Pro (High)]
             │      │
             │      └─► [x] AGY-70: Update `ProfileEditor.tsx` UI [Gemini 3.1 Pro (High)]
             │
             ├─► [x] AGY-71: Supertest API tests for `/replace-resume` [Gemini 3.1 Pro (High)]
             │
             └─► [x] AGY-72: Playwright E2E tests for Resume Replacement flow [Gemini 3.1 Pro (High)]

========================================================================
                          ▼ WE ARE HERE ▼
========================================================================

[ Phase 8 / 11: Durable History & Hydration (Firestore Message Log) ] (Completed)
   [x] AGY-91: Create Firestore messages subcollection helper methods [Gemini 3.5 Flash (High)]
      │
      └─► [x] AGY-92: Update Express API endpoints (/history, /message, /stream) to use Firestore [Gemini 3.5 Flash (High)]
             │
             ├─► [x] AGY-93: Add isHistoryLoading state to AppShell [Gemini 3.5 Flash (High)]
             │      │
             │      └─► [x] AGY-94: Update ChatInterface auto-greeting logic [Gemini 3.5 Flash (High)]
             │
             └─► [x] AGY-95: Unit & Integration Tests for Firestore message history [Gemini 3.5 Flash (High)]

========================================================================
                          ▼ WE ARE HERE ▼
========================================================================

[ Phase 12: Architecture & Spec Alignment ] (Completed)
   [x] AGY-96: Remove Firestore LLM configs & enforce env var alignment [Gemini 3.5 Flash (High)]

========================================================================
                          ▼ ALL PHASES COMPLETED ▼
========================================================================
```


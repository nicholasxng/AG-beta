# Complete Project Dependency Chart (AGY-97)

```text
[ Phase 1: Setup & Foundational ] (Complete)
   [x] AGY-105: Setup background cron dispatcher [Gemini 3.5 Flash]
      │
      ├─► [x] AGY-106: Implement token-aware semantic pruning [Claude Sonnet 4.6]
      ├─► [x] AGY-107: Define MemoryEntry schema using Zod [Gemini 3.5 Flash]
      └─► [x] AGY-112: Implement Firestore Security Rules for Memory Graph [Claude Sonnet 4.6]
             │
             ▼
[ Phase 2: User Story 1 (AGY-98) ] (Complete)
   [x] AGY-100: Create integration test for memory extraction flow [Claude Sonnet 4.6]
      │
      ├─► [x] AGY-101: Update onboarding.ts to trigger async extraction [Gemini 3.5 Flash]
      └─► [x] AGY-102: Implement semantic merge LLM call with timestamp lock [Claude Sonnet 4.6]
             │
             ▼
[ Phase 3: User Story 2 (AGY-99) ] (Complete)
   [x] AGY-103: Create integration test for context hydration [Claude Sonnet 4.6]
      │
      └─► [x] AGY-104: Read Memory Graph and hydrate system prompt [Gemini 3.1 Pro]
             │
             ▼
[ Phase 4: Polish ] (Complete)
   [x] AGY-108: Run quickstart.md validation [Gemini 3.5 Flash]
   [x] AGY-109: Verify OCC retry mechanism [Claude Sonnet 4.6]
```

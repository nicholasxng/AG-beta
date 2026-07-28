# Complete Project Dependency Chart (AGY-97)

```text
[ Phase 1: Setup & Foundational ] (Pending)
   [ ] AGY-105: Setup background cron dispatcher [Gemini 3.5 Flash]
      │
      ├─► [ ] AGY-106: Implement token-aware semantic pruning [Claude Sonnet 4.6]
      ├─► [ ] AGY-107: Define MemoryEntry schema using Zod [Gemini 3.5 Flash]
      └─► [ ] AGY-112: Implement Firestore Security Rules for Memory Graph [Claude Sonnet 4.6]
             │
             ▼
[ Phase 2: User Story 1 (AGY-98) ] (Pending)
   [ ] AGY-100: Create integration test for memory extraction flow [Claude Sonnet 4.6]
      │
      ├─► [ ] AGY-101: Update onboarding.ts to trigger async extraction [Gemini 3.5 Flash]
      └─► [ ] AGY-102: Implement semantic merge LLM call with timestamp lock [Claude Sonnet 4.6]
             │
             ▼
[ Phase 3: User Story 2 (AGY-99) ] (Pending)
   [ ] AGY-103: Create integration test for context hydration [Claude Sonnet 4.6]
      │
      └─► [ ] AGY-104: Read Memory Graph and hydrate system prompt [Gemini 3.1 Pro]
             │
             ▼
[ Phase 4: Polish ] (Pending)
   [ ] AGY-108: Run quickstart.md validation [Gemini 3.5 Flash]
   [ ] AGY-109: Verify OCC retry mechanism [Claude Sonnet 4.6]
```

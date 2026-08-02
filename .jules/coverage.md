## 2025-03-04 - API Mocking and Scope Boundaries

**Learning:** Testing API routes using deep mocks with `supertest` across multiple module layers (like LangGraph and Gemini APIs) can lead to highly complex mocked state and fragile tests. Additionally, the AGENTS.md doc specifically limits test generation scope, delegating certain boundaries to the core engineering team.
**Action:** Respect ownership boundaries explicitly laid out in the project documentation. When working on tests, stick to the allowed areas (e.g. React components, utility functions, edge-case branches) and avoid attempting to unilaterally mock or rewrite tests for core AI/LangGraph integration code paths unless instructed otherwise.

## 2025-03-04 - Vitest `afterEach` missing from imports

**Learning:** Vitest's `afterEach` must be explicitly imported when used in testing files, as missing it causes the linter (`tsc --noEmit`) to fail with `Cannot find name 'afterEach'`.
**Action:** Always import `afterEach` from `vitest` alongside `describe`, `it`, `expect`, `vi`, and `beforeEach` when writing or updating test files.

## 2026-08-02 - memoryService.add coverage
**Learning:** `MemoryService.add` had a failing test (`should fail open on 500 Internal Server Error`) due to timing out because it would unexpectedly try to use the catch block to retry the HTTP 500.
**Action:** Changed to `logger.error` and `return;` on non-200 non-429 responses, ensuring that the 500 code path correctly "fails open" (does not throw) without triggering the 429 exponential backoff retry loop.

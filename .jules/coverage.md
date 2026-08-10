## 2025-03-04 - API Mocking and Scope Boundaries

**Learning:** Testing API routes using deep mocks with `supertest` across multiple module layers (like LangGraph and Gemini APIs) can lead to highly complex mocked state and fragile tests. Additionally, the AGENTS.md doc specifically limits test generation scope, delegating certain boundaries to the core engineering team.
**Action:** Respect ownership boundaries explicitly laid out in the project documentation. When working on tests, stick to the allowed areas (e.g. React components, utility functions, edge-case branches) and avoid attempting to unilaterally mock or rewrite tests for core AI/LangGraph integration code paths unless instructed otherwise.

## 2025-03-04 - Vitest `afterEach` missing from imports

**Learning:** Vitest's `afterEach` must be explicitly imported when used in testing files, as missing it causes the linter (`tsc --noEmit`) to fail with `Cannot find name 'afterEach'`.
**Action:** Always import `afterEach` from `vitest` alongside `describe`, `it`, `expect`, `vi`, and `beforeEach` when writing or updating test files.
## 2025-03-04 - Vitest Async Testing Flakiness Risk

**Learning:** Using arbitrary `setTimeout(..., 50)` delays to wait for detached async event listeners inside tests introduces flakiness, especially under heavy load in CI environments. This violates the philosophy that "flaky tests are worse than no tests."
**Action:** Avoid hardcoded delays. Use deterministic promise tracking, mock synchronization, or Vitest's fake timers/flush promises capabilities (where appropriate and safe) when testing asynchronous event handlers.

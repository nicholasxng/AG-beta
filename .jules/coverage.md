## 2025-03-04 - API Mocking and Scope Boundaries

**Learning:** Testing API routes using deep mocks with `supertest` across multiple module layers (like LangGraph and Gemini APIs) can lead to highly complex mocked state and fragile tests. Additionally, the AGENTS.md doc specifically limits test generation scope, delegating certain boundaries to the core engineering team.
**Action:** Respect ownership boundaries explicitly laid out in the project documentation. When working on tests, stick to the allowed areas (e.g. React components, utility functions, edge-case branches) and avoid attempting to unilaterally mock or rewrite tests for core AI/LangGraph integration code paths unless instructed otherwise.

## 2025-03-04 - Vitest `afterEach` missing from imports

**Learning:** Vitest's `afterEach` must be explicitly imported when used in testing files, as missing it causes the linter (`tsc --noEmit`) to fail with `Cannot find name 'afterEach'`.
**Action:** Always import `afterEach` from `vitest` alongside `describe`, `it`, `expect`, `vi`, and `beforeEach` when writing or updating test files.

## 2025-03-04 - Promise Rejection Handling in Async Loops

**Learning:** When testing retry logic with `vi.useFakeTimers()` inside an async loop that uses `setTimeout` via `await new Promise`, failing to sufficiently advance the timers can cause the loop to stall and the test to time out. The original test in `memoryService.test.ts` for "should fail open on 500" was stalling because the `add` method on failure enters an exponential backoff retry loop (it catches 500 and increments attempts unless attempt reaches maxRetries - 1). It was waiting for timers that were never advanced by the test.
**Action:** When using `useFakeTimers()` with a function that performs internal retries, always ensure you use `vi.advanceTimersByTimeAsync()` to jump ahead in time sufficiently to allow the retry loop to exhaust its retries and actually complete the operation/throw the final error.

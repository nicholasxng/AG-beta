
## 2025-03-04 - API Mocking and Scope Boundaries
**Learning:** Testing API routes using deep mocks with `supertest` across multiple module layers (like LangGraph and Gemini APIs) can lead to highly complex mocked state and fragile tests. Additionally, the AGENTS.md doc specifically limits test generation scope, delegating certain boundaries to the core engineering team.
**Action:** Respect ownership boundaries explicitly laid out in the project documentation. When working on tests, stick to the allowed areas (e.g. React components, utility functions, edge-case branches) and avoid attempting to unilaterally mock or rewrite tests for core AI/LangGraph integration code paths unless instructed otherwise.

## 2025-03-04 - Mocking inner functions with vi.mock
**Learning:** When using `vi.mock` to mock an inner function (like `extractResumeWithGemini`), you cannot simply spy on it with `vi.mocked` later if it was imported differently inside the application logic. The best approach is to mock at the module level right at the top (`vi.mock('../lib/llm')`) and adjust test logic to accommodate the default mocked behavior, or override it by supplying failure logic that triggers alternative paths (e.g. mocking `global.fetch`).
**Action:** Ensure module-level mocks define their default behavior correctly, and leverage external dependency failure (like `global.fetch` returning a 404 or 500 error) to test error paths rather than relying on brittle `vi.mocked().mockResolvedValueOnce()` calls that might not bind correctly to the execution context.

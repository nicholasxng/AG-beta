# Testing Strategy

## Philosophy: CI/CD Quality Gates

The goal is not line coverage — it is **confidence**. A passing test suite means the code is production-ready. Every test must prove a real production invariant holds, not just that a line was executed.

Write fewer, stronger tests. A test that simulates a real user journey across an API boundary is worth ten unit tests that mock the same call in isolation.

### How the skills connect

- **`test-driven-development`** is the *execution mechanism* for this philosophy. Writing a failing test first forces you to name the contract before writing the implementation — that is what makes the gate meaningful. Every new logic, node, or route activates this skill automatically (see the Skill Activation Map in `AGENTS.md`).
- **`doubt-driven-development`** is the *verification posture* for high-stakes decisions — routing logic, state schema choices, and anything irreversible. TDD's RED step (a failing test that disproves your assumption) *is* the doubt step for behavioral claims; for architectural claims, the full doubt cycle applies.

## Test Type Ownership

| Type | Tool | Owner | Purpose |
|---|---|---|---|
| E2E user journeys | Playwright | Core engineer (Antigravity/User) | Prove complete flows work end-to-end in a real browser |
| API boundary contracts | Supertest | Core engineer | Prove Express route input/output contracts don't regress |
| Orchestration integration | Vitest (integration) | Core engineer | Prove stateful multi-turn agent workflows behave correctly across turns |
| Component DOM | React Testing Library | Jules Coverage agent | Prove UI components render and respond to events correctly |
| Unit (utilities, parsers) | Vitest | Jules Coverage agent | Prove isolated logic is correct |

**Core engineer owns every test that crosses a system boundary or spans multiple turns of state.** The Jules Coverage agent sweeps up isolated unit and component tests. Jules must NOT unilaterally mock core AI workflows without review.

## Mandatory Test Gates Before PR

- **Continuous Validation**: Directly after modifying logic or creating a new test, execute the test locally (`npx vitest run ...`) to verify the behavior immediately. All code changes must pass tests before completing a task.
- **Full-Stack Execution**: Always ensure development commands (`npm run dev`/`npm run build`) are respected, and Express correctly proxies requests to backend routes.
- **Pre-PR Suite**: Every PR must pass:
  1. `npm test` — full Vitest suite, zero failures
  2. `npm run lint` — zero TypeScript errors (`tsc --noEmit`)
  3. `npm run test:e2e` — Playwright E2E suite, all journeys green

No PR ships with a failing gate. No exceptions.

## QA Division Brief Design

When deploying a parallel QA Test Division pre-PR, the brief MUST include:

- **Stateful multi-turn scenario**: "Send two messages on the same thread. Does the second response reflect the first?" — not just single-invocation correctness.
- **Read-path verification**: Explicitly verify that data written in one step is correctly read back in the next. Write-path correctness alone is insufficient.
- **Boundary probes**: What happens on empty input, expired tokens, and network timeouts?
- **Hard termination constraint**: Each subagent returns a maximum of 3 prioritized findings and a `CERTIFIED` / `REJECTED` verdict. No open-ended analysis.

100% line coverage is not a gate. A green test suite that proves the above is.

## Anti-Patterns (Learned the Hard Way)

- **Do not let 100% unit coverage create false confidence.** If the mocks don't validate exact call paths, orphaned read-paths will pass unit tests and fail in production.
- **Do not scope QA only to HTTP error codes and OCC logic.** Stateful multi-turn bugs are the most common failure mode in this codebase.
- **Do not scope tests to write-path logic only.** Always verify the read-path explicitly.

# Testing Strategy

## Philosophy: CI/CD Quality Gates

The goal is not line coverage — it is **confidence**. A passing test suite means the code is production-ready. Every test must prove a real production invariant holds, not just that a line was executed.

Write fewer, stronger tests. A test that simulates a real user journey across an API boundary is worth ten unit tests that mock the same call in isolation.

### How the skills connect

- **`test-driven-development`** is the *execution mechanism* for this philosophy. Writing a failing test first forces you to name the contract before writing the implementation — that is what makes the gate meaningful. Every new logic, node, or route activates this skill automatically (see the Skill Activation Map in `AGENTS.md`). *(OpenCode fallback: write the failing test first — RED→GREEN→REFACTOR — per §Philosophy above).*
- **`doubt-driven-development`** is the *verification posture* for high-stakes decisions — routing logic, state schema choices, and anything irreversible. TDD's RED step (a failing test that disproves your assumption) *is* the doubt step for behavioral claims; for architectural claims, the full doubt cycle applies. *(OpenCode fallback: run a 5-step adversarial fresh-context review — CLAIM → EXTRACT → DOUBT → RECONCILE → STOP — biased to disprove, stopping after 3 cycles or trivial findings).*

## Test Type Ownership

| Type | Tool | Owner | Purpose |
|---|---|---|---|
| E2E user journeys | Playwright | Core engineer (Antigravity/User) | Prove complete flows work end-to-end in a real browser |
| API boundary contracts | Supertest | Core engineer | Prove Express route input/output contracts don't regress |
| Orchestration integration | Vitest (integration) | Core engineer | Prove stateful multi-turn agent workflows behave correctly across turns |
| Component DOM | React Testing Library | Jules Coverage agent | Prove UI components render and respond to events correctly |
| Unit (utilities, parsers) | Vitest | Jules Coverage agent | Prove isolated logic is correct |
| LLM prompt evals | Promptfoo | Core engineer / AI Engineer | Prove prompt contracts, JSON schema compliance, transferable reasoning, and prompt injection defense |

**Core engineer owns every test that crosses a system boundary, spans multiple turns of state, or evaluates LLM prompts.** The Jules Coverage agent sweeps up isolated unit and component tests. Jules must NOT unilaterally mock core AI workflows without review.

## Mandatory Test Gates Before PR

- **Continuous Validation**: Directly after modifying logic or creating a new test, execute the test locally (`npx vitest run ...`) to verify the behavior immediately. All code changes must pass tests before completing a task.
- **Full-Stack Execution**: Always ensure development commands (`npm run dev`/`npm run build`) are respected, and Express correctly proxies requests to backend routes.
- **Pre-PR Local Verification Suite**: Before opening a PR or declaring a phase complete, engineers and agents must verify:
  1. `npm test` — full Vitest suite, zero failures
  2. `npm run lint` — zero TypeScript errors (`tsc --noEmit`)
  3. `npm run test:e2e` — Playwright E2E suite, all journeys green (for UI/navigation changes)
  4. `npm run eval:prompts` — full Promptfoo suite, 100% passing assertions (local gate mandatory whenever touching `src/server/agents/**/prompts.ts`, `src/server/agents/market-pulse/{digestInterpret,digestCuration,prompts}.ts`, `evals/`, `src/server/lib/llm.ts`, or `src/server/config/models.ts`)

No PR ships with a failing local or remote gate.

## LLM Prompt Evaluation & Calibration (Promptfoo)

Unit tests in Vitest mock LLM calls to verify state graph routing, tool invocation, and checkpointer persistence without burning tokens. **Promptfoo provides the complementary empirical verification layer against live OpenCode Go models via `callLLM()`**:

```text
[ Vitest: Mocked LLM ] ──► Verifies state transitions, interrupts, and tool routing
[ Playwright: E2E ]    ──► Verifies real browser rendering, Kanban DnD, and chat UI
[ Promptfoo: Evals ]   ──► Verifies prompt schema conformance, domain reasoning, and security
```

### Key Evaluation Principles
1. **Production Pipeline Parity**: Never evaluate prompts through raw API calls or disconnected text copies. Evaluation providers must import source prompt constants directly (preventing prompt drift) and route through `callLLM()` with `responseMimeType: 'application/json'`, `RecruitingResponseSchema`, auto-token caps, and Zod validation.
2. **Deterministic Assertions First**: Favor fast, zero-cost deterministic assertions (`is-json`, score boundary ranges, field checks, adversarial regexes) over model-graded rubrics for everyday regression tests.
3. **Adversarial & Edge Testing**: Every production prompt suite must test at least three distinct dimensions: the happy path, a non-traditional career pivot (verifying transferable competencies), and an adversarial prompt injection attempt (verifying security boundaries).
4. **Resilience & Failover**: Tests must run with sequential concurrency (`-j 1`) to preserve API quotas, and the production LLM layer must automatically fail over to secondary models on `503 UNAVAILABLE` and `429` rate limits.


## Automated CI/CD Quality Gates (GitHub Actions & Cloud Build)

While engineers and AI agents enforce the **Shift-Left** local pre-PR suite above, our remote continuous integration pipelines act as an independent, non-self-reported verification layer running on pristine runner environments:

```text
[ Local Agent / Workspace ] ──► [ GitHub Actions Presubmit ] ──► [ Cloud Build Deployment ]
  • npm test                      • Gitleaks Secret Scan          • Step 0: Lint & Test Gate
  • npm run lint                  • tsc --noEmit                  • Steps 1-4: Docker & Deploy
  • npm run test:e2e              • Vitest (Coverage >= 80%)      • Step 5: GET /api/health Probe
  • reality-checker certify       • npm run build (Vite+esbuild)
```

### 1. GitHub Actions Presubmit (`.github/workflows/pr-checks.yml`)
Every push to `main` and all pull requests execute a 15-minute gated runner:
1. **Secret Scanning (`gitleaks-action`)**: Scans git commit history for exposed API keys or un-allowlisted credentials. Allowlist exceptions for mock keys (`test-key`, `mock-api-key`) and test fixtures are managed in `.gitleaks.toml`.
2. **Type Checking & Linting (`npm run lint`)**: Executes `tsc --noEmit` to verify type safety across client and server.
3. **Vitest Test Suite & Coverage Thresholds (`npm run test:coverage`)**: Executes all test suites and asserts strict coverage minimums configured in `vite.config.ts`:
   - **Line Coverage**: $\ge 80\%$
   - **Statement Coverage**: $\ge 80\%$
   - **Function Coverage**: $\ge 75\%$
   - **Branch Coverage**: $\ge 65\%$
   Failure to meet any threshold halts the pipeline with exit code 1.
4. **Clean Production Bundle Verification (`npm run build`)**: Executes `vite build` and `esbuild server.ts` to guarantee that asset resolution, Tailwind v4 compilation, and Node bundle generation succeed without local disk dependencies.
5. **Sticky PR Telemetry**: Automatically comments on the active PR with an updated, sticky summary of check results, execution times, and granular coverage scores.

### 2. Cloud Build Post-Deployment Verification (`cloudbuild.yaml`)
Continuous deployment to Google Cloud Run enforces automated health verification before declaring release success:
- **Pre-Deploy Test Gate (Step 0)**: Executes `npm test` and `npm run lint` in a `node:22-alpine` container. Failing tests immediately abort image compilation.
- **Post-Deploy Smoke Probe (Step 5)**: Following `gcloud run deploy`, executes an automated curl probe against the live production endpoint:
  ```bash
  curl -f -s -S --max-time 10 --retry 3 --retry-delay 2 --retry-connrefused https://atlas.nicholasng.me/api/health || exit 1
  ```
  If the new container crashes on startup or fails to respond with `{"status":"ok"}`, Cloud Build fails the deployment step.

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

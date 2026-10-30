# Dead Code & YAGNI Remediation — Execution Ledger

**Started:** 2026-10-29
**Source audits:** three read-only passes (code-reviewer, software-architect, multi-agent-systems-architect).
**This file is the durable memory for the job.** If a session is lost or compacted, resume from here.

---

## Baseline

| Metric | Value |
|---|---|
| TS/TSX files | 479 |
| TS/TSX LOC | 67,848 |
| In-scope client/shared/scripts LOC | 29,612 |
| Verified unreachable (client/shared/scripts) | ~2,850 LOC (9.5%) |
| Verified unreachable (server/orchestration) | ~400 LOC |
| Lint gate | **`tsc --noEmit --noUnusedLocals --noUnusedParameters`** (flipped in 2b). ESLint loadable; 105 errors remain, not yet in CI. |
| Deploy model | every commit to `main` deploys to GCP |

---

## Lane status

| # | Branch | Scope | Model | Variant | Status | PR | Merge |
|---|---|---|---|---|---|---|---|
| 0 | `chore/lint-gate` | Repair ESLint gate; add non-blocking strict script | `deepseek-v4.1-flash` | `#low` | **merged** `ddfa72e` | #216 | ✅ |
| 1 | `chore/dead-code-client` | Delete 22 unreachable files; dead exports, types, wasted computations; retire glow pilots 2&3 | flash | `#low` | **merged** `d7295dc` | #217 | ✅ |
| 2 | `chore/dead-code-server` | Scheduler + PHEME config, `createAgentRunner`, 2 dead routes, dead channel, sentinel, env flags | flash | `#low` | **merged** `4f5b5e0` | #218 | ✅ |
| 2b | `chore/unused-idents` | 166 unused identifiers across 79 files; `lint` flipped to strict | flash | `#low` | **PR open** | — | pending |
| 3a | `fix/onboarding-dismiss` | Onboarding had no exit on welcome/intent; add skip affordance | flash | `#high` | **PR open** | — | pending |
| 3b | `fix/chat-dedupe-md5` | Repeated identical turns silently dropped from Mem0 | flash | `#high` | **PR open** | — | pending |
| 4 | `refactor/legacy-workflow-removal` | 5 unused workflow hooks, legacy graph, WorkflowService, 2 routes, 3 API fns | **`deepseek-v4-pro`** | `#high` | **PR open** | — | pending |
| 5 | `fix/chat-dedupe-md5` | Repeated identical turns silently dropped from Mem0 | flash | `#high` | queued | — | — |

---

## Corrections to the source audits

Recorded so these do not re-enter the plan later.

1. **`lib/link_checker.ts` is NOT dead.** Only `isLinkTrulyActive` (~50 LOC) is dead. The module has four live importers: `job-finder/jobFinderRunner.ts:25`, `job-finder/adapters/googleSearchProvider.ts:5`, `job-finder/adapters/exaAdapter.ts:5`, `market-pulse/distillationService.ts:15`. The architecture audit's ~580 LOC estimate is withdrawn.
2. **`/api/chat` does not double-run `casualChat`.** `interruptBefore` parks *before* the node, so `invoke()` executes zero nodes and `invoke(null)` is the only execution. One call per request. Not a bug.
3. **The legacy workflow actions are dead, but the provider is mounted.** `App.tsx:4` mounts `WorkflowStateProvider`; `AppShell.tsx:88` reads `WorkflowStateContext`. No component invokes `assessSpecificJob` / `generateResume` / `prepApplication`. Lane 4 must unwind the provider, not just delete the class.
4. **`DossierDrawer` is confirmed dead, justified by ADR.** Spec'd as AGY-204 T035, then explicitly excised by `docs/adr/008` when market intel moved to a dedicated view. Replacement exists.

---

## Open decisions (block Lane 1)

| # | Decision | Owner | Status |
|---|---|---|---|
| D1 | `Recruiters.tsx` cluster (652 LOC) — `docs/designs/glow-pilots.md` still targets it. Delete + retire pilots 2&3, or wire the screen? | user | **resolved: delete + retire** |
| D2 | `__MOCK_ONBOARDING_SKIP__` — 6 guard sites, zero producers in repo. | user | **resolved: deleted** |
| D3 | `/api/market-intel/distill` — second distillation surface. | user | **resolved: removed** (note: `e2e/marketIntel.spec.ts` called it; that test was removed with it. `distillContent` stays live via `phemeService.distillInChatContent`) |
| D4 | `OnboardingModal` `onClose` — intent: dismissable modal, or permanently blocking? | user | **open** |

---

## Verified evidence (do not re-litigate)

- **Zombie files, zero production importers:** `DossierDrawer` (625), `SearchBriefPane` (316), `Recruiters` (203), `Dashboard` (185), `SourcingEngine` (164), `MissingInfoCard` (127), `CompanyDeepDive` (102), `layout/Sidebar` (96), `layout/MobileNav` (89), `dashboard/JourneyTimeline` (88), `ScoreGauge` (56), `layout/Header` (51), `documents/DocCard` (51), `sidebar/RecentJobItem` (22), `documents/TabButton` (21), `hooks/useProgressStore` (12), `src/types.ts` (1).
- **Transitive:** `useBriefHighlight` (60) and `serializeBriefToMarkdown` (119) die with `SearchBriefPane`. `JobMatch` dies with the five dead components that import it.
- **Server, zero importers:** `MarketPulseScheduler` (109) + inert `ENABLE_PHEME_SCHEDULER`; `createAgentRunner` (42, only referenced by a README that tells people to use it); `normalizeLegacyListingSimulation` (6); `FirestoreSaver.list`/`deleteThread` (53, test-only); `LLMConfig.useFallback` start index (test-only).
- **Dead state channels:** `synthesisFailed` (written, never read); `human_feedback` (written, never read) + `POST /api/chat/resume` (43, zero non-test callers); `logs` (7 appends, zero consumers).
- **Dead env flags:** `APP_URL`, `JIRA_API_KEY` (`.env.example` only, zero reads); `ENABLE_DEV_BOOT_SWEEP` (redundant alias).
- **Live, keep:** `link_checker.ts` module (see correction 1); all four `interruptBefore` gates; `leaseLock` (3 production callers); Mem0 read/write symmetry; job-finder and market-pulse schedulers (Cloud Scheduler → `terraform/scheduler.tf`).

---

## Protocol

1. Branch → edit → `npm run lint` + `npm test` green → commit.
2. Push → `gh pr create` → `gh run watch` → report CI verdict verbatim.
3. **User approves merge. Every commit to `main` deploys.** No autonomous merges.
4. Update this ledger, then start the next lane.
5. Stop and report if a diff exceeds ~400 lines or a test fails for a non-obvious reason.

---

## Lane 2 — deferred, with reasons

These were flagged as dead but deliberately **not** removed. Do not re-raise without new evidence.

| Item | Why kept |
|---|---|
| `synthesisFailed` channel | Genuinely unread, but it is threaded through `runProfileSynthesis`'s return type and consumed at three sites in the live onboarding flow. Removing a boolean is not worth touching that signature in a dead-code PR. |
| `logs` channel (`workflow.ts`) | 7 writers / 0 readers, but the whole `workflow.ts` graph dies in Lane 4. Deleting it twice is wasted work. |
| `ENABLE_DEV_BOOT_SWEEP` | The architecture audit called it a "redundant alias", but `job-finder/scheduler.test.ts:174` is an explicit *"supports backward-compatible ENABLE_DEV_BOOT_SWEEP flag"* test. It is a deliberate compat shim, not zombie code. **Correction to the audit.** |
| `FirestoreSaver.list` / `deleteThread` | Test-only callers, but they are public surface of a saver class with their own tests. Low value, non-zero blast radius. |
| `LLMConfig.useFallback` start index | Test-only, and it sits inside the AGY-342 LLM config surface. Left untouched deliberately. |
| `scripts/{reset-user-data,inspect-user,inspect-brief,smoke-job-finder,synthesize-user}` | Ops tools with hardcoded UIDs; orphaned ≠ disposable. Lane 3 decision. |
| `scratch/` | Gitignored local scratch. Does not exist in CI, so it inflates local `lint:strict` counts only. |

---

## Lane 2b outcome

- **166 unused identifiers removed across 79 files.** `lint` is now strict, so this class of rot cannot return without failing CI.
- `tsconfig.json` excludes `scratch/` (gitignored local scratch polluting local diagnostic counts).
- Two dead props removed with their call sites: `ChatInterface.onViewJobs` and `OnboardingModal.onClose`. **Behaviour is unchanged** — both were already ignored. Lane 3's `onClose` fix is therefore now *"add a dismissal affordance"*, not *"wire the existing prop"*.
- ESLint is loadable but **not wired into CI**: 105 errors remain (43 `no-unused-vars`, 13 `no-useless-assignment`, 12 `prefer-const`) plus 1,021 warnings, 1,012 of them `no-explicit-any`. Wiring it in needs a separate `any`-reduction lane; blocking on it now would stall the queue.

### Formatting caution

A `prettier --write` pass over touched files was attempted and **reverted**. The repo is not uniformly Prettier-formatted, so the pass rewrote unrelated JSX and call sites (2,724 insertions vs 304 after reverting). Do not add a repo-wide format pass to a cleanup branch without a dedicated PR.

---

## Lane 4 recon finding (recorded before execution)

The provider composed five hooks (job feed, drag/drop, assessment, resume gen, application prep) into a ~45-field context. Production read **three** fields: `workflowThreadId`, `setWorkflowThreadId`, `clearWorkflowState`. `useWorkflowState()` — the accessor for everything else — had **zero production consumers**; its only importer was its own test.

The original plan scoped this lane as "delete `WorkflowService` + unwind the provider" (~450 LOC). The real weight was the 533 LOC of unreachable hook composition, not the 136-LOC service.

**Decision kept for review:** the `seen_jobs` reset loop in `onboarding.ts` was initially removed (the collection becomes write-never) and then **restored**. It is legacy-data cleanup for existing Firestore docs, not dead code — same class of call as `ENABLE_DEV_BOOT_SWEEP` in Lane 2. The paired `localStorage` key removal in `useProfileReset` is kept for the same reason.

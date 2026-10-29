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
| Lint gate | `tsc --noEmit` only — no `noUnusedLocals`, ESLint non-loadable |
| Deploy model | every commit to `main` deploys to GCP |

---

## Lane status

| # | Branch | Scope | Model | Variant | Status | PR | Merge |
|---|---|---|---|---|---|---|---|
| 0 | `chore/lint-gate` | Repair ESLint gate; add non-blocking strict script | `deepseek-v4.1-flash` | `#low` | **merged** `ddfa72e` | #216 | ✅ |
| 1 | `chore/dead-code-client` | Delete 22 unreachable files; dead exports, types, wasted computations; retire glow pilots 2&3 | flash | `#low` | **PR open** | — | pending |
| 1b | `chore/unused-idents-client` | 99 remaining unused imports/params in `src/client` + `src/shared` | flash | `#low` | queued | — | — |
| 2 | `chore/dead-code-server` | Scheduler, `createAgentRunner`, dead channels, env flags | flash | `#low` | queued | — | — |
| 3 | `fix/onboarding-dismiss` | `OnboardingModal` `onClose` dead prop = live bug | flash | `#high` | queued | — | — |
| 4 | `refactor/legacy-workflow-removal` | Legacy pipeline + provider unwind | **`deepseek-v4-pro`** | `#high` | queued | — | — |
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
| D2 | `__MOCK_ONBOARDING_SKIP__` — 6 guard sites, zero producers in repo. External test hook, or delete? | user | **open** |
| D3 | `/api/market-intel/distill` — second distillation surface, e2e/curl only. Keep or remove? | user | **open** |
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

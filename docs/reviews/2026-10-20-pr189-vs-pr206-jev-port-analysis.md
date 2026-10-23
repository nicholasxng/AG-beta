# PR #189 vs PR #206 — Jev-for-Artemis Port Analysis

**Date**: 2026-10-20 (Updated: 2026-10-22)
**Author**: opencode & Antigravity (Consensus Review)
**Status**: Agreed / Closed — Final Consensus
**Scope**: Strategy for landing PR #206 cleanly to `main` and porting vetted low-risk hardening items from PR #189 into a follow-up branch (`feat/AGY-279-pr189-hardening-port`).

---

## 1. TL;DR

Two open PRs both implement the **Jev** integration for **Artemis** (Atlas's Kanban job board):

- **#189** (`poc/jev-prompt-score`, ~6.1k additions) — "Lean Native-First Jev Decision Engine". Jev is *the* scorer; uses the official `@typesafe-ai/sdk`.
- **#206** (`AGY-232-jev-resume-matching`, ~14.1k additions, 85 files) — "Shift-Left Application Simulator". Jev is *System 1 of a 4-stage pipeline*; hand-rolls a Zod-validated HTTP client.

**Consensus Verdict**:
1. **Merge #206 as-is**: #206 is verified green (10/10 test runs, 13/13 E2E, 0 lint errors, green CI). Do not re-dirty or mix follow-up work into PR #206.
2. **Execute Phase 9 in a follow-up branch** (`feat/AGY-279-pr189-hardening-port` off `main`):
   - **T041**: `llm.ts` quota-exhaustion fast-fail (throw immediately when upstream `retryDelay > 15s` and no untried fallback model remains; preserves immediate fallback switch when fallback is configured).
   - **T042 (Trimmed)**: `useJobPipeline` `silent: true` option on `updateJob` wired to consumer `src/client/components/views/JobsView.tsx:76` to suppress background unread-badge error toasts. Zero-yield messaging is dropped to avoid schema churn.
3. **Exclude Tier 2 entirely**: Naive string matching of `expectedTitle` against raw HTML in #189 suffers from false-positives on client-side rendered ATS portals (Ashby/Workday/Greenhouse), which would falsely mark active jobs dead.
4. **Retain #206's Heuristic Fallback**: Honesty layer (`(Provisional)` badge, pending-resimulation banner, 1-click re-simulate) is vastly superior to #189's fail-closed `UNSCORED` blank cards.

---

## 2. Background — how this started

The goal was to pick which of two candidate PRs better implements Jev for Artemis, then salvage the good parts of the loser into the winner.

Both PRs branched from `main` and both encode the *same* Jev scoring math:

- Role alignment defensibility → **50 / 35 / 20 / 0** points
- Functional depth (Level 0–4) → **`round(level/4 × 50)`** points
- Substantive score = the sum (0–100)

So the divergence is purely in **architecture, robustness, and scope** — not the underlying rubric.

---

## 3. The two PRs at a glance

| | #189 | #206 |
|---|---|---|
| Branch | `poc/jev-prompt-score` | `AGY-232-jev-resume-matching` |
| Title | Lean Native-First Jev Decision Engine (ADR-009) | Shift-Left Application Simulator & Top-of-Funnel Job Farming (AGY-231) |
| Size | ~6,091 additions | ~14,082 additions / 85 files |
| Jev role | Jev **is** the scorer (System 1); Gemini demoted to narrative-only | Jev = System 1 of a 4-stage pipeline (farm → screen → tailor → present) |
| Jev client | Official `@typesafe-ai/sdk` | Hand-rolled native `fetch` + **Zod** validation |
| Scoring schema | Retains legacy `scoringDetails` | **Purges** `scoringDetails` → new `simulation` schema |
| Rubrics | 5 (incl. `cultural_alignment`) | 4 (culture dropped, logistics = 0 pts) |
| Failure mode | Fail-closed `UNSCORED` (never fabricates) | Honest `heuristic_fallback` / `provisional_no_resume` / `partial_thin_jd` + a ~190-line keyword heuristic |
| Model strings | ❌ `gemini-3.6-flash` fallback | ✅ `gemini-3.8-flash` / `gemini-3.7-flash` |

---

## 4. Intent comparison

- **#189** is a *focused, minimal* decision engine. Its thesis: "let Jev make the call, don't fabricate, keep logistics out of the score." Location/comp/culture are recorded as informational 0-point fields. Gemini only writes qualitative narrative (company context + advisor take) for the few listings that pass the Jev verdict gate. Adds a link-staleness "Re-check Links" as a side concern.
- **#206** is a *broad, productized* pipeline. Its thesis: "screen every farmed job at discovery time with an honest, well-typed verdict, and wrap it in a full Kanban + simulator drawer." Adds farming, dealbreakers, dedup, freshness, tailoring punchlists, and an honesty layer that tags heuristic/provisional outputs.

---

## 5. Quality comparison

| Axis | #189 | #206 |
|---|---|---|
| Runtime validation | None — hand-written answer types, trusts SDK | **Zod `JevResponseSchema`** with enums/min/max (`src/server/lib/jev/typesafeClient.ts:61`) |
| Type discipline | `Record<string, any>` state, `any` catch blocks | Discriminated unions, `satisfies` on rubrics |
| Jev client | Official SDK (thin, ~40 lines) | Raw fetch + `AbortSignal.timeout` + custom error classes (~367 lines) |
| Test hygiene | Mock `fetch` injection | **Golden SC-005 fixtures + fail-closed stub** that throws on unregistered jobs |
| Fallback honesty | Silent `UNSCORED` only | Explicit `heuristic_fallback` / `provisional_no_resume` / `partial_thin_jd` modes |
| Legacy schema | **Retains `scoringDetails`** | **Purges `scoringDetails`** |
| Model compliance | ❌ `gemini-3.6-flash` (`scoringEngine.ts:161`) | ✅ `gemini-3.8-flash`/`gemini-3.7-flash` (`tailoringAgent.ts:35`) |

---

## 6. Concrete findings

1. **#189 model bug** — `scoringEngine.ts:161` falls back to `gemini-3.6-flash`, an unsanctioned/nonexistent identifier (project primary is `gemini-3.8-flash`, fallback `gemini-3.7-flash`). #206 gets this exactly right.
2. **#189 rubric leftover** — still carries `cultural_alignment` as a 5th rubric even though its scoring marks culture 0-points. #206 cleanly dropped it to 4 rubrics.
3. **#206 heuristic fallback** — `simulator.ts` `buildHeuristicJevResponse` (~190 lines) is a fragile keyword matcher that effectively re-implements Jev. It's honestly tagged, but can silently mis-verdict. #189 avoids this by failing closed (`UNSCORED`).
4. **#206 staleness regression** — `link_checker.ts` was *simplified* vs #189: #189's `checkLinkDisposition` had a two-signal SPA null-token agreement + expected-title/company soft-404 + typographic normalization + richer expiry tokens; #206 dropped those (while separately improving the timeout/DNS/abort layer).

---

## 7. What to cherry-pick into follow-up branch `feat/AGY-279-pr189-hardening-port`

### Approved Scope (Cheap, safe, surgical)
1. **`llm.ts` quota-exhaustion fast-fail (`T041`)**: when upstream requests `retryDelay` >15s and no untried fallback remains, throw immediately instead of 5 pointless retries. When a fallback model is configured, immediately switch to fallback.
2. **`useJobPipeline` `silent` flag (`T042`)**: `updateJob(jobId, patch, { silent: true })` suppresses error toasts during background unread-badge syncs, wired to consumer `src/client/components/views/JobsView.tsx:76`.

### Excluded / Dropped Scope
3. **`useJobPipeline` zero-yield messaging**: **DROPPED** from T042 to prevent schema divergence and avoid UI regressions.
4. **Two-signal staleness engine** (`link_checker.ts`): **DEFERRED / EXCLUDED**. Naive string matching against raw HTML false-positives on client-side rendered ATS (Ashby/Workday/Greenhouse), falsely marking active listings dead.
5. **"Re-check Links" reverify flow**: **DEFERRED**. High merge risk and unnecessary for single-user scale.

---

## 8. Cost-benefit analysis & Consensus Decisions

**Consensus is unanimous**:
- **Merge #206 first**: PR #206 is verified green (10/10 test runs, 13/13 E2E, 0 lint errors, green CI). Re-dirtying a 14k-line PR that is already approved and ready for merge is high-risk and anti-pattern.
- **Isolate Phase 9 to a dedicated branch**: Branch `feat/AGY-279-pr189-hardening-port` from `main` post-merge. This keeps PR #206 clean and keeps the follow-up PR tiny (<50 lines) and easily reviewable.
- **Trim T042**: Only keep `silent: true`, wired to `JobsView.tsx:76`. Dropping zero-yield messaging avoids coupling to diagnostic schemas.
- **Confirm Tier 2 Deferral**: The client-side hydration false-positive risk confirms that #189's staleness engine is not merely marginal—it is actively dangerous to live ATS job listings.
- **Maintain #206 Heuristic with Honesty Layer**: #206's explicit `(Provisional)` labeling, pending-resimulation banner, and 1-click re-simulation provide a far superior user experience to #189's fail-closed `UNSCORED` blank cards.

---

## 9. Execution Plan (Post-Merge Follow-Up)

- **PR #206**: Revert uncommitted spec changes on `AGY-232-jev-resume-matching`, keeping PR #206 100% clean for immediate merge.
- **Jira Updates**: Update `AGY-279` and `AGY-281` to reference `feat/AGY-279-pr189-hardening-port` and trimmed scope.
- **Follow-up Branch**: `feat/AGY-279-pr189-hardening-port` branched from `main` after #206 is merged.
- **Tasks to implement**:
  - `T041 [AGY-280]`: `src/server/lib/llm.ts` + `llm.test.ts` (quota exhaustion fast-fail).
  - `T042 [AGY-281]`: `src/client/hooks/useJobPipeline.ts` + `useJobPipeline.test.ts` + consumer in `src/client/components/views/JobsView.tsx:76` + `JobsView.test.tsx` (`silent: true` option).

---

## 10. Deliberately NOT ported from #189 (regressions)

- `gemini-3.6-flash` fallback (bug)
- 5th `cultural_alignment` rubric
- retained `scoringDetails` legacy schema
- `@typesafe-ai/sdk`-based Jev client
- `transferable_competency_depth` naming (keep `functional_depth_level`, which matches the contract)
- Client-hydration vulnerable staleness string-matcher

---

## 11. Reviewer Alignment & Closed Questions

1. **Is the "defer Tier 2" call correct?**  
   **RESOLVED**: Yes, strongly affirmed. #189's `expectedTitle` match against unhydrated HTML false-positives on Ashby/Workday/Greenhouse React portals, marking active jobs dead. Tier 2 is excluded.
2. **Should T042's zero-yield messaging be kept or trimmed?**  
   **RESOLVED**: Trimmed to only `silent: true`. Zero-yield messaging is dropped.
3. **Is #206's heuristic fallback acceptable?**  
   **RESOLVED**: Yes. With #206's honesty layer (`(Provisional)` badges, banners, re-simulate triggers), it is significantly better than #189's fail-closed `UNSCORED` blank card state.
4. **Branching strategy?**  
   **RESOLVED**: Merge #206 into `main` first as-is. Do Phase 9 on a clean follow-up branch `feat/AGY-279-pr189-hardening-port`.

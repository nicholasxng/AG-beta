# Dependency Chart: AGY-342 — Remove Gemini Completion Fallbacks (Retain Google Search Grounding)

**Branch**: `016-remove-gemini-fallbacks` | **Date**: 2026-10-28
**Jira Story**: [AGY-342](https://nicholas-ng.atlassian.net/browse/AGY-342) | **Subtasks**: AGY-343 – AGY-406 (64)
**Tasks**: [tasks.md](./tasks.md) | **Plan**: [plan.md](./plan.md) | **Spec**: [spec.md](./spec.md)

---

## 1. Phase Flow

```mermaid
flowchart TD
    subgraph P1["Phase 1 — Setup"]
        T001["T001 · AGY-345<br/>baseline gates"]
        T002["T002 · AGY-344<br/>Flow-Forward guard"]
    end

    subgraph P2["Phase 2 — Foundational (blocking)"]
        T003["T003 · AGY-343<br/>failing config tests"]
        T004["T004 · AGY-346<br/>models.ts resolver"]
        T005["T005 · AGY-347<br/>env schema + grounding"]
        T006["T006 · AGY-348<br/>vitest setup"]
        T007["T007 · AGY-350<br/>PR checks env"]
        T008["T008 · AGY-349<br/>config tests green"]
    end

    subgraph US1["Phase 3 — US1 · Completion runtime (P1)"]
        T009["T009 · AGY-352<br/>allowlist tests"]
        T010["T010 · AGY-351<br/>2-tier chain"]
        T011["T011 · AGY-353<br/>credential + errors"]
        T012["T012 · AGY-354<br/>chat-model factory"]
        T013["T013 · AGY-358<br/>tailoring cleanup"]
        T014["T014 · AGY-357<br/>market pulse"]
        T015["T015 · AGY-355<br/>distillation"]
        T016["T016 · AGY-356<br/>mission worker"]
        T017["T017 · AGY-359<br/>WorkflowService allowlist"]
        T018["T018 · AGY-361<br/>AccountPartner comment"]
        T019["T019 · AGY-360<br/>US1 verify A–C"]
        T020["T020 · AGY-362<br/>route injection test"]
    end

    subgraph US2["Phase 4 — US2 · PENDING resume (P1)"]
        T021["T021 · AGY-364<br/>onboarding tests"]
        T022["T022 · AGY-363<br/>local-only resume.ts"]
        T023["T023 · AGY-365<br/>/upload PENDING"]
        T024["T024 · AGY-366<br/>/replace-resume preserve"]
        T025["T025 · AGY-368<br/>client warning"]
        T026["T026 · AGY-369<br/>US2 verify D–F"]
    end

    subgraph US3["Phase 5 — US3 · Grounding (P2)"]
        T027["T027 · AGY-370<br/>grounding tests"]
        T028["T028 · AGY-367<br/>getGroundingConfig"]
        T029["T029 · AGY-372<br/>scoringEngine cleanup"]
        T030["T030 · AGY-374<br/>search README"]
        T031["T031 · AGY-373<br/>US3 verify G–H"]
    end

    subgraph US4["Phase 6 — US4 · Secrets & docs (P3)"]
        T032["T032 · AGY-371<br/>/api/models tests"]
        T033["T033 · AGY-376<br/>useModels test"]
        T034["T034 · AGY-375<br/>config-derived catalog"]
        T035["T035 · AGY-378<br/>useModels mapping"]
        T036["T036 · AGY-377<br/>.env.example"]
        T037["T037 · AGY-382<br/>AGENTS.md"]
        T038["T038 · AGY-381<br/>gcp-cloud-run.md"]
        T039["T039 · AGY-379<br/>architecture"]
        T040["T040 · AGY-380<br/>evals README"]
        T041["T041 · AGY-384<br/>secrets.tf"]
        T042["T042 · AGY-386<br/>cloudrun.tf + guard"]
        T043["T043 · AGY-383<br/>terraform README"]
        T044["T044 · AGY-385<br/>cloudbuild.yaml"]
        T045["T045 · AGY-388<br/>delete smoke-gemini"]
        T046["T046 · AGY-389<br/>smoke-fallbacks"]
        T047["T047 · AGY-387<br/>smoke-job-finder"]
        T048["T048 · AGY-390<br/>synthesize-user"]
        T049["T049 · AGY-393<br/>script/workflow cleanup"]
        T050["T050 · AGY-391<br/>CHANGELOG"]
        T051["T051 · AGY-394<br/>secret cutover"]
    end

    subgraph P7["Phase 7 — Test Suite Alignment"]
        T052["T052 · AGY-392<br/>llm.test.ts"]
        T053["T053 · AGY-398<br/>resume.test.ts"]
        T054["T054 · AGY-396<br/>env.test.ts"]
        T055["T055 · AGY-397<br/>residual fixtures"]
        T056["T056 · AGY-395<br/>full unit suite"]
    end

    subgraph P8["Phase 8 — Polish & Gate"]
        T057["T057 · AGY-401<br/>grep audit"]
        T058["T058 · AGY-399<br/>quickstart A–K"]
        T059["T059 · AGY-402<br/>lint"]
        T060["T060 · AGY-400<br/>E2E"]
        T061["T061 · AGY-406<br/>eval:prompts"]
        T062["T062 · AGY-403<br/>converge"]
        T063["T063 · AGY-405<br/>evidence + reality"]
        T064["T064 · AGY-404<br/>retro + Jira sync"]
    end

    T001 --> T002
    T002 --> T003
    T003 --> T004 --> T005 --> T008
    T005 --> T006 --> T008
    T005 --> T007 --> T008

    T008 --> T009
    T008 --> T010 --> T011 --> T012
    T012 --> T013
    T012 --> T014
    T012 --> T015
    T012 --> T016
    T009 --> T017
    T012 --> T017
    T017 --> T020
    T012 --> T018
    T013 --> T019
    T014 --> T019
    T015 --> T019
    T016 --> T019
    T017 --> T019
    T018 --> T019
    T020 --> T019

    T008 --> T021 --> T022 --> T023 --> T024
    T023 --> T025
    T021 --> T026
    T022 --> T026
    T023 --> T026
    T024 --> T026
    T025 --> T026

    T008 --> T027 --> T028 --> T030
    T004 --> T029
    T027 --> T031
    T028 --> T031
    T029 --> T031
    T030 --> T031
    T011 --> T028

    T008 --> T032 --> T034 --> T035
    T008 --> T033 --> T035
    T005 --> T036
    T012 --> T037
    T022 --> T037
    T012 --> T039
    T022 --> T039
    T012 --> T040
    T041 --> T043
    T042 --> T043
    T005 --> T042
    T005 --> T044
    T012 --> T045
    T012 --> T046
    T004 --> T047
    T012 --> T048
    T012 --> T049
    T036 --> T050
    T037 --> T050
    T038 --> T050
    T041 --> T051
    T042 --> T051
    T044 --> T051
    T034 --> T051

    T010 --> T052
    T011 --> T052
    T012 --> T052
    T022 --> T053
    T004 --> T054
    T005 --> T054
    T034 --> T055
    T052 --> T056
    T053 --> T056
    T054 --> T056
    T055 --> T056

    T056 --> T057
    T051 --> T058
    T056 --> T058
    T057 --> T059
    T056 --> T060
    T056 --> T061
    T058 --> T062
    T059 --> T062
    T060 --> T062
    T061 --> T062
    T062 --> T063 --> T064
```

---

## 2. Critical Path

The longest dependency chain determines the minimum delivery sequence:

```text
T001 → T002 → T003 → T004 → T005 → T008
      → T010 → T011 → T012 → T017 → T019
      → T022 → T023 → T024 → T026
      → T028 → T031
      → T034 → T042 → T044 → T051
      → T052/T053/T054/T055 → T056
      → T057 → T059/T060/T061 → T062 → T063 → T064
```

**Operational gate**: `T051` (secret cutover) is the only irreversible step. It must not start until `T042`, `T044`, and the code from US1–US3 are merged and deployed. `T038` (deployment guide) should be written before `T051` so the runbook is executable.

---

## 3. Parallel Lanes

### Lane A — Completion runtime (US1)

```text
T009 [P] ─┐
T010 ─────┼─► T011 ─► T012 ─┬─► T013 ─┐
          │                 ├─► T014 ─┤
          │                 ├─► T015 ─┼─► T019
          │                 ├─► T016 ─┤
          │                 ├─► T017 ─┤
          │                 └─► T018 ─┤
          └─────────────────────────► T020 ─┘
```

### Lane B — Resume/PENDING (US2)

```text
T021 [P] ─► T022 ─► T023 ─┬─► T024 ─┐
                          └─► T025 ─┴─► T026
```

US1 and US2 are parallelizable because they touch disjoint files (`llm.ts` + agents vs `resume.ts` + `onboarding.ts`). They are both P1 and should ship in the same release.

### Lane C — Grounding (US3)

```text
T027 [P] ─► T028 ─┬─► T030
T004 ─► T029 ─────┤
                  └─► T031
```

`T028` depends on US1's `T011` for the forced-Gemini branch, but the grounding key helper itself is foundational (`T004`/`T005`).

### Lane D — Docs, manifests, and cutover (US4)

```text
T032 [P] ─► T034 ─► T035
T033 [P] ──────────┘
T036 [P]  T037 [P]  T038 [P]  T039 [P]  T040 [P]  T043 [P]  T045–T050 [P]
T041 ─┐
T042 ─┼─► T043
T044 ─┴─► T051 (serial operational gate)
```

---

## 4. Story Dependency Matrix

| Story | Priority | Depends on | Parallel with | Ship gate |
|---|---|---|---|---|
| US1 — completion runtime | P1 | Foundational | US2 | Quickstart A–C |
| US2 — PENDING resume | P1 | Foundational | US1 | Quickstart D–F |
| US3 — grounding | P2 | Foundational, US1 `T011` | US4 docs | Quickstart G–H |
| US4 — secrets & docs | P3 | Foundational, US1–US3 code shape | — | Quickstart I–J + six-secret audit |
| Test alignment | — | Implementation tasks it asserts | Story verification | `npm test` green |
| Polish | — | All stories + test alignment | — | lint / test / e2e / eval / converge |

---

## 5. External / Operational Dependencies

| Dependency | Needed by | Notes |
|---|---|---|
| OpenCode Go primary + fallback credentials | T008 onward, T019, T051 | `OPENCODE_API_KEY`, `OPENCODE_PRIMARY_MODEL`, `OPENCODE_FALLBACK_MODEL` |
| Funded `GEMINI_GROUNDING_API_KEY` in Secret Manager | T028, T031, T051 | Separate Google account, ~$20 credit; must exist before the retired secret is destroyed |
| Terraform state + GCP project access | T041, T042, T051 | Terraform owns the secret destroy; never delete in the console |
| Cloud Build deploy access | T044, T051 | Needed for `--remove-secrets` and the cold-start verification |
| Playwright browsers | T060 | `npm run test:e2e` |
| Promptfoo provider quota | T061 | If blocked by external quota, record the gap as a tracked follow-up |

---

## 6. Jira Key Map

| Task | Jira | Phase | Task | Jira | Phase |
|---|---|---|---|---|---|
| T001 | AGY-345 | Setup | T033 | AGY-376 | US4 |
| T002 | AGY-344 | Setup | T034 | AGY-375 | US4 |
| T003 | AGY-343 | Foundational | T035 | AGY-378 | US4 |
| T004 | AGY-346 | Foundational | T036 | AGY-377 | US4 |
| T005 | AGY-347 | Foundational | T037 | AGY-382 | US4 |
| T006 | AGY-348 | Foundational | T038 | AGY-381 | US4 |
| T007 | AGY-350 | Foundational | T039 | AGY-379 | US4 |
| T008 | AGY-349 | Foundational | T040 | AGY-380 | US4 |
| T009 | AGY-352 | US1 | T041 | AGY-384 | US4 |
| T010 | AGY-351 | US1 | T042 | AGY-386 | US4 |
| T011 | AGY-353 | US1 | T043 | AGY-383 | US4 |
| T012 | AGY-354 | US1 | T044 | AGY-385 | US4 |
| T013 | AGY-358 | US1 | T045 | AGY-388 | US4 |
| T014 | AGY-357 | US1 | T046 | AGY-389 | US4 |
| T015 | AGY-355 | US1 | T047 | AGY-387 | US4 |
| T016 | AGY-356 | US1 | T048 | AGY-390 | US4 |
| T017 | AGY-359 | US1 | T049 | AGY-393 | US4 |
| T018 | AGY-361 | US1 | T050 | AGY-391 | US4 |
| T019 | AGY-360 | US1 | T051 | AGY-394 | US4 |
| T020 | AGY-362 | US1 | T052 | AGY-392 | Tests |
| T021 | AGY-364 | US2 | T053 | AGY-398 | Tests |
| T022 | AGY-363 | US2 | T054 | AGY-396 | Tests |
| T023 | AGY-365 | US2 | T055 | AGY-397 | Tests |
| T024 | AGY-366 | US2 | T056 | AGY-395 | Tests |
| T025 | AGY-368 | US2 | T057 | AGY-401 | Polish |
| T026 | AGY-369 | US2 | T058 | AGY-399 | Polish |
| T027 | AGY-370 | US3 | T059 | AGY-402 | Polish |
| T028 | AGY-367 | US3 | T060 | AGY-400 | Polish |
| T029 | AGY-372 | US3 | T061 | AGY-406 | Polish |
| T030 | AGY-374 | US3 | T062 | AGY-403 | Polish |
| T031 | AGY-373 | US3 | T063 | AGY-405 | Polish |
| T032 | AGY-371 | US4 | T064 | AGY-404 | Polish |

> Jira keys are assigned in creation order, not task order; use this table as the source of truth.

---

## 7. Merge / Commit Grouping

| Group | Tasks | Suggested commit |
|---|---|---|
| G1 — Foundation | T001–T008 | `refactor(llm): make OpenCode the explicit-only completion provider` |
| G2 — Completion runtime | T009–T020 | `refactor(llm): remove Gemini completion fallback tiers` |
| G3 — Resume/PENDING | T021–T026 | `refactor(onboarding): make PDF extraction local-only and fail to PENDING` |
| G4 — Grounding | T027–T031 | `fix(search): enforce the funded grounding credential` |
| G5 — Catalog/docs/manifests | T032–T050 | `docs(deploy): document six-secret boundary and config-derived model catalog` |
| G6 — Secret cutover | T051 | operational; no code commit (runbook execution) |
| G7 — Tests | T052–T056 | `test(llm): align suites with the two-tier runtime` |
| G8 — Polish | T057–T064 | `[Spec Kit] Phase Retrospective — remove Gemini completion fallbacks` |

---

## 8. Legend

| Symbol | Meaning |
|---|---|
| `T0xx` | Task ID from `tasks.md` (fresh numbering, no AGY-295 reuse) |
| `AGY-xxx` | Jira subtask key |
| `[P]` | Parallelizable (different files, no incomplete dependency) |
| 🎯 | MVP slice (US1 + US2, both P1) |
| Serials | `T051` and the Terraform/Cloud Build chain are strictly ordered |

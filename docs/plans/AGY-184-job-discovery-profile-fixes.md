# AGY-184 — Job Discovery Profile Persistence & Resilience Fixes

## Objective

Make Artemis job discovery use the completed onboarding profile, stop losing
valid listings to transient provider/link failures, and record degraded runs
honestly so the 24-hour guard does not suppress retries.

## Root causes addressed

1. The completed onboarding profile (including `searchBrief`) lived only in the
   LangGraph checkpoint. `user_profiles/{uid}` was never updated, so
   `JobFinderContextSource` ran with `MISSING_SEARCH_BRIEF`, `MISSING_RESUME`,
   and a generic `Program Manager | Remote` query.
2. The brief itself is structurally weak: `targetJobs.exampleRoleTitles` is
   empty and `targetCompanies.wouldLike` can contain JSON blobs instead of
   company names.
3. `exa-js` default-import interop is broken in the esbuild CJS bundle
   (`import_exa_js.default is not a constructor`).
4. Link verification drops real listings when the check returns `TRANSIENT`
   (5xx/timeout).
5. Tailoring structured output truncates because reasoning tokens consume the
   4,096-token cap.
6. Degraded zero-yield runs are recorded as `SUCCESS`, so the 24-hour guard
   skips retries.
7. Mem0 `/v1/memories/search` requires a trailing slash; the current 301
   redirect converts POST to GET and returns 405.

## Scope (this branch)

### P0 — profile availability

- Add a single `persistProfileSnapshot()` helper in
  `src/server/api/lib/profilePersistence.ts`.
- Call it from `finalizeProfileNode` (best-effort) and from the SSE
  `finalize` path in `src/server/api/onboarding.ts` (idempotent safety net).
- Add `readProfileFromCheckpoint()` in
  `src/server/api/lib/profileCheckpoint.ts` and use it:
  - in `JobFinderContextSource.hydrate()` when `user_profiles` is missing the
    brief/resume, with a narrow transactional self-heal that only fills fields
    that are still missing;
  - in `GET /api/onboarding/state` when the `user_profiles` doc is stale
    (`status !== COMPLETE` or missing `searchBrief`).
- Persist a derived `resume` object (role/company/period/bullets) instead of
  the verbatim `resumeText`, minimizing PII in the client-readable read model.
- Preserve `searchBrief` in the client `handleOnboardingComplete` profile
  payload.
- Union `user_profiles` with completed checkpoint profiles in
  `findActiveCandidatesWithBriefs()` so a failed best-effort mirror cannot hide
  a candidate from scheduled sweeps.

### P0 — brief normalization

- Add normalization in `contextSource.ts`:
  - derive concrete role titles from `exampleRoleTitles`, `nextRole`
    (`floor_title`, `target_title_two_years`, `role_titles`), `levelFloor`,
    or narrative;
  - filter JSON blobs / prose out of `targetCompanies` signals.
- Keep the original brief in Firestore; normalization is a read-time view for
  discovery only.

### P0 — Exa

- Replace the default import in `src/server/lib/search/exaClient.ts` with the
  named `Exa` export plus a defensive constructor guard.
- Add a CJS smoke test that bundles a tiny entrypoint with the same
  `--packages=external --format=cjs` flags and constructs the client.

### P1 — yield and observability

- In `jobFinderRunner.ts`, retry a `TRANSIENT` link check once; if it is still
  transient, keep the listing with `needsVerification: true` instead of
  discarding it.
- Set `status: 'PARTIAL'` when the Search Brief is missing, when a degraded
  hydrate ends with zero persisted listings, or when a stage failure occurred.
  Keep `'FAILED'` for exceptions. The 24-hour guard already skips only
  `SUCCESS`.
- Add `maxOutputTokens: 8192` to the System 2 tailoring call (no global
  `llm.ts` retry/timeout change in this branch).
- Add the trailing slash to both Mem0 search endpoints.

## Out of scope (follow-up)

- Grounding timeout/retry tuning. Fixing Exa removes the common fallback path;
  changing the global LLM retry budget needs prompt-eval coverage.
- Jev System 1 1.5s timeout tuning.
- Lease heartbeat / true background job migration.
- Re-enabling Cloud Scheduler jobs.

## Backfill

Add `scripts/backfill-profile.ts <uid>`:

- read the checkpoint profile + `resumeText`;
- call the production persistence helper;
- optionally trigger a forced discovery run with `--scan`;
- do **not** reset `executions/{date}` and do **not** release a lock unless it
  is explicitly stale.

## Verification

- Unit/integration: profile persistence, checkpoint fallback, brief
  normalization, transient link retry, `PARTIAL` status, Mem0 slash, Exa CJS
  smoke.
- `npm test`
- `npm run lint`
- `npm run build`
- `npm run test:e2e` (touches server routes and onboarding UI)
- Manual: run the backfill for `76GH6lb3mehuE0Tz89GaoqMFwlb2`, verify
  `user_profiles` has `status: COMPLETE`, `searchBrief`, and a derived `resume`,
  then run a forced scan and confirm the loop trace uses a concrete TPM role
  and the Bay Area rather than `Program Manager | Remote`.

## Review round 1 (2026-11-06)

Four independent reviewers (`code-reviewer`, `backend-architect`,
`reality-checker`, `evidence-collector`) returned `REJECTED`. Confirmed
findings addressed in the follow-up commit:

- The read-path self-heal spread the whole checkpoint profile and could clobber
  newer UI edits. Fixed with a transactional, missing-fields-only
  `healProfileSnapshot()`.
- `findActiveCandidatesWithBriefs()` missed checkpoint-only candidates. Fixed
  by unioning completed checkpoint profiles.
- Degraded zero-yield runs with a brief still recorded `SUCCESS`. Fixed by
  marking `PARTIAL` when a degraded hydrate persists nothing.
- The `needsVerification` marker was dropped before persistence. Fixed by
  adding it to the listing schema and simulator mapping.
- Malformed checkpoint brief arrays could throw. Fixed with array guards and a
  regression test.
- Verbatim `resumeText` was being copied into the client-readable read model.
  Fixed by persisting a derived `resume` object; the backfill script now removes
  the legacy `resumeText` field.

The deployment gap is a release step, not a code defect: Cloud Run still serves
the pre-branch revision until the branch is merged and deployed.

## Review round 2 (2026-11-06)

The second review round found four residual gaps, all addressed:

- The status gate counted mismatch listings as yield and could still record a
  degraded run as `SUCCESS`. Status now derives from qualifying yield via
  `deriveRunStatus()`.
- Checkpoint fallback and self-heal could use an in-progress profile. Both are
  gated on `profile.status === 'COMPLETE'`.
- The shape guards did not cover every Search Brief array. All descriptor arrays
  are coerced before discovery consumes them.
- The derived resume still copied verbatim lines. It now strips the name header,
  contact details, scheme-less profile links, and section headers, and keeps a
  role-only first line instead of dropping it.

A third delta review additionally flagged that a failed primary provider with a
healthy empty fallback was being recorded as an outage, and that the resume
sanitizer was lossy. Provider failures now only become stage failures when no
provider succeeds, and the sanitizer preserves dated role lines and single-line
resumes while removing contact links.

## Review round 3 (2026-11-07) — Argon findings

Argon raised three findings on PR #233. All three reproduced against the code
and were fixed in the follow-up commit:

- `POST /api/onboarding/profile-sync/:threadId` defaulted omitted fields to
  `VERIFYING` / `''`, which could downgrade a completed profile and erase
  `nextRole`, `intangibles`, or `motivations` in both the checkpoint and
  `user_profiles`. The route now preserves omitted fields and treats `COMPLETE`
  as terminal; `AppShell.handleOnboardingComplete` also forwards the existing
  status and role fields. The callback fires at upload time, so it does not
  invent `COMPLETE` before conversational onboarding is finalized.
- `healProfileSnapshot()` only filled `searchBrief` and `resume`, leaving
  `status: VERIFYING` and losing `nextRole` / `experience` / `skills` on later
  hydrates. The heal patch now advances the status and fills missing role
  context, and hydration triggers the checkpoint fallback when the read-model
  status is not `COMPLETE`, even if brief and resume already exist.
- `cleanTitle()` accepted the `Candidate` resume fallback as a role title,
  causing Exa/Google queries to search for the literal word "Candidate". Bare
  `Candidate` is now rejected.

Legacy object-shaped `nextRole` values are also coerced to a string in
`formatProfileForClient()` so `ProfileZodSchema` validation in the profile
editor cannot fail on older checkpoint data.

Regression coverage: profile-sync preservation and no-downgrade tests,
transactional heal tests for status/role/experience/skills, a second-hydrate
test that proves the role survives without the checkpoint fallback, and a
Candidate-fallback rejection test.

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
    brief/resume, with a best-effort self-heal write;
  - in `GET /api/onboarding/state` when the `user_profiles` doc is stale
    (`status !== COMPLETE` or missing `searchBrief`).
- Persist `resumeText` and let context hydration derive a minimal
  `ResumeData` from it so `MISSING_RESUME` stops degrading the run.
- Preserve `searchBrief` in the client `handleOnboardingComplete` profile
  payload.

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
- Set `status: 'PARTIAL'` when the context is degraded or the run ends with
  zero persisted listings after a degraded hydrate. Keep `'FAILED'` for
  exceptions. The 24-hour guard already skips only `SUCCESS`.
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
  `user_profiles` has `status: COMPLETE`, `searchBrief`, and `resumeText`, then
  run a forced scan and confirm the loop trace uses a concrete TPM role and the
  Bay Area rather than `Program Manager | Remote`.

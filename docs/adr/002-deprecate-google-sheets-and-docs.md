# ADR 002: Deprecate Google Sheets and Google Docs MVP Integrations

**Status:** Accepted  
**Date:** 2026-08-17  
**Deciders:** Core Engineering Team  

---

## Context and Problem Statement

In the initial prototype/MVP phase of AI-AG, job feeds were sourced via user-specified Google Sheet spreadsheets (`sheetId` with columns mapped from `A:Z`), and resumes were read from / exported to Google Docs (`docId`). These document links were persisted in Firestore under `user_settings/{userId}` and cached in `localStorage`.

With the completion of the Account Partner onboarding flow (AGY-1), direct PDF resume upload to Firebase Storage, conversational profile synthesis (`user_profiles/{userId}`), and SearchBrief extraction (`search_brief.md`), the Google Sheets and Google Docs integrations are completely obsolete. 

Additionally:
1. `user_settings` in Firestore only persisted `sheetId` and `docId` (LLM model configurations were already migrated to server `.env` variables in AGY-96). Maintaining `user_settings` incurs unnecessary Firestore operations and security rule complexity.
2. The Google OAuth configuration requested intrusive third-party scopes (`spreadsheets.readonly`, `documents`, `documents.readonly`), causing excessive authorization friction during login.
3. The server bundled the heavyweight `googleapis` npm package solely for these two legacy endpoints.

---

## Decision Drivers

- **Simplicity & Velocity:** Remove dead code, unused endpoints, and extraneous dependencies (`googleapis`).
- **Privacy & Security:** Drop unnecessary Google Drive/Sheets/Docs OAuth scopes, requesting only basic user authentication.
- **Data Model Cleanliness:** Consolidate user data in `user_profiles/{userId}` and `seen_jobs`, retiring the legacy `user_settings` Firestore collection.
- **Flow-Forward Policy:** Formalize the deprecation so upcoming job aggregator / sourcing engine features build against modern interfaces without legacy assumptions.

---

## Considered Options

1. **Option 1 (Retain as optional legacy inputs):** Keep Sheets and Docs endpoints and inputs behind feature flags.
2. **Option 2 (Full Deprecation & Pruning - Chosen):** Remove Sheets, Docs, `user_settings`, Google OAuth Drive scopes, and `googleapis` from the codebase, replacing job feeds with the upcoming automated search brief aggregator.

---

## Decision Outcome

Chosen option: **Option 2 (Full Deprecation & Pruning)**.

### Consequences

#### Positive
- **Bundle & Dependency Reduction:** Removed `googleapis` from `package.json`, saving hundreds of transitive dependencies and build overhead.
- **Privacy & Minimal Scopes:** New logins request only standard identity authentication scopes.
- **Firestore Simplification:** Dropped `user_settings` validation logic and read/write security rules in `firestore.rules`.
- **Cleaner State Architecture:** Eliminated `useSettings`, `useBackgroundDoc`, and dead `ProgressStore` fields (`isFetchingJobs`, `isImporting`, `isExporting`).

#### Negative / Trade-offs
- **Existing Logged-In Sessions:** Existing users may retain previously granted Google OAuth scopes in Google's token cache until session refresh or explicit revocation; new sign-ins will only receive minimal identity tokens.
- **Temporary Job Feed Stub:** Until the automated Search Aggregator is connected, `useJobFeed.refreshJobs` acts as a clean asynchronous stub, matching the "Coming Soon" state of the Jobs Kanban board.

---

## References

- [Constitution: Constraints & Technology](file:///.specify/memory/constitution.md)
- [AGY-1 Account Partner Onboarding Spec](file:///specs/AGY-1-account-partner-onboarding/spec.md)
- [ADR 001: Search Brief Extraction](file:///docs/adr/001-search-brief-extraction.md)

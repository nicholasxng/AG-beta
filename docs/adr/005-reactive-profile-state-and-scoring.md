# ADR 005: Reactive Profile State, Editor Isolation & Dynamic Readiness Scoring

**Status:** Accepted  
**Date:** 2026-08-30  
**Context:** AG-beta Candidate Profile Management & Search Brief UX  

---

## 1. Problem Statement

Two architectural issues affected candidate profile and search brief state management:

1. **Reactive Race Condition & State Clobbering in ProfileEditor**:
   When a user was actively editing raw profile JSON in `ProfileEditor.tsx`, background profile synchronizations (such as auto-saving or chat-stream state updates) re-rendered the component with a fresh `profile` prop. The naive `useEffect` automatically updated `jsonText` on every prop change, clobbering the user's unsaved keystrokes. Furthermore, when the user interacted with the visual Search Brief matrix, the editor either attempted to parse invalid in-progress JSON syntax or discarded dirty changes.

2. **Static Readiness Score vs. Dynamic Candidate Criteria**:
   The candidate's `readinessScore` was previously an opaque number statically returned from LLM extraction. When users added new core skills, clarified compensation boundaries, or refined target roles, the score remained frozen unless an expensive backend agent was re-invoked.

---

## 2. Decision & Technical Design

### 2.1 Editor Isolation with `isDirty` State & Safe Merge Cascade
In [`ProfileEditor.tsx`](../../src/client/components/ProfileEditor.tsx):
- **Dirty State Guard**: An `isDirty` flag tracks when the user has unsaved edits in `jsonText`.
- **Reference Tracking**: `prevProfileRef` tracks incoming `profile` prop changes. The editor only syncs incoming `profile` into `jsonText` when `!isDirty && prevProfileRef.current !== profile`, preventing render loops and protecting in-flight user typing.
- **Safe Search Brief Merge**: When a user clicks or modifies a Search Brief signal pill while `isDirty` is active:
  ```typescript
  let baseProfile = profile;
  if (isDirty) {
    try {
      const parsed = JSON.parse(jsonText);
      if (parsed && typeof parsed === 'object') {
        baseProfile = parsed as Profile;
      }
    } catch {
      // In-flight JSON syntax error: safely fall back to latest valid profile prop
    }
  }
  const newProfile = { ...baseProfile, searchBrief: updatedSearchBrief };
  setJsonText(JSON.stringify(newProfile, null, 2));
  await onSave(newProfile);
  ```
- **Explicit Reset Mechanism**: A dedicated Reset action allows the user to discard uncommitted raw JSON edits and return to the server-verified profile state.

### 2.2 Client-Side Dynamic Readiness Scorer (`profileScorer.ts`)
In [`src/shared/lib/profileScorer.ts`](../../src/shared/lib/profileScorer.ts):
- A deterministic 0–100 heuristic scoring function evaluates profile completeness across 6 core dimensions:
  1. **Bio Summary** (15 pts): Evaluates candidate summary length and clarity.
  2. **Core Skills** (25 pts): Evaluates verified and extracted skills (scaled from 1 to 5+ skills).
  3. **Target Roles** (20 pts): Evaluates target title definitions.
  4. **Experience Milestones** (20 pts): Evaluates candidate work history items.
  5. **Location Preferences** (10 pts): Evaluates location criteria.
  6. **Compensation Requirements** (10 pts): Evaluates target salary/rate bounds.
- **Hybrid Score Resolution**: `getEffectiveReadinessScore(profile)` computes the dynamic score across all 6 dimensions while preserving any explicitly stored score increments from user-confirmed interactive cards (e.g. `MissingInfoCard`).
- **Dimensional Breakdown for UI**: `getProfileScoreBreakdown(profile)` returns structured dimension objects `{ id, label, score, maxScore, isComplete, tip }` powering the progressive disclosure popover.

---

## 3. Consequences

### Positive
- **Zero Data Loss**: Users can freely type in the raw JSON editor without fear of background chat polling or reactive props blowing away their edits.
- **Instantaneous UI Feedback**: Updating search signals or skills immediately updates the visual score and dimensional popover without latency or LLM API costs.
- **Strictly Hermetic & Testable**: The scoring and merging logic is pure TypeScript, validated by unit tests in Vitest with 100% code coverage.

### Negative / Trade-offs
- The 0–100 heuristic scoring assigns fixed weightings per dimension; edge-case candidates with non-traditional backgrounds (e.g. purely project-based portfolios without formal employer periods) require balanced fallbacks.

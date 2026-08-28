# Research & Technical Decisions: Artemis Job Application Tracker & Pipeline Integration

**Feature Directory**: `specs/AGY-158-artemis-jobs-tracker`  
**Date**: 2026-08-28  
**Status**: Completed  

---

## 1. Server-Side Data Access & Security Boundary

### Context
Firestore security rules in `firestore.rules` restrict root-level client modifications. Job listings discovered by Artemis reside under `user_profiles/{uid}/job_listings/{identityHash}`. Direct client-side mutation via `firebase/firestore` would either require loosening security rules or trigger permission failures.

### Decision
All CRUD and lifecycle operations for job listings (`GET /api/jobs`, `PATCH /api/jobs/:identityHash`, `POST /api/jobs/:identityHash/archive`) MUST execute exclusively through Express server routes utilizing the privileged **Firebase Admin SDK** (`src/server/api/lib/firestore-admin.ts` which exports `adminDb`).

### Rationale
- **Security Compliance**: Keeps Firestore rules locked down to read-only or server-managed access for pipeline entities.
- **Consistency with Existing Services**: Aligns directly with `src/server/agents/job-finder/` and `src/server/api/routes.ts` where Artemis persists discoveries.
- **Single Source of Truth**: Data sanitation (e.g. trimming notes, auto-setting `appliedDate`, verifying `identityHash`) occurs on the server before database commits.

### Alternatives Considered
- *Client-side direct Firestore writes (`updateDoc`)*: Rejected due to security rule violations and lack of centralized server validation.
- *Firestore Triggers (Cloud Functions)*: Rejected to adhere to the localhost-first, lightweight Express architecture outlined in `AGENTS.md`.

---

## 2. Client-Side Hydration & Optimistic UI Pipeline

### Context
The Kanban board requires fluid card movement across stages (`inbox`, `saved`, `applied`, `interviewing`, `offer`) with immediate sensory feedback (0ms perceived lag). Waiting for a network round-trip on every drag event would cause UI stutter and break user focus.

### Decision
Implement a custom React hook `useJobPipeline` (`src/client/hooks/useJobPipeline.ts`) that:
1. Fetches listings on mount via `GET /api/jobs` and populates local state.
2. Applies **optimistic UI updates**: card state transitions immediately in memory.
3. Issues a background `PATCH /api/jobs/:identityHash`. If the server rejects (e.g. network disconnect or 500 error), the hook automatically rolls back the card to its previous stage and emits an error notification toast.
4. Auto-stamps `appliedDate: new Date().toISOString()` when transitioning to the `applied` stage if not previously populated.
5. Listens to / coordinates with `POST /api/jobs/discover` so that newly discovered jobs trigger an invalidation and re-fetch.

### Rationale
- High performance, 60fps micro-interactions consistent with Azure Minimalist standards.
- Decouples component rendering from raw `fetch` logic per Constitution Principle IV (Continuous Refactoring & Decomposition).

### Alternatives Considered
- *TanStack Query / SWR*: Rejected to keep client dependencies minimal, leveraging the existing pattern established by `useJobFeed.ts` and `useOnboarding.ts`.

---

## 3. LangGraph Copilot Contract (`jobContext` Injection)

### Context
The "Discuss with Atlas in Chat" button previously only injected a generic text prompt into client-side `chatStore`. Atlas’s underlying LangGraph supervisor (`src/server/agents/account-partner/AccountPartner.ts`, `SupervisorWorkflow`) lacked a formal schema to ingest structured job details into turn state.

### Decision
Extend the `POST /api/chat` request body and LangGraph turn context with an optional `jobContext` schema:

```typescript
export interface JobContextPayload {
  identityHash: string;
  title: string;
  company: string;
  location?: string;
  salaryBand?: string;
  scoringDetails?: {
    compositeScore: number;
    keyRationales?: string[];
  };
  descriptionSnippet?: string;
}
```

When present in the turn input:
- The Express route validates the schema.
- The supervisor node injects a dedicated system reminder into the LLM context:
  > *"The user is consulting you on the {title} position at {company} ({compositeScore}% fit). Ground your responses in their profile fit, interview prep, or resume positioning for this specific role."*

### Rationale
- Delivers on Constitution Principle II (LLM Engineering Rigor): Upstream context is explicitly passed downstream via structured schemas rather than asking the LLM to parse unstructured prompt text.

---

## 4. Dealbreaker Feedback & Long-Term Memory Synthesis

### Context
When candidates archive a role, they select structured reason chips (Location, Comp, Tech, Company, Level, Closed, Culture) and optionally enter freeform nuance notes. This feedback must update both deterministic gates and semantic memory.

### Decision
Implement a two-pronged feedback processor in `POST /api/jobs/:identityHash/archive`:
1. **Deterministic Exclusions (Zero LLM)**:
   - `company` $\rightarrow$ appends company name to `user_profiles/{uid}.searchBrief.targetCompanies.exclusions`.
   - `location` $\rightarrow$ appends location string to `searchBrief.location.exclusions`.
   - `tech` $\rightarrow$ appends extracted technology/tool to `searchBrief.skillsAndTools.exclusions`.
2. **Semantic Memory (Mem0)**:
   - If freeform notes or reason chips are provided, call `memoryService.add(threadId, feedbackText)` to store the dealbreaker fact (e.g. *"Candidate rejects roles with heavy travel or on-call rotations"*).
3. **Status Update**:
   - Sets `presentationStatus: 'DISMISSED'` and `stage: 'archived'` in Firestore so the candidate deduplication gate permanently excludes the posting.

### Rationale
- Zero LLM tokens spent for deterministic exclusions; Mem0 provides natural language semantic retrieval during career coaching conversations with Atlas.

---

## 5. UI Component Promotion & Reusability Strategy

### Context
High-fidelity mock components and unit tests were built and committed on branch `009-artemis-jobs-tracker`:
- `src/client/components/views/JobsView.tsx`
- `src/client/components/jobs/KanbanCard.tsx`
- `src/client/components/jobs/KanbanColumn.tsx`
- `src/client/components/jobs/JobDetailDrawer.tsx`
- `src/client/components/jobs/ArchiveJobModal.tsx`
- `src/client/mocks/jobMocks.ts`

### Decision
Promote these components directly by substituting `MOCK_TRACKED_JOBS` with the live `useJobPipeline()` hook. Preserve 100% of existing CTAs, Azure Minimalist styling tokens, animations, and modal workflows. Move mock fixtures into `src/client/mocks/` for Vitest testing only.

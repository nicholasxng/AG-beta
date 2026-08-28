# Data Model: Artemis Job Application Tracker & Pipeline Integration

**Feature Directory**: `specs/AGY-158-artemis-jobs-tracker`  
**Date**: 2026-08-28  
**Status**: Completed  

---

## 1. Entity Definitions

### TrackedJobApplication
The aggregate root stored in Firestore at `user_profiles/{uid}/job_listings/{identityHash}`. Formally extends `DiscoveredJobListingSchema` from `src/shared/types.ts` with candidate application lifecycle tracking.

```typescript
// Inherited base fields from DiscoveredJobListing (all required):
// - identityHash: string (SHA-256 canonical hash, Firestore document ID)
// - candidateId: string (UID of the candidate)
// - title: string (Original job title)
// - normalizedTitle: string (Standardized title)
// - company: string (Company name)
// - location: { city?: string; state?: string; country?: string; isRemote: boolean; arrangement?: 'remote' | 'hybrid' | 'onsite' }
// - level: SeniorityLevel ('senior' | 'staff' | 'principal' | 'lead' | 'junior' | 'mid' | 'unspecified')
// - applicationUrl: string (Validated direct ATS link)
// - canonicalUrl: string (Canonical job URL)
// - reqId?: string
// - source: { type: 'DIRECT_ATS' | 'SEARCH_GROUNDED'; atsProvider?: 'greenhouse' | 'lever' | 'ashby'; sourcePlatform: string }
// - publishedAt: string | null
// - sourceModifiedAt?: string | null
// - retrievedAt: string (ISO 8601)
// - verifiedAt: string (ISO 8601)
// - descriptionText: string (Sanitized job description)
// - publishedSalary?: { raw: string; min?: number; max?: number; currency?: string; period?: 'year' | 'month' | 'hour' }
// - scoringDetails: {
//     compositeScore: number (0-100);
//     rawSumScore: number;
//     rawSumWeight: number;
//     dimensions: {
//       roleAlignment: DimensionScore;
//       technicalCompetencies: DimensionScore;
//       locationArrangement: DimensionScore;
//       compensationFit: DimensionScore;
//       culturalFit: DimensionScore;
//     };
//     dealbreakerVectorApplied: string[];
//     backgroundFit?: { strengths: string[]; gaps: string[] };
//   }
// - presentationStatus: 'PENDING_PRESENTATION' | 'PRESENTED' | 'DISMISSED' | 'APPLIED'

// Additive Extension Schema
export const TrackedJobApplicationSchema = DiscoveredJobListingSchema.extend({
  stage: z.enum(['inbox', 'saved', 'applied', 'interviewing', 'offer', 'archived']),
  userNotes: z.string().optional(),
  targetSalary: z.string().optional(),
  interviews: z.array(InterviewRoundSchema).optional(),
  checklist: z.array(ApplicationChecklistItemSchema).optional(),
  appliedDate: z.string().optional(),            // ISO 8601 timestamp (or YYYY-MM-DD date)
  lastUpdated: z.string().optional(),            // ISO 8601 timestamp
  isUnread: z.boolean().optional(),              // True for newly discovered jobs in Inbox
  contactName: z.string().optional(),            // Recruiter/Hiring Manager contact name
  contactRole: z.string().optional(),            // Contact title/role
  backgroundFit: BackgroundFitSchema.optional(), // Dual supported at root or scoringDetails.backgroundFit
});

export type TrackedJobApplication = z.infer<typeof TrackedJobApplicationSchema>;

export interface DimensionScore {
  score: number;                   // 0–20 (Per-dimension cap: 5 dimensions × 20 = 100 max composite)
  weightUsed: number;              // 0.0–20.0
  rationale: string;               // Gemini explanation
  evidenceFieldRefs: string[];     // Citations from JD
}
```

### InterviewRound
Child entity representing milestones in the interview loop.

```typescript
export interface InterviewRound {
  id: string;                      // Unique round ID (e.g. UUID or nanoid)
  name: string;                    // e.g. "Recruiter Screen", "System Design", "Onsite Loop"
  date?: string;                   // Target date (YYYY-MM-DD)
  interviewerName?: string;        // Name or role of interviewer
  status: 'scheduled' | 'completed' | 'cancelled' | 'pending';
  notes?: string;                  // Specific round prep or feedback
}
```

### ApplicationChecklistItem
Candidate task checklist for a specific role.

```typescript
export interface ApplicationChecklistItem {
  id: string;                      // Unique item ID
  task: string;                    // e.g. "Tailor resume for healthcare infra", "Send follow-up email"
  completed: boolean;
}
```

### ArchiveFeedback
Payload capturing candidate feedback on dismissal.

```typescript
export interface ArchiveFeedback {
  reasonChips: string[];           // 'location' | 'comp' | 'tech' | 'company' | 'level' | 'closed' | 'culture'
  note?: string;                   // Freeform nuance
  updateMemory: boolean;           // True to encode into SearchBrief / Mem0
  permanentDelete: boolean;        // True for hard removal rather than archive
}
```

### JobContextPayload
Cross-context handoff schema for Atlas copilot chat invocation (`POST /api/chat`).

```typescript
export interface JobContextPayload {
  identityHash: string;
  title: string;
  company: string;
  location?: string;
  salaryBand?: string;
  compositeScore?: number;
  keyRequirements?: string[];
  keyRationales?: string[];
  backgroundFit?: {
    strengths: string[];
    gaps: string[];
  };
  descriptionSnippet?: string;
}
```

---

## 2. State Machine & Transitions

```text
       ┌──────────────┐
       │    Inbox     │ (Default on discovery)
       └──────┬───────┘
              │ (Triage: drag or select)
              ▼
       ┌──────────────┐
       │    Saved     │
       └──────┬───────┘
              │ (Submit application -> auto-set appliedDate)
              ▼
       ┌──────────────┐
       │   Applied    │
       └──────┬───────┘
              │ (Recruiter contact)
              ▼
       ┌──────────────┐
       │ Interviewing │
       └──────┬───────┘
              │ (Final loop cleared)
              ▼
       ┌──────────────┐
       │    Offer     │
       └──────────────┘
              ▲
              │ (Any active stage can transition to Archived via Archive modal)
              ▼
       ┌──────────────┐
       │   Archived   │ (presentationStatus: 'DISMISSED')
       └──────────────┘
```

### Validation Rules
1. **Transition to `applied`**: If `appliedDate` is undefined, the system auto-stamps it with `new Date().toISOString()`.
2. **Transition to `archived`**: Must set `presentationStatus = 'DISMISSED'` so Artemis's deterministic duplicate check permanently filters it.
3. **Rollback Guarantee**: Client preserves `previousStage`. If server response is not `200 OK`, card returns to `previousStage`.

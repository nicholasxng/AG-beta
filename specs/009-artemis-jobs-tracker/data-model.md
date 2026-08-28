# Data Model: Artemis Job Application Tracker & Pipeline Integration

**Feature Directory**: `specs/009-artemis-jobs-tracker`  
**Date**: 2026-08-28  
**Status**: Completed  

---

## 1. Entity Definitions

### TrackedJobApplication
The aggregate root stored in Firestore at `user_profiles/{uid}/job_listings/{identityHash}`. Extends `DiscoveredJobListingSchema` with application lifecycle tracking.

```typescript
export interface TrackedJobApplication {
  // Core Artemis Discovered Fields
  identityHash: string;            // SHA-256 canonical hash (Document ID)
  title: string;                   // Posting title
  normalizedTitle: string;         // Standardized title (e.g. "Staff Technical Program Manager")
  company: string;                 // Company name
  location: {
    city?: string;
    state?: string;
    country?: string;
    isRemote: boolean;
    arrangement: 'remote' | 'hybrid' | 'onsite';
  };
  publishedSalary?: {
    raw?: string;
    min?: number;
    max?: number;
    currency?: string;
    period?: 'hourly' | 'monthly' | 'yearly';
  };
  applicationUrl: string;          // Verified direct ATS link
  source: {
    type: 'DIRECT_ATS' | 'SEARCH';
    atsProvider?: 'greenhouse' | 'lever' | 'ashby' | 'unknown';
    sourcePlatform?: string;
  };
  descriptionText: string;         // Cleaned JD text
  level?: 'entry' | 'mid' | 'senior' | 'lead' | 'staff' | 'principal' | 'executive' | 'unknown';
  scoringDetails: {
    compositeScore: number;        // 0–100 integer
    dimensions: {
      roleAlignment: DimensionScore;
      technicalCompetencies: DimensionScore;
      locationArrangement: DimensionScore;
      compensationFit: DimensionScore;
      culturalFit: DimensionScore;
    };
    dealbreakerVectorApplied: string[];
    backgroundFit?: {
      strengths: string[];
      gaps: string[];
    };
  };
  presentationStatus: 'PENDING_PRESENTATION' | 'PRESENTED' | 'DISMISSED' | 'APPLIED';
  discoveredAt: string;            // ISO 8601

  // Candidate Tracking Fields (Additive)
  stage: 'inbox' | 'saved' | 'applied' | 'interviewing' | 'offer' | 'archived';
  userNotes?: string;              // Candidate's private Markdown notes
  interviews?: InterviewRound[];   // Scheduled and completed rounds
  checklist?: ApplicationChecklistItem[]; // Action items
  appliedDate?: string;            // ISO 8601 timestamp auto-stamped on transition to applied
  lastUpdated: string;             // ISO 8601 timestamp
  isUnread?: boolean;              // True for freshly discovered roles in Inbox
}

export interface DimensionScore {
  score: number;                   // 0–100
  weightUsed: number;              // 0.0–1.0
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
  status: 'scheduled' | 'completed' | 'cancelled';
  notes?: string;                  // Specific round prep or feedback
}
```

### ApplicationChecklistItem
Candidate task checklist for a specific role.

```typescript
export interface ApplicationChecklistItem {
  id: string;                      // Unique item ID
  text: string;                    // e.g. "Tailor resume for healthcare infra", "Send follow-up email"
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

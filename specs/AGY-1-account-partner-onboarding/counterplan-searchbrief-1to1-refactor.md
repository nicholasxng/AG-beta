# Counter-Plan: SearchBrief 1:1 Refactor (artifact IS the model)

**Status**: Approved with user decisions — chat-first maintenance, deferral rider + session-start revisit, split-screen pane rider; §10 ground-truth layout transcribed from the JackAndJill screenshot
**Applies to**: [AGY-1 Account Partner Onboarding](./spec.md) SearchBrief storage shape (current 4×4 matrix)
**Counter to**: AGY's draft "SearchBrief bespoke 1:1 schema" plan (`~/.gemini/antigravity/brain/3f13548c-16a8-467d-8218-35126060cc5c/implementation_plan.md`): 7 sections, all sub-fields as `SearchBriefSignal[]` (scalars as arrays), hard stops commented-but-not-modeled, per-category merge rewrite

---

## 1. Thesis

The 4×4 matrix (location/compensation/culture/role × excellent/good/borderline/not_a_fit) was **invented by the AGY-1 spec author** with zero reference to the user's real artifact (`spec.md:97` US4, `spec.md:163` FR-016.1, `data-model.md:12-14`). The interview protocol already IS "Jack & Jill vectors" (`docs/adr/001-search-brief-extraction.md:3`) — only the storage shape was abstracted into a generic grid. This was a requirements-capture failure at spec time, not an engineering necessity.

The user's instinct is correct: **the artifact IS the model.** Refactor to a 1:1 copy of the Jack & Jill document (8 blocks). It is NOT hard — a mechanical data-shape refactor (~2-4 focused sessions, ~350-450 lines across ~10 files + tests). No fit-scoring consumer exists — `searchBrief` is read only by the casualChatNode LLM prompt, the UI editor, the sync/tombstone route, and finalize seeding — i.e., a **display + prompt contract**, so blast radius is small and hard-stop semantics are prompt-only today.

**Do it now** (narrowest window): branch unmerged, no scoring consumer locked onto the matrix shape yet.

**Verdicts**: Backend Architect — approve with conditions; Data Engineer — approve with changes; PM — "re-contract, not rework"; AI Engineer — 9-item change list (+ user-approved deferral rider + split-screen pane = 11 items).

---

## 2. Open Questions

| # | Question | Recommendation | Owner |
|---|---|---|---|
| OQ1 | Overview paragraph provenance + editability | **Synthesize at finalize from the FULL profile snapshot (`name`, `experience`, `skills`, `nextRole`, `sectors`, `environment`, `motivations`) at temp 0 (deterministic), provenance `'ai'`** — the Jack & Jill overview is an executive summary weaving experience + skills + seniority + next role + culture together, not just motivations/intangibles. MUST be visible at the top of the SearchBrief view AND editable in ProfileEditor (manual edit → provenance `'user'`). Shipping it invisible regresses user agency. | PM |
| OQ2 | `fitCalibration.notAFit` consistency owner | **Prompt contract now** ("keep notAFit consistent with per-section exclusions"); a future scoring engine can hard-enforce. No per-signal flags. | PM |
| OQ3 | Sequencing vs the open must-fix backlog | Refactor **absorbs** the 3 stale tests + 8 vacuous placeholders (they live in rewrite scope: `mergeSearchBrief.test.ts`, `Scenarios.test.ts`, `SearchBriefMatrix.test.tsx`) and the legacy `string[]` crash + 5-of-7 seeding (both inside refactor items #2/#5). Independent leftovers: lint dead import (`useOnboardingUpload.tsx:7`, trivial), Apply/Decline false affordance (`ChatInterface.tsx:122-148`), `_pendingOverrides` hack (`AccountPartner.ts:281-283`), thinking-out-loud comments, `AddSignalModal` evidence gap — ride along in the same session. | PM |
| OQ4 | Old 4×4 docs in Firestore | **Re-seed from raw vectors, don't cell-transform** (see §7). Lazy read-time migration + `schemaVersion`; single document, single user — fresh-start acceptable. | Data |

---

## 3. Architecture (Topology & Flow)

Unchanged graph topology — this is a shape swap inside the existing pipeline, not a new pipeline:

1. Interview loop (`generateQuestion` → `semanticGate` → `clarify` → `recordAndAdvance`, `AccountPartner.ts:743-780`) — **zero changes**; writes `vectors`/`active_vector`/`interview_turn_count` only
2. Synthesis node: LLM emits `searchBriefDeltas` against the **new zod schema** (7 sections × sub-fields, scalar `set` op for `minimum`/`levelFloor`) — schema + prompt MUST change together (structured output is schema-enforced; prompt-only change fails silently)
3. `mergeSearchBrief`: descriptor-table-driven (shape-agnostic engine); tombstones re-keyed `{category, subCategory, text}`; `PendingOverride` loses `fitLevel`
4. `finalizeProfile` seeding: rewritten vector→`{section, subField, kind: 'array'|'scalar'}` mapping, shares the descriptor table; overview synthesized from the **full profile snapshot** (not just motivations/intangibles)
5. casualChat diff walk + profile-sync tombstone derivation: descriptor-table walks (today hardcoded 4×4 loops — **silent-death traps** if left: chat works but changes stop saving)
6. UI: bespoke sectioned editor (replaces matrix)

### Message/SSE pipeline — untouched
SSE tag filter (`onboarding.ts:386-401`, tags set at `AccountPartner.ts:262`), mock resume paths, transport routes, `useProfileSync`/`ChatStore`/`useChatManager` — all shape-agnostic, survive.

---

## 4. Data Contracts

```typescript
// NEW SearchBrief — 1:1 with the Jack & Jill document
interface SearchBrief {
  schemaVersion: 2;
  overview: { text: string; provenance: 'ai' | 'user'; evidence?: string; updatedAt: string }; // BLOCK 1 — narrative paragraph
  targetSectors:      { ideal: Signal[]; openTo: Signal[]; exclusions: Signal[] };              // BLOCK 2
  targetCompanies:    { similarTo: Signal[]; wouldLike: Signal[]; exclusions: Signal[] };       // BLOCK 3
  targetJobs:         { exampleRoleTitles: Signal[]; levelFloor: Scalar; exclusions: Signal[] }; // BLOCK 4 — levelFloor HARD, scalar
  location:           { mustHave: Signal[]; wouldLike: Signal[]; exclusions: Signal[] };         // BLOCK 5
  compensation:       { minimum: Scalar; expected: Signal[] };                                   // BLOCK 6 — minimum HARD, scalar
  skillsAndTools:     { wantsToWorkWith: Signal[]; exclusions: Signal[] };                       // BLOCK 7
  fitCalibration:     { excellent: Signal[]; good: Signal[]; borderline: Signal[]; notAFit: Signal[] }; // BLOCK 8
}

interface Signal { text: string; provenance: 'ai' | 'user'; evidence?: string }
interface Scalar { value: string; provenance: 'ai' | 'user'; updatedAt: string }   // last-writer-wins + provenance-upgrade

// Deltas (synthesis node output) — UNIFORM wire object, NO discriminated union
// Gemini structured output can hallucinate/stumble on union member field names
// (text vs value). One flat shape; `text` carries the scalar value on 'set';
// the backend descriptor table routes into array vs scalar.
type Delta = { category: Section; subCategory: SubField;
               type: 'add' | 'remove' | 'set'; text: string; evidenceQuote?: string }

// Tombstones (re-keyed)
interface Removed { category: Section; subCategory: SubField; text: string }

// Descriptor table — SINGLE SOURCE OF TRUTH for merge / seeding / diff walk / tombstone walk / UI
const SEARCH_BRIEF_DESCRIPTOR = {
  targetSectors:     { array: ['ideal', 'openTo', 'exclusions'] },
  targetCompanies:   { array: ['similarTo', 'wouldLike', 'exclusions'] },
  targetJobs:        { array: ['exampleRoleTitles', 'exclusions'], scalar: ['levelFloor'] },
  location:          { array: ['mustHave', 'wouldLike', 'exclusions'] },
  compensation:      { array: ['expected'], scalar: ['minimum'] },
  skillsAndTools:    { array: ['wantsToWorkWith', 'exclusions'] },
  fitCalibration:    { array: ['excellent', 'good', 'borderline', 'notAFit'] },
} as const;

// Hard stops = FIELD POSITION, not per-signal flags:
//   exclusions (all sections), compensation.minimum, targetJobs.levelFloor
// Rendering: badge in UI; prompt contract for consistency with fitCalibration.notAFit.
```

---

## 5. Change List (11 items)

| # | Change | Where | Class | Effort |
|---|---|---|---|---|
| 1 | New bespoke `SearchBrief` + zod schemas; `searchBriefRemoved` re-keyed `{category, subCategory, text}` | `types.ts:31-105` | must change | M |
| 2 | Descriptor-table-driven merge; tombstones re-keyed; `PendingOverride` loses fitLevel | `lib/mergeSearchBrief.ts` (+ `ChatInterface.tsx:131` copy) | must change | L |
| 3 | Delta schema: uniform wire object `{category, subCategory, type: 'add'\|'remove'\|'set', text, evidenceQuote?}` — **no discriminated union** (Gemini structured output robustness); `text` carries scalar value on `'set'` | `AccountPartner.ts:129-136` | must change | S |
| 4 | Synthesis prompt: enumerate sections/sub-fields, scalar semantics ("won't go below $150k" → `minimum`), hard-stop rules | `AccountPartner.ts:243-256` | must change | S |
| 5 | Seeding mapping rewrite: vector→`{section, subField, kind}`; scalar assignment; **overview synthesis input = FULL profile snapshot** (name, experience, skills, nextRole, sectors, environment, motivations); fixes 5-of-7 bug | `AccountPartner.ts:569-609` | must change | M |
| 6 | Diff walk via descriptor table (today: dead 4×4 loop → silently empty addedSignals) | `AccountPartner.ts:657-671` | must change (silent trap) | S-M |
| 7 | Tombstone derivation via descriptor table (today: dead loop → removals never persist) | `onboarding.ts:519-545` | must change (silent trap) | S-M |
| 8 | Sectioned card document UI — **`SearchBriefView`**: overview banner at top, then stacked/2-column cards per section (Target Sectors, Companies, Jobs, Location, Compensation, Skills, Fit Calibration); red hard-stop badges (exclusions / minimum / levelFloor) + amber affordance for scalars; scalar inputs for minimum/levelFloor; `SignalPill`/`AddSignalModal` (`evidence: 'Manual entry'`), `ProfileEditor.tsx:76-92,123-127`, `mockData.ts:13-18` | `SearchBriefMatrix.tsx` → `SearchBriefView.tsx` | must change | L |
| 9 | Tests: rewrite `mergeSearchBrief.test.ts`, `Scenarios.test.ts`, `SearchBriefMatrix.test.tsx`; ADD 4 missing coverages (§6) | test files | must change | M |
| 10 | **Deferral rider (user-approved):** "can we talk about this later" no longer burns turns or silently drops — gate recognizes deferral intent, clarify acknowledges + moves on, vector marked `'deferred'`, finalize skips it (section stays empty for the chat/editor to fill). **Phase 2 IN SCOPE:** on chat resume, partner naturally invites ONE empty section per session (`findEmptySections` + once-per-session `askedTopics` flag). See §6A | `AccountPartner.ts` gate schema + prompt (:418-430), clarify prompt (:490-505), `recordAndAdvance` (:517-540), vector status union (:95), finalize profile record, casualChat synthesis prompt, `/chat/resume` hook | must change (rider) | S-M |
| 11 | **Split-screen brief pane (user-approved):** chat session shows a live document pane (right side) mirroring the SearchBrief as a rendered document — the living mirror of the conversation, per the JackAndJill ground-truth layout (§10). Read-only reflection (badge per §10.2); updates as deltas merge; recently-changed sections highlighted (subtle, §10.6). **Also: `[Formatted | Raw]` toggle requires `serializeBriefToMarkdown()` (pure fn, ~40 lines, tested) — the brief is structured data, Raw view renders it as `search_brief.md`.** Manual edits live in the `SearchBriefView` editor, not this pane | `ChatInterface.tsx` layout, new `SearchBriefPane.tsx`, `serializeBriefToMarkdown.ts`, profile-sync subscription | must change (UI rider) | S-M |

**Leave alone (verified shape-agnostic)**: graph topology/routing (`:743-780`), interview loop nodes, SSE filter (`onboarding.ts:386-401`), `ingestResumeNode`, `performSmartMerge` (`:800-841`), upload/init/message/history/reset routes, `useProfileSync`/`ChatStore`/`useChatManager`, mock resume paths, `onboardingWorkflow.test.ts`, `onboarding.test.ts`, `workflow.api.test.ts`, all e2e specs.

**Chat-first consequence (user decision)**: because life-change updates happen conversationally in casual chat, items #4 (synthesis prompt), #6 (diff walk — surfacing "here's what I changed" in chat), #7 (tombstone walk — removals persist), and the Phase 2 session-start revisit are the **critical path** — not the editor UI. The editor is the manual-corrections fallback; chat is the product.

**Total**: ~2-3 focused sessions (merge machinery + UI are the big items). The interview loop is untouched — the meet & greet keeps working end-to-end while the shape swaps underneath it.

---

## 6. Test & Verification Plan

**Survive untouched**: `onboardingWorkflow.test.ts` (zero searchBrief refs), `onboarding.test.ts` (workflow mocked, payloads lack searchBrief), `workflow.api.test.ts`, all 3 e2e specs (fully mocked, zero shape assertions — keep as UI smoke, they cannot see real data).

**Rewrite**: `mergeSearchBrief.test.ts`, `Scenarios.test.ts` (scenarios 1/2/3/6/13), `SearchBriefMatrix.test.tsx`.

**Add (currently missing coverage)**:
1. Finalize seeding produces a new-shaped brief from complete vectors (existing finalize test is vacuous `expect(true).toBe(true)` at `onboardingWorkflow.test.ts:471`)
2. casualChat diff walk on the new shape (addedSignals)
3. Profile-sync tombstone derivation → `{category, subCategory, text}`
4. Synthesis schema accepts new deltas, rejects old `{category, fitLevel}` (contract test)
5. Profile editor renders/edits the new shape (integration layer with mocked new-shape structured output — NOT the e2e, which mocks SSE and never runs the graph)
6. Legacy 4×4 doc migrates at read time (lazy migration unit test)
7. **Post-onboarding maintenance (primary flow — "life changes"): the user updates the brief by TALKING to Atlas in casual chat (deltas merge conversationally, changes surface via the diff walk); the Profile Editor is the manual-corrections surface for direct edits, which persist and Atlas stops re-adding manually-removed signals** (chat-first, per user; editor secondary)
8. **Deferral (rider): user says "can we talk about this later" → Atlas acknowledges and moves on (no re-ask loop), vector is marked `'deferred'`, finalize skips it, and that section stays empty in the brief for the chat/editor to fill later**
9. **Session-start revisit (rider Phase 2): on chat resume, the partner naturally invites ONE empty section (deferred or stale) — `findEmptySections` detects, once-per-session `askedTopics` flag prevents nagging, no fires during onboarding**
10. **Split-screen pane (UI rider): the chat session renders the brief as a live document pane beside the conversation; it reflects merged deltas and highlights recently-changed sections (read-only — edits stay in the editor)**

## 6A. Deferral rider (Item #10) — design

- `vector.status` union (`AccountPartner.ts:95`) gains `'deferred'`.
- **Gate** (`semanticGateNode`): `gateSchema` (`:418-430`) adds `is_deferred: z.boolean()` — "true if the user wants to postpone this question (e.g. 'let me think about it', 'can we talk about this later')". Prompt instructs: deferral intent overrides `is_complete: false`.
- **Clarify** (`clarifyNode` prompt, `:490-505`): if `is_deferred`, output a graceful acknowledgment ("no problem, we'll come back to it — you can also edit your brief anytime") instead of re-asking. No follow-up question.
- **Record & advance** (`recordAndAdvanceNode`, `:517-540`): on `is_deferred`, set vector `status: 'deferred'`; `unaskedVectors` filtering already excludes `'deferred'` → interview advances and can still complete.
- **Finalize** (`:587` seeding guard `status === 'complete'`): deferred vectors already skipped — section stays empty, which the maintenance flow (#7) fills. Additionally record `deferredTopics: string[]` on the profile so the data isn't lost and casual chat can reference it.
- **Session-start revisit (Phase 2)**: see the IN-SCOPE design below.
- **Phase 2 (IN SCOPE, user-approved): session-start natural revisit.** Every time the user logs back in and chat resumes (`/chat/resume`, `routes.ts:359`), the partner scans for empty sections and asks about ONE of them *naturally* at session start. **Not time-based — the trigger is deterministic (session start), so it's simpler than a scheduler, and it unifies two use cases**: deferred-during-onboarding AND went-stale-months-later (life changes) both surface as "empty section in the brief", detected via the descriptor table (`findEmptySections(brief)` — pure, ~10 lines, no LLM).
  - **Injection**: casualChat synthesis prompt gets one context line listing empty sections + the reason they're empty (deferred topic → "the user deferred this during onboarding"; otherwise → "never populated"); LLM phrases it naturally as an invitation, one topic max, in Jack & Jill document order.
  - **Once-per-session**: tiny `askedTopics` flag keyed by thread/session (e.g., on the profile or session doc) — fires at most once per session, never nags mid-conversation.
  - **Guard**: only fires in casual-chat sessions after finalize — never during onboarding, never during the onboarding interview loop.
  - **Size**: ~50-80 lines + 1-2 tests (empty-section scan, once-per-session semantics).

**Final smoke**: one dev-environment live onboarding run with a real resume against the swapped schema (single-user localhost — a real Gemini run is cheap and is the ultimate end-to-end proof). Then full `npm test` + `npm run lint` gates.

---

## 7. Migration (legacy 4×4 docs)

**Re-seed from raw vectors — do NOT cell-transform.**
- Cell-transform is lossy: `location.excellent`→`mustHave`/`wouldLike` is ambiguous; `culture.excellent` has no home; `minimum`/`levelFloor` aren't expressible as array deltas.
- Raw interview vectors still live in the checkpoint (`state.vectors`) — re-seeding from them via the rewritten finalize mapping (§5 #5) is lossless in the direction that matters.
- `schemaVersion: 2` field; lazy read-time migration; `searchBrief` already has zero scoring consumers, so migration correctness = prompt/UI correctness.
- Single document, single user — fresh-start (empty brief → next synthesis pass rebuilds) is an acceptable fallback.

---

## 8. NOT Doing

- No fit-scoring engine (hard-stop semantics remain prompt + UI-level; scoring can hard-enforce later)
- No per-signal `hardStop` flags (hard stops are derived from field position)
- No cell-transform migration of stored 4×4 data (re-seed from vectors instead)
- No change to the meet & greet interview loop, questions, routing, or UX
- No re-interview / "re-run onboarding" flow (user explicitly declined — life changes are handled **chat-first** in casual chat; the editor is the manual-corrections surface)
- No `fitLevel` anywhere in the new shape (matrix vocabulary retired)
- No change to the Mem0 extraction pipeline (separate workstream, already fixed)

---

## 9. Risks

| Risk | Mitigation |
|---|---|
| Silent dead loops (diff walk, tombstone walk) → "chat works but nothing saves" | Items #6/#7 are descriptor-table walks; covered by new tests #2/#3 |
| Deferral unanswered → 15-turn re-ask burn, then silent drop | Item #10: gate `is_deferred` + clarify acknowledgment + `'deferred'` status; `deferredTopics` recorded on profile |
| Mid-swap validation failures: zod rejects old-shape deltas → background update silently fails | Swap schema + prompt + merge atomically; dev live-run smoke before UI lands |
| Persisted old-shape docs meeting new code | Lazy read-time migration + unit test #6 |
| Overview paragraph ships without a visible/editable home | OQ1 — hard requirement, not optional |
| Scalar deltas unhandled by merge (arrays-only mindset) | Uniform `set` delta (text carries value) + provenance-upgrade, routed by descriptor table |
| Gemini hallucination on discriminated-union delta schemas | Uniform wire object, no unions (§4) — one flat shape the LLM can't mis-route |

---

## 10. UI Structural Specification: `SearchBriefPane` (from Ground Truth Screenshot)

*Transcribed from the reference Jack & Jill interface for implementers without visual image access:*

### 1. Window Layout & Geometry
* **Split-Screen Ratio**: 
  * Left: Collapsible app navigation bar (~200px)
  * Center: Live chat conversation stream (`ChatInterface.tsx`, flex-1, ~50-55% width)
  * Right: Dedicated document pane (`SearchBriefPane.tsx`, ~45-50% width, full height with independent vertical scroll)
* **Surface Styling**: Clean high-contrast white background (`bg-white`), neutral borders (`border-l border-neutral-200`), spacious document padding (`p-6` to `p-8`).

### 2. Pane Header & Controls
* **Breadcrumb Navigation** (Top-Left): `Documents > search_brief.md` in muted medium-weight text (`text-xs font-medium text-neutral-500`).
* **Header Controls** (Top-Right):
  * **View Mode Toggle**: Segmented control pill `[ Formatted | Raw ]` (`Formatted` active by default).
  * **Status Badge**: Small pill badge `🔒 Read-only` (muted gray background, neutral text, lock icon).

### 3. Metadata Callout Banner
* **Container**: Full-width bordered card at the top of the document (`rounded-md border border-neutral-200 bg-neutral-50/70 p-3 mb-6`).
* **Typography**: Compact, monospace-inspired or small body font (`text-xs text-neutral-600 leading-relaxed font-mono`).
* **Literal Text**:
  ```text
  description: The durable truth about what this candidate wants from their next role. Paragraphs carry the nuance, lists grade the fit; only Exclusions lines, the compensation Minimum, and the Target jobs Level floor are hard stops. Every search starts from this doc, so keep it current.
  ```

### 4. Document Heading & Overview Narrative
* **Document Title**: `Search Brief` in prominent bold header (`text-xl font-bold text-neutral-900 tracking-tight mb-3`).
* **Overview Paragraph**: Executive summary synthesizing experience, seniority, domain, and career goals into a cohesive 3–4 sentence block (`text-sm text-neutral-800 leading-relaxed mb-6`).

### 5. Section Rhythm & Structure (Blocks 2–8)
Every section follows an identical, strict 3-part layout:
1. **Section Heading**: Clean bold title (`text-base font-semibold text-neutral-900 mt-6 mb-2`), e.g., `Target sectors`, `Target companies`, `Target jobs`, `Location`, `Compensation`, `Skills and tools`, `Fit calibration`.
2. **Context / Nuance Paragraph**: Qualitative prose explaining the "why" and strategic framing (`text-sm text-neutral-700 leading-relaxed mb-2.5`).
3. **Structured Bullet List**:
   * Standard bulleted list (`list-disc pl-5 space-y-1.5 text-sm text-neutral-800`).
   * Each bullet begins with a **bold key prefix** followed by a colon:
     * `• **Ideal:** Mobile Gaming, Digital Health, High-growth Tech, Enterprise SaaS`
     * `• **Open to:** FinTech, E-commerce, Sales Operations`
     * `• **Exclusions:** Consultancies, Agencies, Non-technical industries` *(Hard stop)*
     * `• **Similar to:** Apple, King, Box, Rally Health, Machine Zone`
     * `• **Would like:** Series B-D growth-stage startups...`
     * `• **Example role titles:** Staff Technical Program Manager, Principal TPM...`
     * `• **Level floor:** Senior Technical Program Manager — Mid-level and below are out.` *(Hard stop scalar)*
     * `• **Must have:** San Francisco Bay Area, Los Angeles, Sacramento, or Remote`
     * `• **Minimum:** $180,000` *(Hard stop scalar)*
     * `• **Expected:** $200,000`
     * `• **Wants to work with:** Infrastructure & DevOps, AI architecture...`
     * `• **Excellent:** ...`, `• **Good:** ...`, `• **Borderline:** ...`, `• **Not a fit:** ...` *(Hard stop)*

### 6. Live Chat Synchronization & Reactive Highlighting
* As deltas merge in real time from chat, `SearchBriefPane` updates instantly.
* Any section modified during the active turn receives a brief, subtle highlight (e.g. `bg-blue-50/50 border-blue-200 transition-colors duration-1000`) before fading back to clean white.

---

## Appendix A — Dossier-Style Writing Decision (derive-not-store)

**Status**: Approved — GO-with-exact-additions (AI Engineer, 3-pass review)
**Date**: 2026-08-14

### Decision
Atlas must write briefs in the "executive search dossier" style (narrative paragraphs + graded fit calibration). Implemented **derive-not-store**: the bullet lists are the single source of truth; the section narratives are **deterministic prose derived at render time** by a pure `deriveSectionNarrative(sectionKey, brief)` — no schema change, no migration, impossible to desync.

### What gets built
1. `[NEW] src/lib/deriveSectionNarrative.ts` (~150 lines, pure, no LLM): reads structured lists, emits executive-headhunter style paragraph; **tested fallback when `excellent/good/borderline` are empty → omit the narrative line entirely, never emit empty "Excellent:" prose**.
2. `src/components/SearchBriefPane.tsx` + `src/lib/serializeBriefToMarkdown.ts`: render narrative between heading and bullet list; overview tracked in `highlightedSections` diff logic.
3. `src/agents/account-partner/AccountPartner.ts` `finalizeProfileNode`: replace bare `primaryLlm.invoke` (:721) **in place** — inside the `if (!isMock)` guard (:703) and inside the existing try/catch (:739-741) — with `primaryLlm.withStructuredOutput(finalizeSchema).withFallbacks(...)`. `finalizeSchema` = `{ overview, fitCalibration { excellent, good, borderline } }`, converted to deltas (overview set, fitCalibration add). **Deliberate omission: `notAFit` stays seeded only from the dealbreakers vector (:653-663); OQ2 consistency is structural — the LLM cannot contradict what it cannot emit.**
4. Finalize prompt: ~15-line "Executive Headhunter" style contract only — **no few-shot exemplar injection of the user's brief (PII + contamination, rejected)** — plus archetype-grading instructions (excellent/good/borderline graded against this candidate's archetype: seniority/sector/environment, not generic adjectives).
5. casualChat diff walk: surface `overview` diffs in Recent Changes (descriptor walk excludes it today — silent gap).
6. Tests (~400-500 lines total): reshape `onboardingWorkflow.test.ts:444-510` (finalize mock `globalMockInvoke` → `mockStructuredInvoke` with structured shape; existing `notAFit[0] === 'Crypto'` assertion at :507 survives unchanged); 6 new groups — narrative determinism, serializer output (`src/lib/serializeBriefToMarkdown.test.ts` = NEW file), pane paragraphs, calibration seeding, overview-diff surfacing, empty-calibration fallback.

### Documented non-goals
- Removed-signals surfacing: AI-provenance calibration seeds removed via Profile Editor create no tombstone (`onboarding.ts:593-605` — user-provenance cells only) and may be re-added by later chat synthesis. Accepted.
- Stored-overrides-derived forward-compat: narratives derive only from the stored brief at render time, so user overrides flow through automatically; no stored-narrative migration planned.
- P2 (optional): one-line dossier-voice cross-reference in the casualChat prompt (`AccountPartner.ts:841-855`).

### Review trail
- Pass 1: AGY proposed storing narratives (4 parts) → AI Engineer: APPROVE WITH CHANGES (derive not store; reject exemplar; fold calibration into finalize; overview diff gap).
- Pass 2: AGY acceptance → NEEDS ONE MORE CORRECTION PASS (tests dropped; call mechanics lost; OQ2/archetype dropped; empty-calibration fallback; deferrals).
- Pass 3: revised plan → **GO-WITH-THESE-EXACT-ADDITIONS** (7 sentences: notAFit declaration, in-place guards, archetype grading, empty-calibration fallback as 6th test group, deferrals, style-contract anti-drift, verification-path fixes `src/lib/Scenarios.test.ts` not `tests/Scenarios.spec.ts`).
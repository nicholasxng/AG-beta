# Counter-Plan: Batch-Managed Extraction (vs. Custom Memory Extraction Agent)

**Status**: Draft — for review by plan-review harness (PM / UX / Backend)
**Applies to**: [AGY-97 Long-Term Memory](./spec.md) completion
**Counter to**: AGY's draft "Memory Extraction Pipeline Redesign" (custom `MemoryExtractionAgent` + Zod operation schema + explicit PUT/DELETE memory management)

---

## 1. Thesis

The custom-agent plan treats Mem0 as a dumb key-value store and builds an in-app LLM to do what Mem0's managed pipeline already does. The actual defect is not Mem0 — it is that we feed its extraction pipeline (`infer: true`, the default) **one bare user message at a time**, starving it of the conversational context its extraction LLM needs, so it stores near-verbatim, unfiltered records. The minimal correct fix feeds Mem0 conversation chunks as intended, plus native steering parameters. No custom agent.

**Hard constraint**: no custom LLM extraction agent. Single-user, localhost-first, velocity-optimized product. (Verdicts: AI Engineer — "SOUND WITH CHANGES"; Multi-Agent Systems Architect — "approved with one required correction and two design decisions".)

---

## 2. Open Questions

| # | Question | Recommendation | Owner |
|---|---|---|---|
| Q1 | Accept Mem0's ADD-only/linking semantics (contradictions co-exist, no overwrite)? | **Yes.** FR-004 intent is already delivered at the profile layer (`mergeSearchBrief` + tombstones — remove-old + add-new discipline). Mem0 is an unstructured recall supplement for prompt hydration (`AccountPartner.ts:316`), not the source of truth. | PM |
| Q2 | Buffer strategy: per-turn flush vs inactivity timer? | **Per-turn flush.** POST-time push of user message (durability), stream-end push of assistant reply + flush (reply is the natural flush trigger). No timers, no session machinery. | Backend |
| Q3 | Failure semantics: Mem0 add fails repeatedly? | **Bounded retry.** Keep buffer for next flush; cap ~10 messages / 2 consecutive failed flushes → drop + log. Fail-open + drop-latest is acceptable (profile lives in Firestore). | Backend |
| Q4 | Read-side recency: rank `search()` by `created_at`? | **Defer** until a stale fact is observed in a real conversation (documented trigger). Optionally add a one-line `custom_instructions` steering now ("prefer the most recent statement when facts conflict"). | PM |
| Q5 | Steering params now or only if junk persists? | **Defer `includes`/`excludes`.** Batching is the primary lever; don't stack knobs preemptively. `custom_instructions` is free — include it. | PM |
| Q6 | Amend AGY-97 spec: FR-002 partial, FR-004 deferred? | **Yes.** FR-002 approximated via `custom_categories` (string labels; no confidence/priority fields). FR-004 deferred (linking accepted; profile layer covers overwrite semantics). | PM |

---

## 3. Architecture (Topology & Flow)

Unchanged pipeline shape — this is a re-pointing of the existing chain, not a new topology:

1. User message → Express route → `session_ended` emit (non-blocking, FR-001/FR-006 preserved)
2. `events.ts` (buffer owner): per-message md5 marker written first (idempotency, lossy-on-failure bias kept), message pushed to per-thread buffer
3. Flush trigger: assistant reply arrives at `/stream` end → push reply, flush `[user, assistant]` pair
4. `MemoryService.add(messages, ...)` POSTs the role-tagged pair to `POST /v1/memories/` with `infer: true` (default) + `custom_instructions` steering
5. Mem0's managed extraction LLM condenses facts; retrieval unchanged (`search()` top-k → prompt hydration)

### Message identity (REQUIRED correction — the double-add bug)

Today every onboarding user message is added to Mem0 **twice**: `/message` POST emits with `messageId = md5(text)` (`onboarding.ts:451`), while `/stream` end emits with `lastUserMsg.id` — LangGraph assigns id-less messages a **UUID**, so the marker keys diverge and the Firestore dedup (`events.ts:34-41`) misses. Verified: `@langchain/core` does not auto-generate ids; `new HumanMessage(message)` at `onboarding.ts:445` carries none.

**Fix**: inject the user message with `id = md5(text)` at `/message/:threadId` so both emit sites resolve to the same marker key **by construction** (version-proof against LangGraph behavior changes).

### Emit-site changes

- `/message/:threadId` (`onboarding.ts:450-458`): becomes a **buffer push only** (marker + user message). No Mem0 call. *(It is the only assistant-less site and the source of the double-add.)*
- `/stream` end (`onboarding.ts:399-409`): push assistant reply + flush. Both turns available here.
- `/upload` (`onboarding.ts:187-197`), `/init` (`:237-247`): include the assistant reply in the payload (currently only user message is emitted).
- `/chat` (`routes.ts:304-315`), `/chat/resume` (`:359-369`): include both turns. `/chat/resume` remains effectively a no-op via dedup (feedback lives in `human_feedback`, not messages — pre-existing gap, not a regression).

---

## 4. Data Contracts

```typescript
// SessionEndedPayload (extended)
interface SessionEndedPayload {
  userId: string;
  messageId: string;              // md5(text) — single-sourced identity
  text: string;
  replyText?: string;             // assistant turn, when available
}

// MemoryService.add (batch signature)
static async add(
  threadId: string,
  messages: { role: 'user' | 'assistant'; content: string }[],  // 'coach' → 'assistant'
  options?: { metadata?: Record<string, string>; customInstructions?: string },
): Promise<void>
```

- Roles restricted to `user`/`assistant` (Mem0 rejects others; current `'coach'` is dead code waiting to bite).
- Per-message md5 markers remain the source of truth; buffer never re-includes a marked message (belt-and-suspenders check at flush).
- Optional steering (native params, no code): `custom_instructions` ("store only durable career facts; ignore greetings/confirmations; prefer the most recent statement when facts conflict"), `metadata: { source: 'onboarding-chat' }`, later `excludes`.

---

## 5. Proposed Changes

| File | Change |
|---|---|
| `src/api/memoryService.ts` | Batch `add()` signature; role mapping `coach`→`assistant`; optional `metadata`/`custom_instructions`; log response body (currently only `response.ok` is checked) |
| `src/api/events.ts` | Per-thread buffer (`Map<threadId, Message[]>`); marker-first push; flush on reply; cap ~10 msgs / 2 failed flushes → drop + log; keep `isSetup` guard + exception swallow with `userId` logging |
| `src/api/onboarding.ts` | `/message`: inject `id = md5(text)`; convert emit → buffer push. `/stream` end: push reply + flush. `/upload`/`/init`: include assistant reply |
| `src/api/routes.ts` | `/chat`: include both turns in payload |
| Tests | `events.test.ts` + `memoryService.test.ts` contract updates; new dedup-in-batch test (marked message never re-included); buffer-cap test |
| `specs/AGY-97-long-term-memory/spec.md` | Mark FR-002 partial (categories via labels; no confidence/priority), FR-004 deferred (linking accepted; profile layer covers overwrite) |

**Effort**: ~60-90 lines incl. test churn (source-only ~30-40). Counter-plan's custom agent: new module, Zod schema, prompt, queue, ops code, evals — an order of magnitude more.

---

## 6. Verification

### Unit / integration
- Batch payload shape + role mapping
- Dedup-in-batch: pre-marked message excluded from a flush
- Buffer cap: repeated failed flushes drop batch + log, don't grow unbounded

### Manual acceptance (smallest proof)
1. Clear memories for the test thread (dashboard).
2. Conversation of 3-5 turns: 2-3 extractable facts (salary floor, target company, a preference) + one filler ("thanks", "sounds good") + one fact stated twice.
3. Inspect Mem0 memories tab: expect ~3-6 **condensed** entries — no verbatim message text, no filler entries, repeated fact appears once.
4. New session → "what's my salary range?" → answer references the condensed fact (server log shows non-empty `memoryContext`).
5. Contradiction probe: state a new floor over the old → both appear in dashboard. This documents the accepted trade-off and is the trigger condition for the deferred read-side recency fix (Q4).

---

## 7. Explicitly NOT Doing (scope discipline)

- No `MemoryExtractionAgent`, no Zod operation schema, no PUT/DELETE per-ID management
- No one-time cleanup sweep of existing noise (manual dashboard delete; re-extraction is re-runnable from Firestore chat history, which is already the verbatim audit store)
- No `run_id` per-session scoping
- No two-store verbatim/distilled split (Firestore chat history already fills the verbatim role)
- No inactivity timers, no session-end machinery

---

## 8. Risks & Accepted Limitations

| Risk | Mitigation / Acceptance |
|---|---|
| Contradictions co-exist in Mem0 (linking, not overwrite) | Accepted (Q1). Profile layer provides authoritative overwrite semantics; stale facts surface only as recall context. Trigger for read-side recency fix: observed stale fact in a real answer |
| Trivial messages may still become junk memories | `custom_instructions` steering; `excludes` if it persists (Q5). Batching fixes the *mechanism* (verbatim storage, 2× duplication), not Mem0's judgment |
| Buffer loss on server restart | Accepted — dedup markers prevent re-adds; worst case one in-flight turn's context lost |
| Vendor behavior drift (extraction prompt changes on Mem0's side) | Accepted; dashboard visibility + acceptance test make drift observable |

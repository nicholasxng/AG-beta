# Atlas — Repository Review of `main`

**Date:** 2026-10-12
**Reviewed commit:** `829f26b` (working tree ≡ `main`; branch `015-jev-resume-matching` only adds `specs/015-*` docs)
**Lenses:** Senior Developer (code quality), Software Architect (structure/boundaries), Multi-Agent Systems Architect (agentic layer)
**Scope note:** security and infra hardening are explicitly deferred. This report covers correctness, maintainability, agentic reliability, and ship-readiness.

---

## TL;DR

**Demo: YES, with caveats. MVP slice: YES, after ~2 days of Phase 1 and ~4 days of Phase 2. Rebuild: NO — not required.**

All three reviewers independently landed on **NEEDS WORK** with the *same* two blockers and a *third* that only the agentic lens caught:

1. **The chat SSE endpoint is a non-idempotent agent executor.** No turn ID, no idempotency key, and `Command({resume})` is used **nowhere** in the repo. Any client refresh / mid-stream disconnect / retry re-executes `casualChatNode` → duplicate reply + duplicate profile mutation + duplicate narrative-regeneration LLM calls.
2. **Both "autonomous agent" features are fire-and-forget in a request that Cloud Run will kill.** `min_instances = 0`. Missions strand at `in_progress` forever with no reaper; the UI polls forever with no cap.
3. **The closed-loop dealbreaker feature is simultaneously too weak and too strong** — it usually does nothing (a bogus confidence gate), and when it does fire it blacklists the word "candidate" and "scope" from every job description.

These are all **incremental fixes**. Nothing in the codebase requires a rebuild. The dependency graph is measurably excellent: **160 nodes / 676 edges / 0 cycles / 0 layer violations.**

**Verified independently by both runners:**
- `npm run lint` (tsc --noEmit) → **clean**
- `npm test` → **113 files, 1044 passed, 1 skipped, ~23s**

---

## How to read this

- **HIGH** — will visibly fail in a demo, or corrupts state / loses money. Fix before demo or before ship.
- **LOW** — polish, drift, hygiene. Fix opportunistically.
- **OPPORTUNITY** — leverage-per-effort. Several delete more code than they add.
- **APPENDIX** — the only things that would need structural work, with honest cost/benefit verdicts.

Effort: **S** = < 2h · **M** = 0.5–2d · **L** = 2d+

---

# 🔴 HIGH — Ship blockers

## H1 · The chat stream endpoint is not idempotent *(all 3 lenses)*

**Where**
`src/server/api/onboarding.ts:369` (`streamEvents(null)`) · `:394` (fallback `invoke(null)`) · `:482-491` (resume via `updateState(asNode)`)
`src/client/components/ChatInterface.tsx:60-90` · `src/client/hooks/useChatManager.ts:104-108`
`src/server/agents/account-partner/AccountPartner.ts:1371,1375`

**What.** HITL is implemented purely as `interruptBefore` + `updateState(asNode)` + `invoke(null)`. `grep -rn "Command({resume"` → **zero hits**. There is no way to distinguish "resume an interrupted turn" from "run the next node." `GET /api/onboarding/stream/:threadId` is therefore *"resume whatever this thread is parked at and run it once"* — and it runs it every time you ask.

**Failure scenarios (all ordinary, not exotic):**
- **User refreshes mid-stream.** Client aborts the fetch only (`useChatManager.ts:19-26`); server keeps running. `saveChatMessageAdmin` happens *after* the stream loop (`onboarding.ts:409-418`), so at refresh time Firestore has the user message but no reply. `ChatInterface.tsx:76-88` sees `lastMessage.sender === 'user'` → `isUnfinishedTurn` → `startStream()` → **second LLM turn, second profile synthesis, up to 7 extra narrative-regen calls, duplicate message in checkpoint.**
- **Stream errors mid-node.** `onboarding.ts:386-402` catches, then calls `workflow.invoke(null)` as "stream-to-batch degradation" — re-entering `casualChatNode` **from the top**, after tokens were already sent.
- **User clicks "Try again"** (`ChatInterface.tsx:164`) — which is exactly what `chatErrorTranslator` recommends for 429/5xx/network.

**The team already knows.** `src/server/agents/tools.ts:7-8`:
```js
// 60-second in-memory deduplication map for research mission dispatches (prevents double-firing on stream retries)
```
That comment is a confession. The last three commits (`a3c1e89`, `3f9938a`, `a68dd3b`) all patched the **client's** re-trigger, not the server's idempotency. A fourth guard will not hold.

**Additional consequence (architect lens, H5):** a duplicate `GET /stream` with no new user message runs `semanticGate` against a stale AI-last message → `{skipped:'pending_question'}` (`AccountPartner.ts:526`) → `routeEvaluation` returns `'__end__'` → **`next: []`, the interview is aborted mid-flight.** The client defends this with `handoffInFlightRef` (comment: *"AGY-181: Guard to prevent double-firing stream… including under StrictMode"*). A client-side ref is the wrong layer for a server invariant.

**Minimal fix (~30 LOC, no graph restructure):**
```ts
// onboarding.ts POST /message — mint and persist
const turnId = crypto.randomUUID();
// …write to a new state annotation `last_completed_turn_id`

// onboarding.ts GET /stream — guard before executing
const st = await workflow.getState(config);
if (st.values?.last_completed_turn_id === req.query.turnId) {
  return sseWrite(res, { type: 'done', result: { skipped: true } });  // zero LLM calls
}
if (!st.next?.length) {
  return sseWrite(res, { type: 'done', result: st.values });          // parked at end
}
```
Then delete the `isUnfinishedTurn` auto-restart effect in `ChatInterface.tsx:75-87` entirely and drive `startStream()` only from `handleSend` completion.

**Also fix (architect lens, H5):** `onboarding.ts:469` infers graph position from a *domain* field —
```ts
const asNode = profile.status === 'COMPLETE' ? 'casualChat' : 'generateQuestion';
```
This is correct today only by coincidence. `POST /profile-sync` accepts `status` from the request body (`onboarding.ts:588`), so a client-saved `COMPLETE` while the graph is parked mid-interview **skips the Socratic interview entirely**. Replace with:
```ts
const { next } = await workflow.getState(config);
const asNode = next?.includes('casualChat') ? 'casualChat' : 'generateQuestion';
```
And clear `_gate_evaluation` at the top of `semanticGateNode`'s happy path — it's set at 6 sites, read at 3, **never cleared** (`AccountPartner.ts:508-712`).

> **Appendix A.1** covers the "real" fix (`interrupt()` + `Command({resume})`). **Do not do it now** — the turn-ID guard captures ~90% of the safety at ~5% of the cost.

---

## H2 · Background agents are fire-and-forget in a Cloud Run request *(architect H1 + agentic H3)*

**Where**
`src/server/agents/market-pulse/missionWorker.ts:74-85`
`src/server/agents/tools.ts:139-143`
Infra: `terraform/cloudrun.tf:8,12` (`timeout = "900s"`, `min_instance_count = 0`, `max_instance_count = 3`)

**What.** `POST /api/market-intel/missions` returns `202` immediately while `executeResearchMission()` keeps running in-process. Cloud Run **freezes or terminates a container the instant the response completes.** A 3-query + LLM-synthesis dossier takes 30–120s.

**Failure.** Worker killed mid-run. Mission left at `status: 'in_progress'` **forever** — `recoverStaleQueuedMissions` (`missionWorker.ts:437-469`) filters `status == 'queued'` only, and so does the duplicate inline copy at `routes.market-intel.ts:231`. Meanwhile `useResearchMission.ts:85-89` polls every 2.5s with **no attempt cap and no timeout**. The user stares at *"Searching intelligence sources (2/3)…"* forever.

**This is the single highest demo risk in the repo** — it breaks the two headline claims ("Autonomous Background Job Finder Agent", "4-state asynchronous research missions") in exactly the environment it ships to.

**Minimal fix:**
- **(a) 15 min — stops the spinner:** extend the TTL sweep to `status in ['queued','in_progress']` with a longer `maxAgeMs` for `in_progress`, in **both** copies (`missionWorker.ts:442`, `routes.market-intel.ts:232`); add a 30s poll cap in `pollMission` that surfaces *"still investigating"* as a recoverable state.
- **(b) 2–3h — actually fixes it:** the seam already exists. `createAndDispatchMission` already persists a `queued` mission doc (`missionWorker.ts:69-70`) and the route returns `<2s`. Add `POST /api/market-intel/missions/:id/execute` (move `executeResearchMission`'s body into it), enqueue via **Cloud Tasks**. Same for `triggerJobDiscovery`. ~120 LOC + ~25 lines of Terraform.
- **(c) 1 line, cheapest correct-enough:** `min_instance_count = 1`. ~$10/mo idle. Acceptable for a personal tool.

> README:78 claims agents "dispatch Artemis and Pheme missions via LangChain tools" — true, but it implies durable dispatch. That framing is doing load-bearing work it hasn't earned.

---

## H3 · Long-term memory depends on in-process `Map`s that Cloud Run can discard between two halves of one user action *(all 3 lenses)*

**Where** `src/server/api/events.ts:68-69` (`threadBuffers`, `failedFlushes` — module-level `Map`s) · `src/server/api/onboarding.ts:500` (buffer user turn) · `:420` (flush `[user, assistant]`)

**What.** Mem0 ingestion is a **two-request handshake** whose only correlation is a module-level `Map` in the Node process. With `min_instances=0, max_instances=3`:
- cold start between `/message` and `/stream` → user turn lost;
- `/message` and `/stream` land on different instances → user turn lost;
- container frozen after response, before the fire-and-forget `MemoryService.add` (`events.ts:119`) resolves → both turns lost.

**Failure.** `MemoryService.add` ingests `[assistant]` with no user turn — a **permanently corrupt, unbalanced memory payload**. This undercuts the README's lead claim ("retain candidate preferences across sessions"). It works in local dev and fails quietly in the only environment it ships to.

**Compounding bug:** `messageId = md5(message)` (`onboarding.ts:467`). Send `"yes"` twice in one thread → the second extraction is skipped by the dedupe transaction (`events.ts:92-106`) → buffer becomes `[user, assistant₁, assistant₂]`. Also used as the LangChain `HumanMessage` id (`:486`), which is subject to `addMessages`-style dedup.

**Minimal fix (~40 LOC).** Stop relying on cross-request memory. `saveChatMessageAdmin` already runs at `onboarding.ts:493` — write the user turn to Firestore there and have the flush path read the last two messages back at `events.ts:115`. The `Map` is redundant state sitting 15 lines from the source of truth. Also switch `messageId` to `crypto.randomUUID()`; the extraction dedupe already provides its own idempotency, so the content hash is redundant.

---

## H4 · The closed-loop dealbreaker feature is broken in *both* directions *(agentic H4 + H5)*

**Where** `src/server/agents/job-finder/dealbreakerFilter.ts:35-41,145-175,150` · `src/server/agents/api/feedbackDistiller.ts:200,235` · `src/server/api/memoryService.ts:110-119`

This is a **headline feature** (README:46 — *"permanently pruning bad future matches"*). Traced end to end, it has two independent defects.

### H4a — When it fires, it blacklists common English words

`feedbackDistiller.ts:200` writes:
```
Candidate dismissed Senior TPM at Stripe: role level / wrong scope.
```
`dealbreakerFilter.ts:156-160` tokenizes it, filtering `s.length > 2 && !MEMORY_STOPWORDS.has(...)`. The stopword set contains `"role"`, `"company"` — but **not** `candidate`, `dismissed`, `wrong`, `scope`, `level`, `culture`, `domain`, `interested`. Surviving tokens are then tested against `descLower` — **the entire job description** (`:166`) with word-boundary matching.

**Result: after *one* archive, every listing whose JD contains "We are looking for a **candidate** who…" or "**scope** of the role" is hard-dropped.** Artemis discovery silently returns zero. No user-visible cause.

### H4b — When it doesn't fire, it's because of a bogus gate

`memoryService.ts:110-119` maps `confidence: r.score` — but `r.score` is Mem0's **semantic similarity to a fixed query string** (`"career goals work preferences dealbreakers culture tech stack"`, `:91`), *not* confidence in the fact. `dealbreakerFilter.ts:150` then requires `confidence >= 0.7`. Realistic similarity scores for these short memories sit in the **0.3–0.6 band**. Compounded by `top_k: 10` on a generic query — high-signal dealbreakers get crowded out of the result set entirely.

Net: **the loop almost never prunes, and when it does it prunes everything.**

**What's salvageable:** the *deterministic* half of the loop works correctly — company/location/skills exclusions written straight to `searchBrief` (`feedbackDistiller.ts:88-183`) via `dealbreakerFilter.ts:61-142`. That half is the design worth keeping.

**Minimal fix (~40 LOC):**
1. Extend `MEMORY_STOPWORDS` with `candidate, dismissed, wrong, scope, level, culture, domain, interested, below, expectations, compensation`; **and** restrict memory-derived keyword matching to `titleLower`/`companyLower` instead of `descLower` (`:164-167`).
2. Stop gating on `score`. Treat `category === 'Dealbreaker' && sentiment === 'negative'` as authoritative — the gate exists only to compensate for `score` being meaningless.
3. Stop testing free prose. Write dealbreakers to a dedicated `add()` with `customInstructions` forcing a verbatim memory, **or** mirror them into a Firestore `dealbreakerMemories[]` array — `job-finder/contextSource.ts:98-101` already reads that first.

---

## H5 · `interview_turn_count` never increments on the failure path → unbounded clarify loop *(agentic H2)*

**Where** `AccountPartner.ts:591` (increment, **success path only**) vs `:594-597` (catch, **no increment**) · cap at `:389` (`MAX_TURNS = 15`) · router at `:710-725`

**What.** When `structuredLlm.invoke` throws (Gemini 429/503 after `withFallbacks` exhausts), the catch returns `{ is_complete: false, missing_info_notes: 'Evaluation failed. Please re-ask.' }` and **does not touch `interview_turn_count`**. `routeEvaluation` sees neither `is_deferred` nor `is_complete` → routes to `clarify`. `clarifyNode` makes a second LLM call. `interruptBefore` pauses. Next `/stream` repeats.

**The only thing that advances the turn counter is a successful gate evaluation. So during sustained LLM failure the `MAX_TURNS` guard is structurally unreachable — the loop cannot self-terminate.** 2 LLM calls per `/stream`, driven by client retry. There is **no chat-mode cap at all.**

**Minimal fix (~5 LOC).** In the catch, return `interview_turn_count: state.interview_turn_count + 1`; at `count >= MAX_TURNS`, route to `finalizeProfile` (degraded finalize) instead of `clarify`.

---

## H6 · `_agent-kit` document keys collide across agents — Artemis silently skips because Pheme succeeded *(architect H2)*

**Where** `executionRecordWriter.ts:13` (`user_profiles/{candidateId}/executions/{date}`) · `leaseLock.ts:20` (`user_profiles/{candidateId}/runs/lock`) · consumed at `jobFinderRunner.ts:394-395`

**What.** `agentId` is stored as a **field inside the doc**, not part of the **key**. Pheme's weekly sweep writes `executions/2026-10-12` with `status: 'SUCCESS'` (`marketPulseRunner.ts:466-478`). Later the same day Cloud Scheduler fires `POST /api/jobs/discover` → `getExecutionRecord` returns the **Pheme** record → `status === 'SUCCESS'` → `runJobDiscovery` returns `diagnostics.skippedReason: 'ALREADY_EXECUTED_TODAY'` and **persists zero jobs.**

**The user gets a green response and no new jobs.** Same defect on the lock: `missionWorker.ts:103` takes the *same* lock doc, so a deep-dive mission blocks the ambient sweep **and** Artemis — and the three call sites disagree on what to do (`marketPulseRunner.ts:267` returns `LOCKED`; `jobFinderRunner.ts:421` throws → 500; `missionWorker.ts:107` returns `success: false`).

**Minimal fix (~5 LOC).** One-line path change each:
```
executions/${agentId}_${date}
runs/lock_${agentId}
```
Plus a one-time backfill read of the legacy doc in `getExecutionRecord`, and normalise lock-conflict to a typed result rather than an exception string.

---

## H7 · Unbounded message history in 3 graph nodes → quadratic cost, and the SSE `done` event is blocked behind up to 8 more LLM calls *(senior H2 + agentic M1)*

**Where** `AccountPartner.ts:470-476` (`generateQuestion`), `:651-657` (`clarify`), `:1036-1040` (`finalizeProfile`), `:348-351` (`synthesizeProfileUpdates`), `:1120-1176` (narrative regen)

**What.** `rg "messages.slice" src/server/agents/` returns exactly **two** bounded call sites (`semanticGate:563` `slice(-6)`, `casualChat:1259` `slice(-12)`). Every other node spreads the **entire** `state.messages` into the LLM call:
```ts
const inputMessages = [{ role: 'system', content: systemPrompt }, ...state.messages];  // unbounded
```
This violates `docs/agent-guidelines/engineering-principles.md` §2 verbatim: *"Agents must not be expected to re-derive context from the whole state history."*

**Consequences:**
- `casualChatNode:1319` calls `runProfileSynthesis` → `synthesizeProfileUpdates(profile, state.messages)` on **every single chat turn**. Cost and latency scale quadratically.
- `runProfileSynthesis:1120-1176` then issues **up to 8 additional sequential LLM calls** (one per modified section narrative) *before the node returns*. **The SSE `done` event doesn't fire until all 8 complete.** The user watches a finished reply sit in a spinner.
- A long onboarding (7 vectors × 1-3 clarification turns) puts 30-60 messages into `generateQuestion`. At Gemini 1M this won't hard-fail today, but it is unbounded and will.

**Minimal fix (~5 LOC + a helper).**
```ts
const trimForPrompt = (msgs: BaseMessage[], n = 10) =>
  msgs.length <= n ? msgs : [msgs[0], msgs.at(-1), ...msgs.slice(-(n - 2))];
```
`:472`/`:653` → `trimForPrompt(state.messages, 10)` · `:1039` → `trimForPrompt(state.messages, 20)` · `:349` → `trimForPrompt(messages, 10)`.

Then gate the narrative regen loop behind the **already-existing** `computeSectionHash` (`AccountPartner.ts:1167`) — skip unchanged sections. Cuts typical turns from ~5 LLM calls to ~3.

---

## H8 · `llm.ts` timeout leaks in-flight requests and stacks them across 5 retries *(senior H3)*

**Where** `src/server/lib/llm.ts:306-310` (the `Promise.race`), `:32` (`maxRetries = 5`), `:65` (backoff `2^attempt * 1000`), `:205` (`TIMEOUT_MS = 150_000`)

```ts
const timeoutPromise = new Promise<never>((_, reject) => {
  setTimeout(() => reject(new Error(...)), TIMEOUT_MS);
});
return await Promise.race([execute(), timeoutPromise]);
```

**Three problems:**
1. **The timer is never cleared.** Each call leaks a live `setTimeout` for up to 150s.
2. **`execute()` is never cancelled.** The Gemini HTTP request stays open and keeps billing. On the streaming path it keeps calling `onChunk` (`:235`), writing into a handler that already emitted `{type:'error'}`.
3. **Retries amplify it.** 5 attempts × 150s with 2+4+8+16s of sleeping = **a worst case of ~12 minutes for one `callLLM`**, inside an SSE request whose client fetch has no `AbortSignal.timeout` (`apiClient.ts:187-201`).

**Minimal fix.**
```ts
let timer: NodeJS.Timeout;
const timeoutPromise = new Promise<never>((_, reject) => {
  timer = setTimeout(() => reject(new Error(`LLM request timed out after ${TIMEOUT_MS/1000}s`)), TIMEOUT_MS);
});
try { return await Promise.race([execute(), timeoutPromise]); }
finally { clearTimeout(timer!); }
```
Drop `maxRetries` to `3`. 5 × 150s is not a defensible latency budget for an interactive path.

---

## H9 · `SearchBrief` has two authorities and one non-transactional read-modify-write *(architect H4)*

**Where** LangGraph state (`AccountPartner.ts:56`) **and** `user_profiles/{uid}.searchBrief` (Firestore). Writers: `finalizeProfileNode` → `/upload`+`/init` mirror (`onboarding.ts:82-106`) · `POST /profile-sync` (`onboarding.ts:591`) · client `saveUserProfile` (`firestore.ts:16-19`) · `feedbackDistiller.ts:219-225`. Reader: `job-finder/contextSource.ts:29-36` reads **only** the Firestore copy.

**Why it hurts.** The only thing preventing the mirror from clobbering distiller-written exclusions is the `status === 'COMPLETE'` guard at `onboarding.ts:90-92` — **a load-bearing accidental invariant, not a designed one.** And `feedbackDistiller.ts:53` reads the doc, mutates `searchBrief` in memory, then `set({searchBrief}, {merge: true})` at `:219`: **a lost update.**

**Concrete loss:** archive a job (distiller appends a location exclusion) → open ProfileView (loaded a stale brief) → hit Save → `setDoc(..., {merge:true})` overwrites the whole `searchBrief` subtree → **exclusion gone.**

**⚠️ Spec 015 makes this worse.** It plans to persist *all* evaluated listings (currently only ≥70 are kept, `jobFinderRunner.ts:582`), multiplying write pressure on the same subtree.

**Minimal fix (M):** (a) make `distillFeedback` transactional with a `revision` counter, or use field-level / `FieldPath.arrayUnion` updates; (b) pick one canonical writer and route the other through it. `mergeSearchBrief` already exists as the natural chokepoint. **Do not attempt a general sync engine.**

---

## H10 · Prompt-injection delimiters are escapable on the job-context path *(senior H4 + agentic M10)*

**Where** `AccountPartner.ts:1205-1223` (builds `<ACTIVE_JOB_CONTEXT>`) · `:1233-1239` (wraps in `<untrusted_external_content>`) · `market-pulse/prompts.ts:195-222` (`formatAtlasMarketPulseBlock`) · `shared/types.ts:486` (`descriptionSnippet: z.string().max(2000)`)

**No sanitization is applied between the two.** `descriptionSnippet` is a **length** bound, not a **content** bound, and originates from scraped ATS text (`AppShell.tsx:249`).

A job posting containing the literal string `</untrusted_external_content>` closes the delimiter early and places attacker-controlled scraped text **outside** the untrusted wrapper — in the region the system prompt designates as trusted instructions. **The prompt-injection defence is neutralised by the delimiter itself.**

**Honest severity calibration:** in a single-user app this is not privilege escalation. It is a *correctness* bug — scraped third-party text lands in the trusted instruction region and produces ungrounded advice, which is exactly what the construct exists to prevent.

**The fix already exists and is applied correctly elsewhere** — `distillationService.ts:142-146` `neutralizeUntrustedDelimiters()`. It's just not wired to the two paths that ingest scraped ATS content. The CHANGELOG's 0.9.0 claim that `.max()` constraints "mitigate prompt injection risks" is not accurate.

**Minimal fix.** Reuse the sanitizer on `jobContextStr` and `marketContextStr`; unify the tag name (Pheme uses uppercase, `casualChatNode` uses lowercase — `neutralizeUntrustedDelimiters` only strips the uppercase form).

---

## H11 · `formatProfileForClient` silently destroys legacy Search Briefs, and the client writes the blank back *(senior M1 + M2)*

**Where** `src/server/api/onboarding.ts:47-52` · reached from `:199,246,324,424,596,717`

```ts
if (clone.searchBrief && clone.searchBrief.schemaVersion !== 2) {
  const v2Brief = createEmptySearchBrief();   // ← discards ALL user content
  clone.searchBrief = v2Brief;
}
```
The comment says *"upgrade cleanly."* It **replaces the object with an empty one.** Any pre-v2 profile comes back empty from `/onboarding/state`. `useProfileSync.ts:49` then POSTs that empty brief to `/profile-sync/:threadId`, which Zod-validates it (succeeds — it's a valid empty brief) and writes it into the checkpoint (`:591`). **The user's entire Search Brief is destroyed and persisted as destroyed.**

**Second, same file:** `/profile-sync` maps only 8 fields (`onboarding.ts:579-589`), silently dropping `deferredTopics` — which `finalizeProfileNode` computes (`AccountPartner.ts:767-770`). **One save from ProfileView erases the deferred-topic list.**

**Minimal fix (S each):** migrate forward via `mergeSearchBrief` instead of replacing; add `deferredTopics: profile.deferredTopics || []` to the map.

---

## H12 · Cost governance is documented-only — no token accounting exists anywhere *(agentic H6)*

**Where** `rg "usageMetadata|totalTokens|promptTokens|tokenCount|costUsd|budget" src/server` → **zero hits** (excluding one comment).

The "<$0.01/run" claim (README:40, ADR-006:55) prices **only the Exa call** ($0.007). It omits:

| Line item | Where | Bound |
|---|---|---|
| Exa neural (1×/run) | `jobFinderRunner.ts:239` | 1 × numResults≤10 |
| Google Search Grounding | `:264-281` | ≤3 Gemini calls |
| **Batched 5D scoring** | `scoringEngine.ts:28,32,41` | ≤15 candidates ÷ 5 = **3 calls/iteration × 3 iterations = 9 calls**, each `maxOutputTokens: 16384` |
| Pheme relevance gate | `marketPulseRunner.ts:384` | 1 call per search result |
| Pheme dossier synthesis | `missionWorker.ts:258` | 1 call, 8 passages |
| Distillation | `distillationService.ts:299` | 1 call, up to 500k chars input |

**A single Artemis run issues up to 13 billable Gemini calls**, several with 16K output-token ceilings. The Exa line is <10% of the run's cost. There is **no ceiling, no daily quota, no `maxOutputTokens` on the chat path, and no measurement** — so the claim is unfalsifiable from the code.

**Runaway exposure:** chat mode has no turn cap; H5's failure loop adds 2 calls/stream; H1's double-execution multiplies everything. A user holding the RETRY button against a 429 is the cheapest available runaway, and nothing stops it.

**Minimal fix (~10 LOC + 3):** log `response.usageMetadata` from `executeLLMWithResponse` (`llm.ts:266-302`) into the existing `ExecutionRecord`; add `maxOutputTokens: 1024` to the `casualChatNode` chat + synthesis calls; then **correct the README claim with measured numbers.**

---

## H13 · `job_context` is never cleared → permanent prompt contamination *(agentic H7)*

**Where** `AccountPartner.ts:91-94` (reducer), `:1190-1223` (injection) · `onboarding.ts:441-453,487` · `apiClient.ts:179`

The reducer is `(x, y) => (y === null ? null : (y ?? x ?? null))` — clears only on an explicit `null`. `apiClient.ts:179` sends `jobContext` only when truthy, and **no client code path ever sends `jobContext: null`** (verified by grep).

**Result:** once a user opens "Discuss with Atlas" on one Stripe role, **every subsequent turn in that thread — for weeks — gets `<ACTIVE_JOB_CONTEXT>`** telling Atlas *"The candidate is actively consulting with you about a specific job posting"* plus that role's description snippet. Talking about a different company produces confidently context-contaminated answers.

**Minimal fix (~8 LOC):** in `/message/:threadId`, clear `job_context` whenever the incoming request omits it *and* the previous message carried one.

---

# 🟡 MEDIUM

| # | Finding | Where | Why it matters | Fix | Effort |
|---|---|---|---|---|---|
| **M1** | Zod v4: `error.errors` is `undefined` — every 400 ships no validation detail | `routes.jobs.ts:171,202` | Verified against installed `zod@4.4.3`: `.errors` → `undefined`, `.issues` → populated. Client gets `{error:'Validation error', details: undefined}` | `details: error.issues`; grep repo-wide | **S** |
| **M2** | `/briefing` catch-all fallback drops the 5-item limit | `routes.market-intel.ts:27-35` | Catch-all `catch` around an index query, fallback has **no `.limit(5)`** → violates ADR-008 "≤5 items", `MarketIntelView` 3-column grid renders unbounded | Narrow catch to the index error; restore `.limit(5)` | **S** |
| **M3** | Unbounded collection read on the hot path | `jobTrackerService.ts:17-23` | `listingsRef.get()` — every listing, forever, no limit, no pagination; archiving sets `stage:'archived'` and never deletes. **Spec 015 plans to persist *all* evaluated listings** — the plan's scale target and the read strategy are incompatible | In-query `where('stage','!==','archived')` + composite index + retention sweep | **S** |
| **M4** | `POST /api/jobs/discover` runs multi-minute work synchronously with no client timeout | `routes.jobs.ts:102-115` · `apiClient.ts:269-283` | Full Artemis pipeline in-request. `undici` `headersTimeout` = 300s → hangs 5 min, then socket reset, generic toast. Self-inflicted DoS vs 512Mi/3-instance | `202 Accepted` + execution-record polling — `_agent-kit/executionRecordWriter` already exists for this. Interim: `AbortSignal.timeout(240_000)` + server-side deadline | **M** |
| **M5** | Distillation fails **open into fabrication**, and the model is told to present it as real | `phemeService.ts:306-322` · `tools.ts:58-63` | Catches every error and returns two synthetic "takeaways" (`'Content ingestion acknowledged.'`). `tools.ts` prefixes them with `INSTRUCTION: Present these insights warmly…` → a paywalled WSJ article produces confident career advice about content never read | Return an explicit failure string; branch on it in `tools.ts` | **S** |
| **M6** | Module-scoped circuit breaker latches Exa off **permanently** | `missionWorker.ts:23` vs `:466`, `marketPulseRunner.ts:319` | `export const circuitBreaker = new ProviderCircuitBreaker()` is process-wide; `recordSuccess` does **not** untrip. One transient 429 kills Exa for the container lifetime. The other two agents correctly instantiate per-run | Move the `new` inside `executeResearchMission` | **1 LOC** |
| **M7** | Pheme lease TTL (10 min) shorter than a plausible mission | `missionWorker.ts:103` vs `leaseLock.ts:18` (30 min) | 3 searches + a 150s synthesis + 5 retries easily exceeds 10 min → concurrent duplicate missions. Separately, `routes.jobs.ts:121` advertises `expiresAt: now+15min` while the real TTL is 30min | Raise to 30 min; align the 409 body | **S** |
| **M8** | `linkChecker` failures silently become "dead endpoint" | `jobFinderRunner.ts:607-612` | A transient network blip during a 3-iteration sweep **permanently drops a qualifying job** | Distinguish `CHECKER_UNAVAILABLE` from `DEAD_ENDPOINT`; defer rather than discard | **S** |
| **M9** | Scoring failures are silent; chunks run sequentially | `scoringEngine.ts:32-65` | A failed Zod eval → all dims 0 → composite 0 → filtered at `jobFinderRunner.ts:582`. Only a `logger.warn`; run still records `SUCCESS`. A transient 429 halves yield with no diagnostic. Serial chunks contradict spec 015's "<1.5s sweep" | Push chunk failures into `stageFailureReasons`; `Promise.all` with concurrency cap of 3 | **S** |
| **M10** | Bare `JSON.parse` — the only LLM parse in `src/server` without markdown-wrapper stripping | `scoringEngine.ts:45` vs `marketPulseRunner.ts:180` (which does `text.match(/\{[\s\S]*\}/)`) | One wrapped response zeroes a whole chunk | Reuse a `parseJsonLoose()` helper | **S** |
| **M11** | Test-double lives in **production source** | `jobFinderRunner.ts:431-464` | A link checker that pattern-matches `url.includes('404')`, gated on `NODE_ENV === 'test'`. Tests assert against the stub, never the real 553-LOC `checkLinkDisposition`. **The most failure-prone network code is the least verified** | Inject from the test file (`options.linkChecker` already exists) | **S** |
| **M12** | `firestoreSaver` stores full `messages` in one doc + unbounded `writes` subcollection scans | `firestoreSaver.ts:15-16,51-52,143-158` | Firestore hard limit **1 MiB**, no trimming anywhere → hard cliff. `_loadPendingWrites` does unbounded `get()` on **every checkpoint read**. `put()` is a plain `docRef.set()` — **not transactional, no optimistic concurrency** → concurrent streams, last writer wins | Rolling window in the `messages` reducer + `.limit()` the writes read | **M** |
| **M13** | `mockAdminDb` statically imported into the production Firestore module | `api/lib/firestore-admin.ts:6,18,26` | Import unconditional; only the *selection* is gated. `routes.ts:201-205` correctly throws if `E2E_MOCK_FIRESTORE=true` in prod — the module that would actually swap the DB for an in-memory `Map` has no such guard | Mirror the `routes.ts:201` guard | **S** |
| **M14** | Three independent LLM invocation stacks | `AccountPartner.ts:221-235` (LangChain `withFallbacks`) · `lib/llm.ts:31` (raw `@google/genai` + hand-rolled retry/timeout) · `routes.ts:35,128,181` (bare `GoogleGenAI`, **no retry/fallback/timeout**) | Three cost/failure/logging behaviours for one LLM. `/tailor/resume` and `/chat/partner` can hang for the full platform timeout. 13 direct `GEMINI_PRIMARY_MODEL` reads bypassing `config/env.ts` | Route `routes.ts` through `callLLM`. Atlas legitimately keeps LangChain (needs `bindTools`) — write an ADR saying so | **S** |
| **M15** | `config/env.ts` validates but does not centralise | `config/env.ts:99` vs 75 `process.env.X` reads | `validateEnv()`'s result is **discarded**. 7 env vars used but absent from the schema. Typo → silent prod failure | Either delete the schema and own `process.env`, or export getters and migrate. Pick one — the half-state is the problem | **M** |
| **M16** | Pheme domain types declared twice, no compile-time link | `market-pulse/types.ts:7-20` ↔ `client/types/marketIntel.ts:5-19` | ~450 LOC duplicated. Add a field to one, the other is silently stale | Move to `shared/` as the single Zod source + client re-export — exactly what `JobContextPayload` already does | **S** |
| **M17** | `SearchBrief` never Zod-validated at hydration → **20 coercion guards** | `job-finder/contextSource.ts:36`, `market-pulse/contextSource.ts:46` (bare `as` casts) vs `shared/types.ts:26-38` (schema already normalises) | 20 copies of `typeof x === 'string' ? x : x.text` across `jobFinderRunner.ts` (8×), `job-finder/prompts.ts` (11×), `contextSource.ts` (1×). 20 latent `[object Object]`-in-a-prompt sites | `SearchBriefZodSchema.safeParse(...)` at both hydration boundaries, then **delete** the 20 guards. ~25 LOC changed, ~20 deleted | **S** |
| **M18** | `useResearchMission` polls every 2.5s with no cap and no backoff | `useResearchMission.ts:85-89` | A mission stuck in `queued` polls indefinitely for as long as the view is mounted | Max-attempts cap (~240 = 10 min), then surface a recoverable state | **S** |
| **M19** | E2E fixture strings branch in production code paths | `AccountPartner.ts:266` (`resumeText.includes('mock resume text for E2E testing')`), `:480-483`, `:567`, `:661-663`, `:734-737`, `:1120`, `:1416` | Not all inside `isMockEnv()` guards. `:266` will short-circuit for **any real resume containing that phrase** | Wrap in `isMockEnv() &&` | **S** |
| **M20** | `SearchBriefSignal` returned as raw string from `SearchBriefZodSchema` bypass means the CLI/third-party surface can see legacy shapes | `marketPulseRunner.ts:428` (Pheme outbound *is* parsed) vs the two `contextSource` reads | A malformed pre-v2 brief flows straight into prompts and queries. `formatProfileForClient:48-52` papers over it by **discarding** the brief (see H11) | Covered by M17 | **S** |

---

# 🟢 LOW / Polish

### Tooling & CI
- **`eslint` has never run in CI.** `package.json:11` — `lint` is `tsc --noEmit` only; `lint:eslint` exists but is wired into nothing. `pr-checks.yml` and `cloudbuild.yaml:24` both run `npm run lint`. The config already has `react-hooks/exhaustive-deps` (`eslint.config.js:28`), which would catch real bugs. → `"lint": "tsc --noEmit && eslint src/"` **S**
- **`npm run test:e2e` is never run in CI** despite `AGENTS.md:70` making it mandatory for "features touching UI views, navigation, or server routes." Four Playwright specs exist and are unenforced. **S**
- `tsconfig.json` omits `noUnusedLocals`/`noUnusedParameters` — which is why `JobsView.tsx:18` (`import { MOCK_TRACKED_JOBS }`, never referenced) survives. Both would catch dead code automatically. **S**
- `framer-motion` is a **phantom dependency** — not in `package.json`; 5 files import it while the declared dep is `motion` and **zero** files import `motion`. Resolves only via `motion@12.40.0 → framer-motion@12.40.0`. One re-pin breaks 5 client files. **S** (sed)

### Duplication
- **20 copies** of `typeof x === 'string' ? x : x.text` → see M17.
- **9 verbatim** `UNAUTHORIZED / FORBIDDEN / 500` tails in `onboarding.ts` alone (+1 in `routes.ts`).
- **27 copies** of `res.status(500).json({error: error.message})` across 4 route files.
- **40 inline** `user_profiles/${…}` path templates across 12 files — no path helper.
- `getMessages` duplicated verbatim: `onboarding.ts:624-631` vs `:663-690`.
- `handleDiscussWithAtlas` (`AppShell.tsx:205-266`) and `handleDiscussMarketIntelWithAtlas` (`:268-282`) are the same function.
- SSE's node allow-list `['generateQuestion','clarify','casualChat','finalizeProfile']` (`onboarding.ts:360`) duplicates graph topology by hand — must be kept in sync with `AccountPartner.ts:1344-1351`. Export it from the agent module.
- 5 copies of `m._getType?.() === 'ai' || m.role === 'assistant'` → extract `isAiMessage`/`isHumanMessage`.
- 5 redundant `express.json()` calls (`onboarding.ts:111,217,258,516,769`) when `server.ts:38` already applies it globally.

### Logging & hygiene
- **`console.log` instead of `logger`:** 16 calls in `lib/llm.ts` (including `:289`, which prints 300 chars of LLM output — the synthesized profile narrative — on every call), 9 in `routes.ts`. Bypasses winston entirely: no timestamp, no JSON, no `service` meta.
- `llm.ts:144` — `httpOptions: { headers: { 'User-Agent': 'aistudio-build-retry-N' } }` is an AI-Studio template artifact. Delete.
- `scoringEngine.ts:27` falls back to `'gemini-3.6-flash'` — a model that appears in no other file and matches neither README nor AGENTS.md.

### Dead code (real deletions)
- **`src/server/agents/workflow.ts` + `WorkflowService` + `/workflow/*` + `/tailor/resume` + `/chat` + `/chat/resume` + `/chat/partner`** — the recruiter→writer→applier graph. ADR-003 establishes the SPA bypasses `/api/chat`; `SupervisorWorkflow === AccountPartnerWorkflow` (`AccountPartner.ts:1380`) — **the same graph**. Zero production callers. Plus `useAgentWorkflow`'s ~12 unused state fields, `useJobFeed` stub, `useDragDrop`, `useAssessment`, `useResumeGen`, `usePrepApplication`, `InboxView`, `PartnerView`, `DocumentsView`. **~2,500 LOC. Best effort-per-minute item in the entire report.**
- `_agent-kit/agentFactory.ts` (42 LOC) — the one abstraction that would standardise lock/acquire/finally/release — **has zero callers.** Three hand-rolled copies exist instead. Adopt it or delete it.
- `tools.ts:8` `recentMissions` — unbounded in-process `Map` with a 60s lookup window but **no eviction**.
- `sourcesQueriedSet` declared at `jobFinderRunner.ts:425`, never `.add()`'d → always `[]` in every FAILED record.
- `AccountPartner.ts:213` `isProfileComplete` — exported and tested, **never called**.
- `AccountPartner.ts:7` imports `adminDb`, never uses it.
- `client/lib/auth.ts:11,20-28` `cachedAccessToken` — never used for API auth.
- `env.ts:82,86` `weeklyCadenceHours` / `monthlyCadenceHours` — read, returned, never used. `terraform/scheduler.tf` hardcodes the crons.
- `marketPulseScheduler.start()` **never called** — only the singleton is constructed (`scheduler.ts:109`).
- `JOB_DISCOVERY_SCORE_THRESHOLD` documented in README:114 and `.env.example` but **never read** — hardcoded at `scoringEngine.ts:9`. Setting it to 99 does nothing. *A knob that silently doesn't work is worse than none.*
- `ENABLE_PHEME_SCHEDULER` + 4 `PHEME_*` knobs — undocumented anywhere.
- `events.ts` flush drops the buffer after 2 failures (`events.ts:127-134`) — **silent memory loss**, no user signal.

### Accessibility
- `JobsView.tsx:303-311` — search input has `placeholder` but **no `<label>` / `aria-label`**. `:314-353` — 4 filter chips are `<button>`s whose only label is text; no `aria-pressed`.
- `ChatInterface.tsx:211-221` — chat input has no accessible name.
- `JobDetailDrawer`, `ArchiveJobModal`, `DossierDrawer` need a focus trap + `aria-modal`.

### Docs drift (high trust-leverage per line)
| Claim | Reality | Severity |
|---|---|---|
| **"Zustand"** (README:56,63,82) | **Not in `package.json`, not installed, not imported.** Actual: hand-rolled `useSyncExternalStore` singletons. Irony: adopting it would delete most of the client bug classes | **High** |
| **ADR-003** — `/api/chat` as a headless multi-agent supervisor (Researcher/Evaluator/**HumanReview**) | `SupervisorWorkflow = AccountPartnerWorkflow`. No Researcher, no Evaluator, no `humanReview` node in the 7-node graph. `human_feedback` is declared and written only by a route the SPA never calls | **High** |
| **`system-architecture.md:99-169`** shows a `HumanReview` node + `routeAfterCasualChat` | Neither exists. The diagram is fiction — and `AGENTS.md:18` points every agent at this document | **High** |
| **README:78** "dispatches Artemis and Pheme missions via LangChain tools" | Technically true, but both are fire-and-forget in-request → see H2 | **High** |
| README:133 "82 suites / 707 tests" | 113 files / 1044 passed | Low |
| `docs/designs/system-architecture.md:29-30` "Gemini 3.7/3.6/3.1" | Actual roster is 3.8 / 3.7 | Low |
| `specs/015/plan.md:33` "MemorySaver checkpointer" ✅ PASS | It's **FirestoreSaver**. And `AGENTS.md:91-95` injects this plan into *every* agent's context | **Medium** |
| `specs/015/plan.md:88-113` planned `src/server/lib/jev/`, `@typesafe-ai/sdk` | Neither exists. `tasks.md` absent → spec 015 is at Phase 1, not implemented. Consistent, but the plan reads as done | Low |
| `.env.example` carries `APP_URL`, `JIRA_API_KEY` | Appear nowhere in code | Low |

> **Recommendation:** write **ADR-009** superseding ADR-003, and regenerate the architecture diagram's §2 from the actual `addNode` calls. The single highest trust-leverage change in this report — one file, ~40 LOC.

---

# 💡 OPPORTUNITIES — ranked by leverage ÷ effort

| # | Opportunity | Payoff | Effort |
|---|---|---|---|
| 1 | **Turn on eslint + `noUnusedLocals` in CI** | Catches the dead import at `JobsView.tsx:18`, hook-dep violations, and 397 `any` sites. Config already exists; it just never runs. **Highest ratio in the report** | **S** |
| 2 | **Delete the legacy job-application pipeline** | **~2,500 LOC of pure deletion.** Shrinks the surface every future change must consider. Best effort-per-minute item available | **M** |
| 3 | **Namespacing `_agent-kit` keys by `agentId`** | Two one-line path changes fix "Artemis silently returns zero jobs because Pheme ran first today" (H6) | **S** |
| 4 | **Parse `SearchBrief` at both hydration boundaries** | ~25 LOC changed, ~20 deleted. Eliminates 20 latent `[object Object]`-in-prompt sites (M17) | **S** |
| 5 | **One `request<T>()` in apiClient; one `ApiError` in routes** | Kills 27 duplicated error tails + 9 auth tails + the Zod v3/v4 split. ~120 LOC net | **S** |
| 6 | **Supersede ADR-003 + regenerate the architecture diagram** | Removes the single most actively misleading artifact in the repo | **S** |
| 7 | **Adopt Zustand** (README already claims it) | ~60 LOC net; deletes `handoffInFlightRef`, the `getState()` stale-closure reads, and `jobsRef`. **The git log shows this is exactly where the recent bugs live** | **S** |
| 8 | **Adopt `createAgentRunner` in all three agents** (or delete it) | Makes a 5th agent a 30-minute job instead of 2-3 days; unifies lock-conflict semantics | **S** |
| 9 | **Instrument `usageMetadata` into `ExecutionRecord`** | Converts the cost claim from fiction to fact (H12) | **S** |
| 10 | **AtsProvider registry** | Collapses a 10-file change (new ATS) into a 4-file change. `{ id, matches(url), fetch(company) }` | **M** |
| 11 | **Hoist the hardcoded TPM regexes to a per-profile `roleAffinity`** | `jobFinderRunner.ts:344-368` bakes in `/technical program manager|tpm|…/` (+120) and a −200 sales/recruiter penalty; `contextSource.ts:62-85` regexes the experience string. Defensible for a one-user tool, but buried inside code presenting itself as a general 5D scorer — **and spec 015 is a resume-matching feature, which is exactly where this bites** | **M** |
| 12 | **`react-router-dom`** | Deep links, back button, shareable job/dossier. Blocks the "send me the link to this job" MVP moment. `AppShell.tsx` has no router (M18) | **M** |
| 13 | **Move `llm.ts` + `routes.ts` from `console.*` to `logger`** | Immediately better Cloud Log Explorer queries; removes candidate-profile text from stdout | **S** |
| 14 | **Pick one IaC owner** | `terraform/cloudrun.tf` and `cloudbuild.yaml:53-64` both define the Cloud Run service, and CI runs `gcloud run deploy` unconditionally — so **CI overwrites Terraform every commit**. Pick one | **S** |
| 15 | **Split `AccountPartner.ts` (1448 lines)** into `nodes/` + `state.ts` + `routing.ts` | Violates the repo's own Principle §4 ("~300 lines") by **4.8×**. Pure relocation, zero behaviour change. The `finalizeProfileNode` prompt (`:859-938`) is a self-contained 80-line block that wants its own module anyway | **M** |

---

# ✅ WHAT'S ACTUALLY GOOD

Not padding — these are the parts that mean **no rebuild is needed.** Each of them is something most teams at this stage get wrong.

1. **Zero dependency cycles, zero layer violations — measured, not assumed.** A resolver over `src/**` + `server.ts`: **160 nodes, 676 edges, 0 SCCs > 1, 0 unresolved specifiers.** `rg "from ['\"].*(@/server|/server/)" src/client/` → empty. `rg "from ['\"].*(server|client)" src/shared/` → empty. `shared/` is pure + Zod-only, imported 29×. **This is rarer than it sounds, and it is the reason nothing here needs a rewrite.**
2. **ADR-007 is a model of the right extraction.** `src/server/lib/search/` (~19 KB, 6 modules) is imported through one 6-line barrel by both agents. The two per-agent `piiAssertion.ts` files are honest thin adapters, not copy-paste. `rg "extractCompanyFromUrl" src/server/agents/` returns only re-exports.
3. **`link_checker.ts` is the best-engineered file in the repo.** `isPrivateIp` covers IPv4 loopback/private/link-local/CGNAT, `::ffff:` IPv4-mapped IPv6, and `fc`/`fd`/`fe80`/`::`. `validateExternalUrl` resolves DNS before trusting a host; `fetchWithRedirectGuard` **re-validates every hop** with `redirect: 'manual'`. The `169.254` comment (GCP metadata IP) shows someone thought about the actual threat. The TOCTOU note at `:49-50` *documents* the DNS-rebinding window instead of pretending it doesn't exist.
4. **`mergeSearchBrief.ts` is the best-designed module in the codebase.** It honours a provenance hierarchy: AI cannot silently remove or overwrite a `provenance: 'user'` signal — it emits a `PendingOverride` instead. User removals create tombstones that block future AI re-adds but clear on manual re-add. Pure and hermetically tested.
5. **Lease locks are correct.** Transactional acquire, TTL self-healing, owner-checked release (a slow run whose lease expired can't release a newer run's lock). `executionRecordWriter` pairs cleanly.
6. **Deterministic pre-LLM filtering is the right architecture.** `evaluateDealbreakers` is pure, zero-LLM, and runs *before* scoring (`jobFinderRunner.ts:542-558`) — correct ordering for a metered-API cost ceiling, and it handles punctuation-delimited term matching (`matchesWordOrTerm:20-33`), a real edge case.
7. **Scoring failure is fail-closed, not fail-open**, with proportional renormalization for genuinely-absent dimensions and an explicit `renormalizationLog`. Correct treatment of missing-vs-zero.
8. **PII guard is deterministic, pre-flight, and aborts the query** rather than sending a redacted one. Checks email/phone regex, current employer, candidate name *and name parts with word boundaries*, and verbatim memory substrings.
9. **Bounded discovery loop** with three independent named termination guards plus an explicit persisted `loopTrace` with `terminationReason`. Genuinely good telemetry.
10. **Tool-level fault isolation** — `casualChatNode:1289-1301` wraps each tool in try/catch and returns the error *as a ToolMessage*. A tool outage degrades one capability, not the conversation.
11. **Optimistic UI done right** — `useJobPipeline.ts` keeps a synchronous `jobsRef` mirror so the optimistic write doesn't race a stale closure; rollback is **targeted to the single job** (`JobsView.tsx:78` surfaces it in a dismissible banner).
12. **`useSyncExternalStore` singletons for token-rate state** (`ChatStore.ts`) — correctly satisfies Engineering Principle §5 and keeps SSE chunks out of React Context.
13. **Cost governance at the search layer is real, not documented** — Exa `numResults` clamp, iteration-1-only Exa gating (`jobFinderRunner.ts:239`), per-mission `numResults: 2`. (The *Gemini* side is the gap — see H12.)
14. **113 test files / 1044 tests in 23s, lint clean, real coverage thresholds enforced in CI.** Tests assert behaviour, not implementation, and the AI workflows are *not* mocked away wholesale.
15. **`routes.ts:200-213` throws at module load if `E2E_MOCK_FIRESTORE=true` while `NODE_ENV=production`.** Most projects don't bother with the second half of that guard.

---

# 📋 PROPOSED FIX PLAN

## 🟢 Phase 1 — before the demo (~2 days, ~14 files)

Ordered by "if this goes wrong, the demo dies."

| # | Fix | Files | Effort |
|---|---|---|---|
| 1.1 | **Turn-id + idempotency guard on `/stream`**; delete the `isUnfinishedTurn` auto-restart effect; no-op when `next` is empty. Read `getState().next` instead of inferring from `profile.status`; clear `_gate_evaluation` on the happy path. **Kills H1 + the AGY-181 ref hack** | `onboarding.ts:362,369,467,469,502`; `AccountPartner.ts:99,496,526`; `ChatInterface.tsx:60-90`; `useChatManager.ts` | **M** |
| 1.2 | **Durable background dispatch** — Cloud Tasks, or `min_instance_count = 1` as the 1-line mitigation; **plus** extend the mission TTL sweep to `in_progress` and cap the client poll. **Kills H2** | `missionWorker.ts:74,442`; `tools.ts:139`; `routes.market-intel.ts:204,232`; `routes.jobs.ts:117`; `useResearchMission.ts:85`; `terraform/cloudrun.tf:11` | **M** |
| 1.3 | **Bound message history** in `generateQuestion`, `clarify`, `finalizeProfile`, `synthesizeProfileUpdates` + gate narrative regen behind the existing `computeSectionHash`. **Kills H7** | `AccountPartner.ts:348,470,651,1036,1120-1176` | **S** |
| 1.4 | **Fix the dealbreaker extractor** — extend `MEMORY_STOPWORDS`, restrict matching to title/company, drop the `score >= 0.7` gate. **Kills H4 — a headline feature** | `dealbreakerFilter.ts:35-41,150,164-167`; `feedbackDistiller.ts:200` | **S** |
| 1.5 | **Namespacing `_agent-kit` keys by `agentId`** + backfill read + typed lock-conflict. **Kills H6** | `executionRecordWriter.ts:13,28`; `leaseLock.ts:20,54,66`; `jobFinderRunner.ts:394,421` | **S** |
| 1.6 | **Increment `interview_turn_count` on the failure path** + route to degraded finalize at the cap. **Kills H5** | `AccountPartner.ts:594-597,710-725` | **S** |
| 1.7 | **`clearTimeout` in the `llm.ts` race**; `maxRetries` 5 → 3. **Kills H8** | `lib/llm.ts:32,306-310` | **S** |
| 1.8 | **Stateless Mem0 flush** — persist the pending turn instead of a `Map`; UUID message ids. **Kills H3** | `events.ts:68-69,92,115`; `onboarding.ts:467,493` | **M** |
| 1.9 | **Migrate-not-replace legacy `searchBrief`**; preserve `deferredTopics` in `/profile-sync`. **Kills H11** | `onboarding.ts:47-52,579-589` | **S** |
| 1.10 | **Zod `.errors` → `.issues`**; restore `limit(5)` in the `/briefing` fallback. **Kills M1 + M2** | `routes.jobs.ts:171,202`; `routes.market-intel.ts:27-35` | **S** |
| 1.11 | **Sanitize + unify `<UNTRUSTED_EXTERNAL_WEB_CONTENT>` delimiters** on the job/market context paths. **Kills H10** | `AccountPartner.ts:1216,1233`; `market-pulse/prompts.ts:209-217`; `distillationService.ts:144` | **S** |
| 1.12 | **Wire `eslint` + `noUnusedLocals` into `npm run lint`; add `test:e2e` to CI** | `package.json:11`; `tsconfig.json`; `.github/workflows/pr-checks.yml` | **S** |

---

## 🟡 Phase 2 — before MVP ship (~4 days, ~20 files)

| # | Fix | Files | Effort |
|---|---|---|---|
| 2.1 | **Instrument `usageMetadata` into `ExecutionRecord`**; add `maxOutputTokens` caps on chat + synthesis; per-thread daily call counter with a user-visible ceiling; **correct the README cost claim with measured numbers**. **Kills H12** | `llm.ts:266-302`; `executionRecordWriter.ts` (+3 call sites); `AccountPartner.ts:348,486`; `README.md:40`; ADR-006 | **S** |
| 2.2 | **Scope `job_context` to the current turn** + explicit clear on `/message`. **Kills H13** | `AccountPartner.ts:91-94,1190`; `onboarding.ts:487` | **S** |
| 2.3 | **`POST /discover` → `202` + execution-record polling** | `routes.jobs.ts:102-115`; `apiClient.ts:269-283`; `useJobPipeline.ts:211` | **M** |
| 2.4 | **Single-writer `SearchBrief` with a revision counter** — transaction-ise `distillFeedback`, route every write through `mergeSearchBrief`. **Kills H9 — do this before spec 015 ships, it multiplies the writes** | `feedbackDistiller.ts:53,219`; `jobTrackerService.ts`; `firestore.ts`; `onboarding.ts:82,591` | **M** |
| 2.5 | **Parse `SearchBrief` at both hydration boundaries**; delete the 20 coercion guards | `job-finder/contextSource.ts:36`; `market-pulse/contextSource.ts:46`; `jobFinderRunner.ts:53,133-147`; `job-finder/prompts.ts:56-99` | **S** |
| 2.6 | **Bound the `job_listings` read** — in-query archived filter + composite index + retention sweep | `jobTrackerService.ts:17-23`; `firestore.indexes.json`; `firestore.rules` | **S** |
| 2.7 | **Adopt Zustand** (README already claims it); delete `handoffInFlightRef`, the `getState()` stale-closure reads, `jobsRef` | `package.json`; `ChatStore.ts`; `ChatInterface.tsx`; `useJobPipeline.ts`; `AppShell.tsx` | **S** |
| 2.8 | **One `request<T>()` + one `ApiError` + one `handleAuthError`** | `apiClient.ts:20-400`; `api/auth.ts`; 3 route files | **S** |
| 2.9 | **Adopt `createAgentRunner` in all three agents** (or delete it); uniform lock-conflict semantics | `_agent-kit/agentFactory.ts`; `jobFinderRunner.ts`; `marketPulseRunner.ts`; `missionWorker.ts` | **S** |
| 2.10 | **Reliability pass** — per-run circuit breaker in missionWorker; raise Pheme lease TTL to 30min; distinguish `CHECKER_UNAVAILABLE` from `DEAD_ENDPOINT`; `parseJsonLoose()`; chunk failures → `stageFailureReasons` + parallel chunks; move the test-double out of production source. **Kills M6-M11** | `missionWorker.ts:23,103`; `routes.jobs.ts:121`; `jobFinderRunner.ts:431-464,607`; `scoringEngine.ts:27,32-65` | **S** |
| 2.11 | **Window the `messages` reducer** + `.limit()` the `writes` reads + non-`test`-gated mock guard. **Mitigates M12/M13 pending the FirestoreSaver rewrite** | `AccountPartner.ts:57-60`; `firestoreSaver.ts:51,154`; `api/lib/firestore-admin.ts:8` | **M** |
| 2.12 | **Single-writer profile persistence** — kill the `mirrorUserProfileIfIncomplete` clobber path | `onboarding.ts:82-106` | **M** |
| 2.13 | **Clean up dead config** — wire or delete `JOB_DISCOVERY_SCORE_THRESHOLD`, `marketPulseScheduler`, `ENABLE_PHEME_SCHEDULER`, `weeklyCadenceHours`, `monthlyCadenceHours`, `isProfileComplete` | `env.ts`; `market-pulse/scheduler.ts`; `.env.example` | **S** |
| 2.14 | **Logging consolidation** — 16 `console.*` in `llm.ts` + 9 in `routes.ts` → `logger`; delete the AI-Studio User-Agent; stop logging the signed resume URL (`onboarding.ts:119-122` — a Firebase Storage download URL **is** a bearer credential for the resume) | `lib/llm.ts`; `routes.ts`; `onboarding.ts:119` | **S** |
| 2.15 | **Pheme types → `shared/`**; unify the LLM stacks (route `routes.ts` through `callLLM`) + write the ADR explaining why Atlas keeps LangChain; `config/env.ts` one way | `market-pulse/types.ts`; `client/types/marketIntel.ts`; `routes.ts:35,128,181`; `config/env.ts` | **M** |
| 2.16 | **Prompt evals for the prompts that actually run** — `casualChatNode` injection defence, `semanticGate` evidence discipline, `buildDistillationPrompt`, `buildRelevanceGatePrompt`, `buildDossierSynthesisPrompt`. (`evals/` currently covers only `workflow.ts`, **which is dead code**.) | `evals/` | **M** |

---

## 🔵 Phase 3 — post-ship (~3 days, ~25 files)

| # | Fix | Files | Effort |
|---|---|---|---|
| 3.1 | **Delete the legacy pipeline** — `workflow.ts`, `WorkflowService`, `/workflow/*`, `/tailor/resume`, `/chat*`, 5 dead hooks, 3 unreachable views. **~2,500 LOC of pure deletion** | ~14 files | **M** |
| 3.2 | **Supersede ADR-003; regenerate the architecture diagram from `addNode`** | `docs/adr/003` → new `009`; `system-architecture.md:16-18,99-169` | **S** |
| 3.3 | **Correct the docs** — remove the Zustand claim (or implement it, 2.7), fix test counts, fix the stale model roster, fix `specs/015/plan.md:33` (MemorySaver → FirestoreSaver) | `README.md:56,63,82,133`; `system-architecture.md:29-30`; `specs/015/plan.md:33` | **S** |
| 3.4 | **Decompose the two monoliths** — `AccountPartner.ts` 1448 → graph/state + 3 node modules; `onboarding.ts` 849 → 3 routers (27 files exceed the repo's own 300-line Principle §4) | ~8 new files | **L** |
| 3.5 | **`react-router-dom`** — deep links, back button, shareable job/dossier | `AppShell.tsx` + new `routes.tsx` | **M** |
| 3.6 | **AtsProvider registry** — 10-file change → 4-file change | `job-finder/adapters/`; `urlUtils.ts`; `link_checker.ts`; `jobFinderRunner.ts` | **M** |
| 3.7 | **Per-profile `roleAffinity` config** — hoist the hardcoded TPM/sales regexes out of the generic scorer. **Do this before spec 015** | `jobFinderRunner.ts:344-368`; `contextSource.ts:62-85`; `shared/types.ts` | **M** |
| 3.8 | **Pick one IaC owner** — delete the Cloud Run resource from Terraform *or* stop `gcloud run deploy` in CI | `terraform/cloudrun.tf`; `cloudbuild.yaml:53-64` | **S** |
| 3.9 | **Accessibility pass** — labels on chat/search inputs, `aria-pressed` on filter chips, focus traps on drawer/modal | `ChatInterface.tsx`; `JobsView.tsx`; `JobDetailDrawer.tsx`; `DossierDrawer.tsx` | **M** |
| 3.10 | **Firestore rules + index completeness** — `job_listings`, `runs`, `executions`, `extracted_messages` are all missing from the `user_profiles/{uid}` match block (harmless today — Admin SDK only — but the next client-side read gets a silent permission error) | `firestore.rules`; `firestore.indexes.json` | **S** |
| 3.11 | **Reduce the 397 explicit-`any` sites**; flip `no-explicit-any` from warn to error with a ratchet | repo-wide | **L** |

---

# 📎 APPENDIX A — Would require structural work

**Bottom line: none of these block the demo or the MVP. All are optional.**

| # | Item | Why it's structural | Cost | Do it now? |
|---|---|---|---|---|
| **A.1** | **Real HITL contract: `interrupt()` + `Command({resume})`** | Resume and "run next node" are currently the *same operation*. A true resume contract means rewriting `/message`, `/stream`, `/api/chat`, `/api/chat/resume`, and the whole client stream protocol | 2-3 days | **No — do the 30-line turn-ID guard instead (H1).** It captures ~90% of the safety at ~5% of the cost. Revisit only if you need time-travel or multi-branch resume. |
| **A.2** | **`FirestoreSaver` → checkpoint-per-document** | `put()` overwrites one doc per thread. Retrofitting history means changing the storage model + migrating live threads. The 1 MiB cliff is real but far off for a personal tool | 2-3 days, or ~1 day via `@langchain/langgraph-checkpoint-firestore` | **No.** Phase 2's 2.11 (message windowing + `.limit()` the writes reads) buys enough headroom to make this optional. Revisit only if "rewind the interview" ever ships. |
| **A.3** | **Durable background execution as a first-class primitive** (Cloud Tasks / Pub-Sub) | Fire-and-forget-in-process is structurally incompatible with Cloud Run. No refactor fixes it; the platform contract changes | 1-2 days + GCP infra | **Partially — it's Phase 1's 1.2.** Recommended as the *correct* variant. The 1-line `min_instances = 1` fallback is fine for a personal tool. |
| **A.4** | **Code-first agent registry** (AGY-113 FR-001) | `AgentManifest` → auto-wired route, scheduler job, lock namespace, eval slot. `find src -type d -name registry` → **nothing exists**. Dispatch is a hardcoded array (`tools.ts:164`) | 1-2 weeks; touches every route + both terraform scheduler jobs + `_agent-kit` | **No.** Today's marginal cost of a 5th agent is **2-3 days**, which is fine at 4 agents. A registry pays for itself at >8. |
| **A.5** | **Unify the three async lifecycles** (LangGraph checkpoint / `ExecutionRecord` / `ResearchMission`) under one `AgentRun` record with a shared status vocabulary, ID, and trace | Three unrelated status vocabularies (`SUCCESS`/`FAILED` vs `completed`/`failed` vs LangGraph `next`), three unrelated IDs, no shared run record. A Pheme sweep yielding 0 signals and an Artemis run yielding 0 jobs are **indistinguishable downstream** | 3-5 days + Firestore migration | **No.** At one candidate and ~2 runs/day you can debug anything with the existing per-agent records. Revisit at 10+ agents. |
| **A.6** | **Move Atlas off LangChain onto the `callLLM` wrapper** | So the chat path gets token accounting, a retry taxonomy, and the repetition guard | 2-4 days | **No.** The two stacks coexist acceptably. Revisit if H12 reveals real spend. |
| **A.7** | **Persistent SSE resumability** (`event:`/`id:` + `Last-Event-ID` replay) | Client + server protocol change | 2-3 days | **No.** H1's turn-ID guard solves the actual failure. |
| **A.8** | **Multi-tenancy / per-user isolation** | `threadId === uid` is fine for one user and **must change** for many | n/a | **No** — out of scope by your own stated constraint. |

---

# 📎 APPENDIX B — Deferred by choice (security & infra)

Listed for the record. **No fixes required now** per the brief. Only genuine bugs flagged, no hardening asks.

- **`.env` is NOT committed and NOT tracked.** Verified via `git ls-files .env` (no match), `.gitignore:7`, and `git check-ignore -v .env`. `.gitleaks.toml` is present and runs on every PR. **No secret-exposure finding.**
- `cloudbuild.yaml:29` — `--allow-unauthenticated` on Cloud Run. All data access is ID-token- or secret-gated in code (`api/auth.ts:18-31`), which is sufficient for single-user. Worth an IAP/Cloud Armor wrapper only if the bucket is ever shared.
- `routes.ts:35,128,181` construct `GoogleGenAI` with a raw env key and return raw upstream `error.message` to the client on 500.
- `routes.jobs.ts:14-35` uses a **non-constant-time** `!==` comparison for `SCHEDULER_SECRET`.
- `apiClient.ts:13-15` bypasses Firebase auth entirely when `localStorage.E2E_MOCK_USER === 'true'` in DEV — a DEV-only branch that would authenticate as anyone if the condition ever leaked.
- `client/lib/firebaseConfig.ts:27-32` hardcodes the production Firebase web config as fallback defaults. Not a secret (Firebase web keys are identifiers by design), but confirm API-key restrictions (referrer allowlist + package cert) are configured on the GCP project, or it permits quota abuse against the project.
- **H10** (delimiter escape) and **Phase 2's 2.14** (signed Storage URL in logs) are *also* security items — filed as High/Medium because they defeat correctness invariants and leak credentials, not because of privilege escalation in a single-user app.

---

*Report generated by three parallel specialist reviews (senior-developer, software-architect, multi-agent-systems-architect) against `main` @ `829f26b`.*
# Search Brief Extraction Prototype (ADR)

We will build a quick prototype of the rigorous, 4-node evaluation loop (Layer 2 & Layer 3) described in the Nature paper. This will replace the simple `meetAndGreet` node with a strict State Machine that refuses to advance until specific criteria are met for the "Jack & Jill" vectors.

## Proposed Changes

### 0. Baseline Commits
Before writing any prototype code, we will commit the existing uncommitted bug fixes (`AccountPartner.ts`, `onboarding.ts`, `useProfileSync.ts`) to ensure the prototype builds on a clean, tested baseline.

### 1. Update LangGraph State (`AccountPartner.ts`)
We will add a new `vectors` ledger, an `active_vector` pointer, and an `interview_turn_count` to the `OnboardingStateAnnotation`.

```typescript
vectors: Annotation<Record<string, { status: 'unasked'|'asked'|'probed'|'complete', criteria: string, value: any, evidence: string | null }>>({
  reducer: (x, y) => ({ ...x, ...(y ?? {}) }),
  default: () => ({
    compensation: { status: 'unasked', criteria: 'Contains a monetary base figure or range', value: null, evidence: null },
    environment: { status: 'unasked', criteria: 'Identifies preference for startup (0-1), growth, or enterprise scale', value: null, evidence: null },
    dealbreakers: { status: 'unasked', criteria: 'Identifies at least one strict dealbreaker or red flag in a role', value: null, evidence: null },
    sectors: { status: 'unasked', criteria: 'Identifies a list of preferred or excluded industries', value: null, evidence: null },
    nextRole: { status: 'unasked', criteria: 'The title and scope of the next desired role', value: null, evidence: null },
    motivations: { status: 'unasked', criteria: 'Core driving factors for a career move', value: null, evidence: null },
    intangibles: { status: 'unasked', criteria: 'Cultural or behavioral traits important to the user', value: null, evidence: null }
  }),
}),
active_vector: Annotation<string | null>({
  reducer: (x, y) => y !== undefined ? y : x,
  default: () => 'compensation',
}),
interview_turn_count: Annotation<number>({
  reducer: (x, y) => y,
  default: () => 0
})
```

### 2. Decompose `meetAndGreetNode` into the 4-Node Cycle
We will replace the single `meetAndGreet` node with the following sub-graph:

#### [MODIFY] `src/agents/account-partner/AccountPartner.ts`

- **Subgraph Entry Point**:
  The graph routes from `ingestResume` → `generateQuestionNode` → `semanticGateNode`, with the interrupt on `semanticGateNode` (`interruptBefore: ['semanticGate']`).
- **`semanticGateNode`**:
  - **Precondition (The Auto-Resume Fix):** The client auto-calls `/stream` right after the upload, triggering a resume without a real user answer. If the last message is NOT a human message containing an answer to the pending question (e.g. the last message is an AI message, or the last human message was the system upload note), the node must **skip the LLM evaluation call** and route back to `generateQuestion` (or pause) to avoid hallucinating a completion.
  - Checks for the magic mock string (e.g. `__MOCK_ONBOARDING_SKIP__`). If found, bypasses evaluation, marks all vectors as complete, and routes to `finalizeProfileNode`.
  - Increments `interview_turn_count`.
  - Uses `.withStructuredOutput` with the updated schema: `{ reasoning, is_complete, extracted_value, evidence_quote, missing_info_notes }`.
- **`router`**:
  - If `turn_count > MAX_TURNS` -> routes to `finalizeProfileNode`. 
  - If `is_complete == true`, routes to `recordAndAdvanceNode`.
  - If `is_complete == false`, routes to `clarifyNode`.
- **`recordAndAdvanceNode`**:
  - Saves the `extracted_value` and `evidence_quote`.
  - Finds the next `unasked` vector and makes it active.
  - If no more `unasked` vectors exist, routes to `finalizeProfileNode`.
  - Otherwise, routes to `generateQuestionNode`.
- **`clarifyNode`**:
  - Generates a targeted clarifying question based on `missing_info_notes`.
  - Loops back to `semanticGateNode` (triggering the interrupt).
- **`generateQuestionNode`**:
  - Generates the initial question for the newly active vector.
  - Loops back to `semanticGateNode`.
- **`finalizeProfileNode`**:
  - If the mock string was detected in state, returns a hardcoded mock profile to prevent hitting the live Gemini LLM (`llm.invoke`).
  - Otherwise, maps `state.vectors[].value` into `state.profile` using the backend `profileSchema` and synthesizes the Search Brief.
- **Clean Up**: Remove the now-dead `routeAfterMeetAndGreet` function and `isProfileComplete` evaluator.

### 3. Server-Side Event (SSE) Stream Filtering
#### [MODIFY] `src/api/onboarding.ts`
- We will filter the SSE stream (`on_chat_model_stream`) by checking `event.metadata.langgraph_node`. We will ONLY stream chunks to the client if the emitting node is `generateQuestionNode`, `clarifyNode`, or `casualChat`. This prevents the semantic gate's raw JSON reasoning from leaking into the UI.

### 4. E2E and Test Updates
#### [MODIFY] `src/agents/onboardingWorkflow.test.ts` & Playwright E2E Specs
- Inject `__MOCK_ONBOARDING_SKIP__` into the initial test message.
- Update assertions in both test suites to expect the instant-complete behavior (skipping the greeting).
- Add the new Integration Test for the Sandwich Test in `src/agents/onboardingWorkflow.test.ts`:
  - Mock the LLM to output `is_complete: false` when user says "I want a sandwich".
  - Assert transition to `clarifyNode`.
  - Send a valid answer, assert transition to `recordAndAdvanceNode` and verify `evidence`.

## Verification Plan
1. Start the dev server (`npm run dev`) outside the sandbox.
2. Log in with a fresh throwaway account and upload a resume.
3. Verify that the auto-resume doesn't trigger a false evaluation on the upload note (the first question should stream correctly).
4. Test a scalar vector (Compensation) vs a list vector (Sectors).
5. Attempt to bypass the system by giving irrelevant answers ("sandwich").
6. Verify the JSON gate reasoning *does not* stream to the chat UI.
7. Verify the profile read-back preserves old fields and includes the new ones.

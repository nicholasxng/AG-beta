# Agent State Contract — `OnboardingStateAnnotation`

The shared LangGraph state used by the Account Partner (Supervisor) workflow.
This is **the** inter-agent contract: it is threaded between the supervisor
graph and the account partner agent, and it leaks to the client as the
response body of `POST /api/chat` (`{ success: true, ...state }`).

**Source of truth**: [`src/server/agents/account-partner/AccountPartner.ts`](../../../../src/server/agents/account-partner/AccountPartner.ts)
**HTTP surface**: [`contracts/jobs-api.yaml`](../../../AGY-158-artemis-jobs-tracker/contracts/jobs-api.yaml) (`/api/chat`)

---

## State Fields

| Field | Type | Reducer | Default |
|---|---|---|---|
| `messages` | `BaseMessage[]` | append (`x.concat(y)`) | `[]` |
| `profile` | `UserProfile` | shallow merge (`{ ...x, ...(y ?? {}) }`) | `{ status: 'PENDING' }` |
| `pendingOverrides` | `PendingOverride[]` | last-write-wins | `[]` |
| `synthesisFailed` | `boolean` | last-write-wins | `false` |
| `resumeText` | `string` | last-write-wins | `''` |
| `interviewComplete` | `boolean` | last-write-wins | `false` |
| `mode` | `string` | last-write-wins (default `'onboarding'`) | `'onboarding'` |
| `needs_review` | `boolean` | last-write-wins | `false` |
| `user_context` | `string` | last-write-wins | `''` |
| `job_context` | `JobContextPayload \| null` | `null` clears; else last-write-wins | `null` |
| `human_feedback` | `{ action: string; payload?: any } \| null` | `null` clears | `null` |
| `vectors` | `Record<string, Vector>` | shallow merge | 8 pre-seeded vectors (see below) |
| `active_vector` | `string \| null` | last-write-wins (only if `y !== undefined`) | `'compensation'` |
| `interview_turn_count` | `number` | `y` (hard overwrite) | `0` |
| `askedTopics` | `string[]` | union (`new Set([...x, ...y])`) | `[]` |
| `_gate_evaluation` | `any` | `y` (hard overwrite) | `null` |

### `vectors`

`Record<string, { status: 'unasked' | 'asked' | 'probed' | 'complete' | 'deferred'; criteria: string; value: any; evidence: string | null }>`

Pre-seeded keys (7 total; all start `unasked`, `value: null`, `evidence: null`):

| Key | criteria |
|---|---|
| `compensation` | Contains a monetary base floor and/or expected target |
| `environment` | Identifies preference for startup (0-1), growth, or enterprise scale |
| `dealbreakers` | Identifies at least one strict dealbreaker or exclusion in a role |
| `sectors` | Identifies a list of preferred or excluded industries |
| `nextRole` | The title, level floor, and scope of the next desired role |
| `motivations` | Core driving factors for a career move |
| `intangibles` | Cultural or behavioral traits important to the user |

## Reducer Semantics

- **Append**: `messages` accumulates; ordering is preserved.
- **Merge**: `profile` and `vectors` merge partial updates shallowly — nodes may
  patch a slice of `profile` without clobbering the rest.
- **Last-write-wins**: most scalar fields; later writes fully replace.
- **Hard overwrite**: `interview_turn_count` and `_gate_evaluation` always take
  the incoming value (`y`), never coalescing with prior state.
- **Union**: `askedTopics` dedupes on append.
- **Clears**: `job_context` and `human_feedback` reset to `null` when the
  incoming value is `null` (used to acknowledge HITL input and clear it).

## Inter-Agent Usage

- **Supervisor graph** (`src/server/agents/account-partner/AccountPartner.ts`):
  defines the annotation and routes between ingest, generateQuestion, clarify,
  semantic gate, recordAndAdvance, casualChat, and HumanReview nodes.
- **Chat endpoint** (`src/server/api/routes.ts`): spreads `state` from
  `SupervisorWorkflow.invoke()` directly into the HTTP response — any new state
  field is immediately visible to the client, so this contract must stay in
  sync with the annotation.
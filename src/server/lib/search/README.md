# Shared Search Service (`src/server/lib/search`)

> Unified, resilient, and cost-governed search infrastructure supporting neural semantic discovery (Exa), live web grounding (Gemini Google Search), rate-limit circuit breaking, and outbound query PII guards.
>
> **AGY-342**: Google Gemini is retained **only** for Google Search Grounding, the funded fallback behind Exa. Completion runs exclusively on OpenCode Go; there is no Gemini completion or OCR path.

---

## 💡 Why This Exists

Autonomous agents in this platform (such as **Artemis** for job sourcing and **Pheme** for market intelligence) require external web search capabilities to discover opportunities, investigate companies, and monitor industry trends.

Without a shared service layer:
1. **Duplicated Client Code**: Adapters reinvent URL parsing, HTTP request shaping, and error handling across agents.
2. **Quota Burn & Uncontrolled Costs**: External neural search APIs charge surcharges beyond result thresholds. Without strict guardrails, unconstrained queries quickly drain development and production budgets.
3. **Cascading Failures**: When third-party search providers hit rate limits (`429 Too Many Requests`), subsequent agent runs stall or crash without resilient failover.
4. **Data Privacy Leaks**: Candidate identifiers (email, phone, current employer, private memories) risk leaking to third-party search endpoints without deterministic pre-flight sanitization.

The `src/server/lib/search` package solves these problems by providing a standardized, defense-in-depth search pipeline.

---

## 🏛️ Architecture & Capabilities

```mermaid
graph TD
    subgraph Consumers["Agent Layer (Consumers)"]
        ARTEMIS["Artemis (job-finder)"]
        PHEME["Pheme (market-pulse)"]
    end

    subgraph SearchLib["Shared Search Service (src/server/lib/search)"]
        FACADE["index.ts (Barrel Facade)"]
        PII["piiGuard.ts\n(assertNoPII / assertNoPIIOrThrow)"]
        CB["circuitBreaker.ts\n(ProviderCircuitBreaker)"]
        EXA["exaClient.ts\n(searchWithExa)"]
        GGL["googleSearchClient.ts\n(searchWithGoogleGrounding)"]
        URL["urlUtils.ts\n(extractCompanyFromUrl / capitalizeSlug)"]
    end

    subgraph External["External APIs"]
        EXA_API["Exa Neural Search API"]
        GEMINI_API["Gemini API (Google Search Grounding)"]
    end

    Consumers --> FACADE
    FACADE --> PII
    FACADE --> CB
    FACADE --> EXA
    FACADE --> GGL
    FACADE --> URL

    EXA --> EXA_API
    GGL --> GEMINI_API
```

### Module Responsibilities

| Module | Primary Export | Description |
| :--- | :--- | :--- |
| [`types.ts`](./types.ts) | `ExaSearchOptions`, `GroundingSearchResult`, `PiiCandidateContext` | Type contracts, option interfaces, and candidate context boundaries. |
| [`urlUtils.ts`](./urlUtils.ts) | `extractCompanyFromUrl`, `capitalizeSlug` | Canonical ATS domain parser (Greenhouse, Lever, Ashby, Gem, Workable, direct domains). |
| [`circuitBreaker.ts`](./circuitBreaker.ts) | `ProviderCircuitBreaker` | Per-run latching circuit breaker; instantly trips on HTTP 429 or threshold failures. |
| [`piiGuard.ts`](./piiGuard.ts) | `assertNoPII`, `assertNoPIIOrThrow`, `PiiAssertionError` | Verifies search queries contain ZERO candidate PII before outbound transmission. |
| [`exaClient.ts`](./exaClient.ts) | `searchWithExa` | Exa neural search client enforcing 10-result caps (AGY-193) and missing-key fallback. |
| [`googleSearchClient.ts`](./googleSearchClient.ts) | `searchWithGoogleGrounding` | Gemini LLM caller with Google Search tool grounding and structured chunk parsing. |
| [`index.ts`](./index.ts) | All modules | Convenient barrel export for downstream imports. |

---

## 🚀 Quick Start

### 1. Pre-Flight PII Assertion

Always sanitize queries before dispatching to external search APIs:

```typescript
import { assertNoPIIOrThrow, type PiiCandidateContext } from '../lib/search';

const context: PiiCandidateContext = {
  resume: { company: 'Acme Corp', candidateName: 'Jane Doe' },
  searchBrief: { currentEmployer: 'Acme Corp' },
  careerMemories: [{ memory: 'Confidential project Apollo details' }],
};

// Clean query — passes silently:
assertNoPIIOrThrow('(site:greenhouse.io) ("Staff Engineer") ("TypeScript")', context);

// Leaky query — throws PiiAssertionError immediately:
// assertNoPIIOrThrow('openings for Jane Doe at Acme Corp', context);
```

### 2. Neural Search with Exa (`searchWithExa`)

```typescript
import { searchWithExa } from '../lib/search';

// Automatically caps at 10 results and derives 30-day published date ceiling
const results = await searchWithExa(
  'high-growth AI startup engineering jobs',
  {
    daysBack: 30,
    includeDomains: ['boards.greenhouse.io', 'jobs.ashbyhq.com'],
    category: 'company',
  }
);

for (const result of results) {
  console.log(`[${result.score}] ${result.title} -> ${result.url}`);
}
```

### 3. Live Web Grounding with Google Search (`searchWithGoogleGrounding`)

```typescript
import { searchWithGoogleGrounding } from '../lib/search';

try {
  const groundedResult = await searchWithGoogleGrounding(
    'Find current news and funding rounds for Mistral AI in 2026',
    {
      model: 'gemini-3.8-flash',
      temperature: 0,
    }
  );

  console.log('Synthesis:', groundedResult.text);
  console.log('Cited Sources:', groundedResult.chunks.map(c => c.web?.uri));
} catch (err: any) {
  console.warn('Grounding query failed:', err.message);
}
```

### 4. Resilient Multi-Channel Failover with `ProviderCircuitBreaker`

```typescript
import {
  ProviderCircuitBreaker,
  searchWithExa,
  searchWithGoogleGrounding,
  extractCompanyFromUrl,
} from '../lib/search';

const circuitBreaker = new ProviderCircuitBreaker(2);

async function findOpportunities(query: string) {
  // Step 1: Attempt Primary Channel (Exa Neural Search)
  if (circuitBreaker.isAvailable('exa')) {
    try {
      const exaResults = await searchWithExa(query);
      if (exaResults.length > 0) {
        circuitBreaker.recordSuccess('exa');
        return exaResults.map(r => ({
          company: extractCompanyFromUrl(r.url),
          url: r.url,
          title: r.title,
        }));
      }
    } catch (err: any) {
      // 429 Too Many Requests trips circuit immediately; 5xx increments failure counter
      circuitBreaker.recordFailure('exa', err.status);
    }
  }

  // Step 2: Automatic Fallback (Google Search Grounding)
  if (circuitBreaker.isAvailable('googleSearch')) {
    try {
      const grounded = await searchWithGoogleGrounding(query);
      circuitBreaker.recordSuccess('googleSearch');
      return grounded.chunks.map(chunk => ({
        company: extractCompanyFromUrl(chunk.web?.uri || ''),
        url: chunk.web?.uri || '',
        title: chunk.web?.title || 'Unknown Role',
      }));
    } catch (err: any) {
      circuitBreaker.recordFailure('googleSearch', err.status);
    }
  }

  return [];
}
```

---

## 🛡️ Financial & Operational Guardrails

### 1. Base Pricing Tier Cap (`AGY-193` / `ADR-006`)
- Exa bills at **$7.00 per 1,000 requests** for up to 10 results, but charges per-result surcharges for results 11–100.
- `searchWithExa` defaults `numResults` to **`10`**.
- If a caller specifies `numResults > 10` without setting `allowMeteredOverage: true`, the client logs a warning and clamps `numResults` to **`10`**, preventing unbudgeted API surcharges.

### 2. Missing API Key Contract
- When `EXA_API_KEY` is not present in the environment (e.g., local tests or unconfigured dev environments), `searchWithExa` logs a warning and returns `[]` rather than throwing an unhandled exception.
- Actual HTTP or network errors (429 rate limit, 500 server error, timeout) re-throw so the calling agent's `ProviderCircuitBreaker` can track provider health and initiate failover.

### 3. Per-Run Circuit Latching
- In `ProviderCircuitBreaker`, once a provider trips (on 429 or when consecutive failures hit threshold), it acts as a per-run latch: subsequent calls during that execution instance immediately bypass the provider without hammering external endpoints.
- An explicit `reset(provider?: string)` method is provided for cross-run cleanup and testing.

---

## 🧪 Testing

Run the dedicated test suite for the search package:

```bash
npx vitest run src/server/lib/search
```

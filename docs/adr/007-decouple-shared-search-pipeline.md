# ADR 007: Decouple Shared Search Pipeline into Agent-Agnostic Infrastructure

**Status:** Accepted  
**Date:** 2026-09-03  
**Context:** Shared Search Service & Multi-Agent Architecture (`AGY-194`, `AGY-132`, `AGY-137`)  

---

## 1. Problem Statement

Prior to this architectural change, the external search infrastructure (Exa neural search, Gemini Google Search Grounding, provider circuit breaking, outbound query PII guards, and ATS URL parsing) was embedded directly inside the Artemis job discovery agent (`src/server/agents/job-finder/`).

This introduced four architectural challenges:

1. **Intra-Agent Code Duplication (Principle 4 Violation)**:
   `extractCompanyFromUrl` and `capitalizeSlug` were copy-pasted across `exaAdapter.ts` and `googleSearchProvider.ts`. Furthermore, subtle domain divergences existed: `exaAdapter.ts` supported `gem.com` and `workable.com`, while `googleSearchProvider.ts` lacked explicit support for these two ATS platforms.
2. **Cross-Agent Coupling & Monolithic Growth**:
   The upcoming market intelligence agent (**Pheme**) and company intelligence tools require the exact same search capabilities (neural search for research papers/company updates, and live Google Search Grounding for breaking news). Forcing Pheme to import from Artemis would violate bounded context isolation, while duplicating the adapters would multiply maintenance toil.
3. **Defense-in-Depth Query Privacy**:
   Validating queries against candidate PII (email, phone, current employer, name, career memories) is a global compliance invariant for any autonomous agent dispatching queries to third-party endpoints. It belongs in the search infrastructure layer, not private agent internals.
4. **Scattered Cost & Resilience Governance**:
   Rate-limit circuit breaking (`ProviderCircuitBreaker`) and Exa base-tier pricing caps (`numResults: 10` per AGY-193) were defined ad-hoc inside `jobFinderRunner.ts`.

---

## 2. Decision & Technical Design

We extracted the search pipeline from `src/server/agents/job-finder/` into a dedicated, agent-agnostic library at `src/server/lib/search/`.

### 2.1 Component Topology

```mermaid
graph TD
    subgraph AgentLayer["Specialist Agents (Domain Layer)"]
        subgraph ArtemisAgent["job-finder (Artemis)"]
            JFR["jobFinderRunner.ts"]
            J_EXA["exaAdapter.ts\n(ATS query shaping & candidate mapping)"]
            J_GGL["googleSearchProvider.ts\n(Candidate markdown parser)"]
        end

        subgraph PhemeAgent["market-pulse (Pheme - Planned)"]
            P_RUN["phemeRunner.ts"]
            P_MISS["missionRunner.ts\n(Dossier & Playbook builder)"]
        end
    end

    subgraph SharedSearch["Shared Search Infrastructure (src/server/lib/search/)"]
        direction TB
        INDEX["index.ts (Barrel Facade)"]
        PII_G["piiGuard.ts\n(assertNoPII / assertNoPIIOrThrow)"]
        CB_MOD["circuitBreaker.ts\n(ProviderCircuitBreaker)"]
        EXA_C["exaClient.ts\n(searchWithExa)"]
        GGL_C["googleSearchClient.ts\n(searchWithGoogleGrounding)"]
        URL_U["urlUtils.ts\n(extractCompanyFromUrl / capitalizeSlug)"]
    end

    subgraph ExternalProviders["External Search Providers"]
        EXA_API["Exa.ai API\n(Neural Search)"]
        GEMINI_API["Gemini API\n(Google Search Grounding)"]
    end

    JFR --> J_EXA
    JFR --> J_GGL
    JFR --> CB_MOD

    P_RUN --> INDEX
    P_MISS --> INDEX

    J_EXA --> PII_G
    J_EXA --> EXA_C
    J_EXA --> URL_U

    J_GGL --> PII_G
    J_GGL --> GGL_C
    J_GGL --> URL_U

    EXA_C --> EXA_API
    GGL_C --> GEMINI_API
```

### 2.2 Core Modules

1. **Canonical `urlUtils.ts` (Superset Invariant)**:
   Adopts `exaAdapter`'s implementation as canonical, supporting `greenhouse.io` (including `job-boards.greenhouse.io`), `lever.co`, `ashbyhq.com`, `gem.com`, `workable.com`, career subdomains (`careers.company.com`), and meaningful direct employer domains.
2. **Provider Circuit Breaker (`circuitBreaker.ts`)**:
   Tracks consecutive failures and instantly trips on HTTP 429 (`Too Many Requests`). Enforces per-run latching to prevent retry stampedes and provides an explicit `reset(provider?: string)` method.
3. **Outbound PII Guard (`piiGuard.ts`)**:
   Enforces deterministic pre-flight sanitization using lean `PiiCandidateContext`, rejecting queries with email/phone regex matches, candidate current employer, candidate name parts, or verbatim career memories.
4. **Exa Neural Client (`exaClient.ts`)**:
   Enforces AGY-193 financial guardrail by defaulting `numResults` to 10 and clamping queries exceeding 10 unless `allowMeteredOverage: true` is explicitly passed. Safely returns `[]` with a warning log when `EXA_API_KEY` is not configured (unless an injected `customClient` is provided, enabling hermetic test execution). Preserves Exa's native `useAutoprompt` behavior (on by default for neural search) unless explicitly configured in options, while re-throwing runtime execution errors with preserved HTTP status for circuit breaker tracking.
5. **Google Search Grounding Client (`googleSearchClient.ts`)**:
   Wraps Gemini API search grounding (`tools: [{ googleSearch: {} }]`), accepting typed `customLLMCaller` injections and parsing structured citation chunks and synthesis text.
6. **Package Documentation & Barrel (`README.md` & `index.ts`)**:
   Exposes clean exports and comprehensive architectural and quickstart documentation.

### 2.3 Runtime Resilience Sequence

```mermaid
sequenceDiagram
    autonumber
    participant Agent as Agent Runner (Artemis / Pheme)
    participant PII as piiGuard.ts
    participant CB as ProviderCircuitBreaker
    participant Exa as exaClient.ts
    participant Google as googleSearchClient.ts
    participant URL as urlUtils.ts

    Agent->>PII: assertNoPIIOrThrow(query, context)
    alt Candidate PII Detected
        PII-->>Agent: ❌ Throws PiiAssertionError (Aborts query)
    else Query Clean
        PII-->>Agent:  Query Sanitized
    end

    Agent->>CB: isAvailable('exa')
    alt Exa Circuit Available
        Agent->>Exa: searchWithExa(query, { numResults: 10 })
        alt Exa Returns Results (200 OK)
            Exa-->>Agent: ExaSearchResult[]
            Agent->>CB: recordSuccess('exa')
        else Exa Fails (429 Rate Limit or 5xx)
            Exa-->>Agent: Error (HTTP 429)
            Agent->>CB: recordFailure('exa', 429)
            Note over CB: ⚡ Circuit Trips for 'exa'
        end
    end

    opt Exa Failed, Tripped, or Yielded 0
        Agent->>CB: isAvailable('googleSearch')
        alt Google Search Available
            Agent->>Google: searchWithGoogleGrounding(query)
            Google-->>Agent: GroundingSearchResult (text + chunks)
            Agent->>CB: recordSuccess('googleSearch')
        end
    end

    Agent->>URL: extractCompanyFromUrl(url)
    URL-->>Agent: Normalized Company Name
```

---

## 3. Backwards Compatibility Guarantees

Artemis was refactored with 100% backwards compatibility:
- `src/server/agents/job-finder/adapters/exaAdapter.ts`: Re-exports `extractCompanyFromUrl` and retains `ExaAdapterOptions`.
- `src/server/agents/job-finder/adapters/googleSearchProvider.ts`: Re-exports `extractCompanyFromUrl` and `GroundingChunk`; preserves existing `try/catch` wrapper returning `[]`.
- `src/server/agents/job-finder/jobFinderRunner.ts`: Re-exports `ProviderCircuitBreaker`.
- `src/server/agents/job-finder/piiAssertion.ts`: Re-exports `assertNoPII`, `assertNoPIIOrThrow`, `PiiAssertionError`, and `PiiAssertionResult`.

All 15 existing test suites and 104+ unit/integration tests in `src/server/agents/job-finder` continue to pass without modification.

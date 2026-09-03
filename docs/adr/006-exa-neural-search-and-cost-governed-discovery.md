# ADR 006: Exa Neural ATS Search, Market Intelligence & Financial Discovery Guardrails

**Status:** Accepted  
**Date:** 2026-09-02  
**Context:** Artemis Background Job Discovery Agent (\`AGY-132\`, \`AGY-137\`, \`AGY-185\`–\`AGY-193\`)  

---

## 1. Problem Statement

Three architectural and operational challenges affected the Artemis autonomous job discovery agent:

1. **Discovery Blind Spots with Direct ATS Scraping**:
   Direct ATS polling (\`boards.greenhouse.io\`, \`jobs.lever.co\`, \`jobs.ashbyhq.com\`) is highly deterministic and free, but strictly requires pre-known company slugs. It cannot discover high-growth startups, newly funded series rounds, or stealth employers outside the candidate's initial company list.
   
2. **Search Grounding Latency & HTML Ingestion Variance**:
   While Google Search Grounding provides broad web coverage, parsing arbitrary career site HTML structures produced high variance in job descriptions, requiring secondary scraping and filtering overhead.

3. **Metered Search Costs & Development Quota Burn**:
   External neural search APIs bill on per-request and per-result tiers. Without strict architectural controls:
   - On-boot scheduler triggers in local development (\`tsx watch\` and \`npm run dev\`) fired unprompted discovery sweeps on every file save, draining API quotas.
   - Requesting more than 10 results per query incurred metered surcharges and redundant page content scraping.
   - Repeating neural searches across every iteration of a multi-iteration discovery loop multiplied search expenditure without proportional yield.

4. **Lack of Macro Company & Investment Context**:
   Raw job postings omit business health signals: Is the employer seed-stage, a venture-backed scaleup, or a public company? Is the team actively expanding or replacing attrition? Candidates had to leave the application to conduct secondary market research.

---

## 2. Decision & Technical Design

### 2.1 Exa Neural ATS Search Adapter (\`exaAdapter.ts\`)
We integrated [Exa](https://exa.ai) as our primary semantic search channel for applicant tracking systems:
- **Subdomain Boundary**: Queries are strictly scoped to verified ATS domains:
  - \`boards.greenhouse.io\`
  - \`jobs.lever.co\`
  - \`jobs.ashbyhq.com\`
  - \`jobs.gem.com\`
  - \`careers.workable.com\`
- **Publish Date Recency**: Enforces a rolling 30-day publish ceiling (\`startPublishedDate = now - 30d\`) to eliminate stale or closed listings.
- **Pre-Call PII Guard**: Executes \`assertNoPIIOrThrow(query, context)\` prior to making external requests, ensuring candidate identifiers never leak to external search endpoints.
- **Source Attribution**: Emits candidate records with \`source.type = 'NEURAL_SEARCH'\` and \`source.sourcePlatform = 'exa_neural_search'\`.

### 2.2 Dual-Channel Fallback & Circuit Breaker Architecture
In [\`jobFinderRunner.ts\`](../../src/server/agents/job-finder/jobFinderRunner.ts):
- **Primary Channel 2**: Exa Neural Search runs as the primary semantic discovery mechanism.
- **Circuit Breaker Resilience**: The \`ProviderCircuitBreaker\` tracks consecutive failures and HTTP status codes:
  - On 429 (rate limit) or consecutive 5xx errors, \`circuitBreaker.recordFailure('exa', status)\` immediately trips the circuit.
  - Errors propagate from \`exaAdapter.ts\` to trigger graceful, zero-latency failover to **Google Search Grounding** (\`executeSearchGroundingDiscovery\`).
  - Stored execution diagnostics record \`circuitBreakerStatus\` for observability.

### 2.3 Financial Guardrails & Cost Governance
To maintain strict cost ceilings across local development, CI, and Cloud Run production:
1. **Base Pricing Tier Cap (\`T082 / AGY-193\`)**:
   Default \`numResults\` is capped at **\`10\`**. This guarantees searches remain strictly within Exa's **\$7.00 per 1,000 requests** base tier with **\$0.00** extra-result surcharges, while cutting text-scraping volume by 33%.
2. **Query Iteration Throttling (\`T083 / AGY-193\`)**:
   Exa neural queries are executed **exclusively on Iteration 1**. If target yield is not satisfied, Iterations 2+ automatically route to free direct ATS boards and Google Search Grounding (5,000 free queries/month), reducing Exa run costs by **~79%** (~$0.017 vs ~$0.081 per run).
3. **Local Development Scheduler Guard (\`T080 / AGY-192\`)**:
   In [\`scheduler.ts\`](../../src/server/agents/job-finder/scheduler.ts), the on-boot catch-up sweep requires \`NODE_ENV === 'production' || config.enableDevBootSweep === true\`. Development boots and \`tsx watch\` reloads skip unprompted sweeps by default.

### 2.4 Market Intelligence & Executive Advisor Take (\`scoringEngine.ts\`)
During batched 5D candidate evaluation in Gemini 3.7 Flash:
- **\`companyMarketContext\`**: Extracts \`category\` (domain sector), \`fundingContext\` (e.g. Series A/B, Late-Stage Unicorn, Public), and \`hiringSignal\` (growth vs team backfill).
- **\`advisorTake\`**: Generates 3 concise, strategic bullet points tailored directly to the candidate's career memories, sabbatical learnings, and search brief preferences.

### 2.5 Hydration State Protection (\`JobsView.tsx\`)
In [\`JobsView.tsx\`](../../src/client/components/views/JobsView.tsx):
- The "Run Artemis Scan" trigger is disabled when \`isDiscovering || isLoading\`.
- Replaces label with \`"Connecting..."\` and an active spinner during initial \`GET /api/jobs\` load.
- Adds defensive early returns and \`.pipeline-connecting-indicator\` pulse to prevent duplicate run requests.

---

## 3. Consequences

### Positive
- **Expanded Semantic Reach**: Discovers emerging, high-fit tech opportunities on major ATS platforms without requiring manual company directory maintenance.
- **Predictable, Minimal Expenditure**: Costs capped at ~\$0.007 per single-iteration search with zero extra result surcharges.
- **Protected Developer Experience**: Zero unprompted API spend on dev restarts or hot-reloading.
- **Actionable Decision Context**: Candidates receive funding stages, market category context, and personalized strategic fit analysis directly on their Kanban cards and drawer.

### Trade-offs & Mitigations
- **API Key Dependency**: Requires \`EXA_API_KEY\`. Mitigated by automatic, circuit-broken fallback to Google Search Grounding when unconfigured or exhausted.
- **Result Count vs Recall**: Capping at 10 results per query limits batch width, but quality is maintained via precise neural prompts and high-signal ATS domain scoping.

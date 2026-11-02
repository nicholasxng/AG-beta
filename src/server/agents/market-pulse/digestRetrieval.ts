import { searchWithExa, ProviderCircuitBreaker } from '../../lib/search';
import type { ExaSearchResult } from '../../lib/search/types';

export const EXA_CIRCUIT_COOLDOWN_MS = 5 * 60 * 1000;

const digestCircuitBreaker = new ProviderCircuitBreaker(3);
let digestCircuitTrippedAt: number | null = null;

export function resetDigestCircuitBreakerForTests(): void {
  digestCircuitBreaker.reset('exa');
  digestCircuitTrippedAt = null;
}

function isDigestCircuitOpen(): boolean {
  if (digestCircuitBreaker.isAvailable('exa')) {
    return false;
  }
  if (
    digestCircuitTrippedAt !== null &&
    Date.now() - digestCircuitTrippedAt >= EXA_CIRCUIT_COOLDOWN_MS
  ) {
    digestCircuitBreaker.reset('exa');
    digestCircuitTrippedAt = null;
    return false;
  }
  return true;
}

function recordDigestExaFailure(status?: number): void {
  digestCircuitBreaker.recordFailure('exa', status);
  if (!digestCircuitBreaker.isAvailable('exa') && digestCircuitTrippedAt === null) {
    digestCircuitTrippedAt = Date.now();
  }
}

function recordDigestExaSuccess(): void {
  digestCircuitBreaker.recordSuccess('exa');
}

function buildE2eMockExaResults(calendarDate: string, seed = 'initial'): ExaSearchResult[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: `e2e-${seed}-1`,
      url: `https://arstechnica.com/ai/cluster-program-management-${calendarDate}-${seed}`,
      title: 'How AI Labs Coordinate Multi-Cluster Infrastructure Programs',
      text: 'Fast-growing AI labs are centralizing technical program management across GPU cluster networking, scheduling, and capacity engineering teams.',
      publishedDate: nowIso,
    },
    {
      id: `e2e-${seed}-2`,
      url: `https://theinformation.com/articles/cloud-finops-governance-${calendarDate}-${seed}`,
      title: 'Cloud FinOps Telemetry Reshapes AI Workload Capacity Planning',
      text: 'Engineering leaders are pairing unit-cost telemetry with reserved capacity governance to keep inference latency and spend predictable.',
      publishedDate: nowIso,
    },
    {
      id: `e2e-${seed}-3`,
      url: `https://semafor.com/article/platform-engineering-hiring-${calendarDate}-${seed}`,
      title: 'Platform Engineering Teams Prioritize Distributed Systems Reliability',
      text: 'Enterprise and growth-stage technology companies are expanding senior platform and infrastructure leadership roles across North America.',
      publishedDate: nowIso,
    },
    {
      id: `e2e-${seed}-4`,
      url: `https://wired.com/story/open-weights-enterprise-adoption-${calendarDate}-${seed}`,
      title: 'Enterprise Adoption of Open-Weight Models Drives Custom Infra Demand',
      text: 'Organizations deploying fine-tuned open-weight models in production are investing in dedicated internal developer platforms and observability.',
      publishedDate: nowIso,
    },
    {
      id: `e2e-${seed}-5`,
      url: `https://register.com/2026/interconnect-standards-ai-${calendarDate}-${seed}`,
      title: 'Next-Generation Interconnect Standards Target AI Training Bottlenecks',
      text: 'Hardware and cloud vendors are collaborating on open interconnect specifications to reduce tail latency in distributed training runs.',
      publishedDate: nowIso,
    },
    {
      id: `e2e-${seed}-6`,
      url: `https://venturebeat.com/ai/developer-productivity-metrics-${calendarDate}-${seed}`,
      title: 'How Staff Engineering Orgs Measure AI-Assisted Delivery Velocity',
      text: 'Platform leaders are moving beyond lines-of-code metrics toward cycle-time stability and change-failure rate benchmarks.',
      publishedDate: nowIso,
    },
    {
      id: `e2e-${seed}-7`,
      url: `https://techcrunch.com/2026/data-pipeline-governance-${calendarDate}-${seed}`,
      title: 'Real-Time Feature Stores and Streaming Governance in Modern AI Stacks',
      text: 'Data infrastructure teams are unifying batch and streaming pipelines to support low-latency retrieval and compliance auditing.',
      publishedDate: nowIso,
    },
  ];
}

export async function executeExaDigestRetrieval(
  queries: Array<{ angle: string; query: string; numResults: number }>,
  calendarDate: string,
  trigger: 'daily_initial' | 'chat_refresh'
): Promise<ExaSearchResult[]> {
  if (process.env.E2E_MOCK_FIRESTORE === 'true' && process.env.VITEST !== 'true') {
    return buildE2eMockExaResults(calendarDate, `${trigger}-${Date.now()}`);
  }

  if (isDigestCircuitOpen()) {
    throw new Error('EXA_CIRCUIT_OPEN');
  }

  const settled = await Promise.allSettled(
    queries.map((q) => searchWithExa(q.query, { numResults: q.numResults, daysBack: 14 }))
  );

  const combined: ExaSearchResult[] = [];
  let failureCount = 0;

  for (const res of settled) {
    if (res.status === 'fulfilled') {
      recordDigestExaSuccess();
      combined.push(...res.value);
    } else {
      failureCount += 1;
      recordDigestExaFailure();
    }
  }

  if (failureCount === queries.length) {
    throw new Error('EXA_ALL_QUERIES_FAILED');
  }

  return combined;
}

/**
 * Shared Specialist Agent Kit Interfaces (Feature 008 / Multi-Agent Framework)
 */

export interface ContextSource<TContext> {
  hydrate(candidateId: string): Promise<TContext>;
}

export interface KnowledgeReturn<TResult> {
  success: boolean;
  data?: TResult;
  diagnostics?: Record<string, unknown>;
  error?: string;
}

export interface BaseAgentConfig {
  agentId: string;
  version: string;
  lockTtlMs?: number; // default 30 * 60 * 1000 (30 mins)
}

export interface AgentRunner<TContext, TResult> {
  run(candidateId: string, options?: { forceRun?: boolean }): Promise<KnowledgeReturn<TResult>>;
}

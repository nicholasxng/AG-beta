import { AgentRunner, BaseAgentConfig, ContextSource, KnowledgeReturn } from './types.js';
import { acquireLeaseLock, releaseLeaseLock } from './leaseLock.js';

export function createAgentRunner<TContext, TResult>(
  config: BaseAgentConfig,
  contextSource: ContextSource<TContext>,
  executeFn: (ctx: TContext, options?: { forceRun?: boolean }) => Promise<TResult>
): AgentRunner<TContext, TResult> {
  return {
    async run(candidateId: string, options?: { forceRun?: boolean }): Promise<KnowledgeReturn<TResult>> {
      const lock = await acquireLeaseLock(candidateId, config.agentId, config.lockTtlMs);
      if (!lock.acquired) {
        return {
          success: false,
          error: `Failed to acquire execution lock: ${lock.reason || 'ACTIVE_LOCK_HELD'}`,
          diagnostics: { reason: lock.reason },
        };
      }

      try {
        const context = await contextSource.hydrate(candidateId);
        const result = await executeFn(context, options);
        return {
          success: true,
          data: result,
        };
      } catch (err: any) {
        return {
          success: false,
          error: err?.message || String(err),
          diagnostics: {
            stack: err?.stack,
          },
        };
      } finally {
        if (lock.lockId) {
          await releaseLeaseLock(candidateId, lock.lockId);
        }
      }
    },
  };
}

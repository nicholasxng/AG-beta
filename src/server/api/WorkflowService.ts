import { createWorkflow } from '../agents/workflow';
import { isLinkTrulyActive } from '../lib/link_checker';
import type { Job } from '../types';
import type { LLMConfig } from '../lib/llm';
import { getLlmModels } from '../config/env';
import logger from '../lib/logger';

type ChunkHandler = (chunk: string) => void;

export class WorkflowService {
  static buildLLMConfig(
    llmConfig?: any,
    onChunk?: ChunkHandler,
    options: { persisted?: boolean } = {},
  ): LLMConfig {
    const models = getLlmModels();
    // Persisted checkpoints may carry a model ID from a retired provider. Only
    // non-model overrides are safe to carry forward; the configured catalog is
    // the source of truth for model identity.
    const allowedOverrides = options.persisted
      ? (['temperature', 'maxOutputTokens'] as const)
      : (['primaryModel', 'fallbackModel', 'temperature', 'maxOutputTokens'] as const);
    const overrides: Partial<LLMConfig> = {};

    if (llmConfig && typeof llmConfig === 'object') {
      for (const key of allowedOverrides) {
        if (llmConfig[key] !== undefined) {
          (overrides as any)[key] = llmConfig[key];
        }
      }
      // Backward-compatible model selector: the legacy UI sends `model`.
      if (!options.persisted && llmConfig.model !== undefined && overrides.primaryModel === undefined) {
        overrides.primaryModel = llmConfig.model;
      }
    }

    return {
      primaryModel: models.primary,
      fallbackModel: models.fallback,
      ...overrides,
      ...(onChunk ? { onChunk } : {}),
    };
  }

  static async validateJobLinks(jobs: Job[]): Promise<Job[]> {
    const CONCURRENCY_LIMIT = 5;
    const results: Job[] = new Array(jobs.length);
    let currentIndex = 0;

    const worker = async () => {
      while (currentIndex < jobs.length) {
        const index = currentIndex++;
        const job = jobs[index];

        if (job.link) {
          const linkStatus = await isLinkTrulyActive(job.link);
          if (!linkStatus.active) {
            results[index] = { ...job, inactive: true, inactiveReason: linkStatus.reason };
            continue;
          }
        }
        results[index] = job;
      }
    };

    const workers = Array.from({ length: Math.min(CONCURRENCY_LIMIT, jobs.length) }).map(worker);
    await Promise.all(workers);

    return results;
  }

  static async startAssessment(params: {
    background: string;
    jobs: Job[];
    llmConfig?: any;
    threadId: string;
    onChunk?: ChunkHandler;
  }) {
    const validatedJobs = await this.validateJobLinks(params.jobs);
    const workflow = createWorkflow();
    const config = { configurable: { thread_id: params.threadId } };

    await workflow.invoke(
      {
        background: params.background,
        jobs: validatedJobs,
        llmConfig: this.buildLLMConfig(params.llmConfig, params.onChunk),
        logs: ['Starting assessment...'],
      },
      config,
    );

    return workflow.getState(config);
  }

  static async resumeWorkflow(params: {
    threadId: string;
    stateUpdates?: any;
    llmConfig?: any;
    onChunk?: ChunkHandler;
  }) {
    const workflow = createWorkflow();
    const config = { configurable: { thread_id: params.threadId } };

    if (params.stateUpdates) {
      const stateUpdates = { ...params.stateUpdates };
      if (stateUpdates && typeof stateUpdates === 'object' && stateUpdates.llmConfig) {
        // State updates are client-supplied too; apply the same allowlist so a
        // request cannot smuggle provider/credential/tool fields into the graph.
        stateUpdates.llmConfig = this.buildLLMConfig(stateUpdates.llmConfig, params.onChunk);
      }
      await workflow.updateState(config, stateUpdates);
    }

    const currentState = await workflow.getState(config);
    // Legacy checkpoints may still carry a Gemini provider/key from the old
    // builder. Rebuild both sides through the allowlist before persisting.
    const persistedConfig = this.buildLLMConfig(currentState.values?.llmConfig, params.onChunk, {
      persisted: true,
    });
    const requestedConfig = params.llmConfig
      ? this.buildLLMConfig(params.llmConfig, params.onChunk)
      : params.onChunk
        ? { onChunk: params.onChunk }
        : {};
    await workflow.updateState(config, {
      llmConfig: {
        ...persistedConfig,
        ...requestedConfig,
      },
    });

    await workflow.invoke(null, config);
    return workflow.getState(config);
  }
}

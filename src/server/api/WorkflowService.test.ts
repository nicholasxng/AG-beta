import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WorkflowService } from './WorkflowService';
import { createWorkflow } from '../agents/workflow';
import { isLinkTrulyActive } from '../lib/link_checker';

vi.mock('../agents/workflow');
vi.mock('../lib/link_checker');

describe('WorkflowService', () => {
  let mockWorkflow: any;

  beforeEach(() => {
    process.env.GEMINI_FALLBACK_MODEL = 'test-fallback';
    vi.clearAllMocks();
    mockWorkflow = {
      invoke: vi.fn(),
      getState: vi.fn().mockResolvedValue({ values: { llmConfig: { model: 'old-model' } } }),
      updateState: vi.fn(),
    };
    vi.mocked(createWorkflow).mockReturnValue(mockWorkflow);
  });

  describe('buildLLMConfig', () => {
    it('applies default fallback model if missing', () => {
      const config = WorkflowService.buildLLMConfig({ model: 'gemini-1.5-pro' });
      expect(config.fallbackModel).toBe('test-fallback');
    });

    it('preserves existing fallback model', () => {
      const config = WorkflowService.buildLLMConfig({
        model: 'gemini-1.5-pro',
        fallbackModel: 'custom-fallback',
      });
      expect(config.fallbackModel).toBe('custom-fallback');
    });

    it('attaches onChunk handler if provided', () => {
      const onChunk = vi.fn();
      const config = WorkflowService.buildLLMConfig({}, onChunk);
      expect(config.onChunk).toBe(onChunk);
    });

    it('allowlists client overrides and rejects privileged provider fields', () => {
      const config = WorkflowService.buildLLMConfig({
        provider: 'gemini',
        geminiApiKey: 'client-injected-gemini-key',
        openCodeApiKey: 'client-injected-opencode-key',
        tools: [{ googleSearch: {} }],
        responseSchema: { type: 'object' },
        primaryModel: 'client-primary',
        fallbackModel: 'client-fallback',
        temperature: 0.4,
        maxOutputTokens: 512,
      });

      expect(config.primaryModel).toBe('client-primary');
      expect(config.fallbackModel).toBe('client-fallback');
      expect(config.temperature).toBe(0.4);
      expect(config.maxOutputTokens).toBe(512);
      expect(config.provider).toBeUndefined();
      expect(config.geminiApiKey).toBeUndefined();
      expect(config.openCodeApiKey).toBeUndefined();
      expect(config.tools).toBeUndefined();
      expect(config.responseSchema).toBeUndefined();
    });
  });

  describe('validateJobLinks', () => {
    it('marks jobs with inactive links', async () => {
      vi.mocked(isLinkTrulyActive).mockImplementation(async (link: string) => {
        if (link === 'bad') return { active: false, reason: '404' };
        return { active: true };
      });

      const jobs = [
        { title: 'A', link: 'good' },
        { title: 'B', link: 'bad' },
        { title: 'C' }, // no link
      ] as any[];

      const validated = await WorkflowService.validateJobLinks(jobs);

      expect(validated[0].inactive).toBeUndefined();
      expect(validated[1].inactive).toBe(true);
      expect(validated[1].inactiveReason).toBe('404');
      expect(validated[2].inactive).toBeUndefined();
    });
  });

  describe('startAssessment', () => {
    it('validates jobs and invokes workflow', async () => {
      vi.mocked(isLinkTrulyActive).mockResolvedValue({ active: true });
      const onChunk = vi.fn();

      await WorkflowService.startAssessment({
        background: 'bg',
        jobs: [{ title: 'Job 1', link: 'http://test.com' }] as any[],
        llmConfig: { model: 'test-model' },
        threadId: 'thread-1',
        onChunk,
      });

      expect(isLinkTrulyActive).toHaveBeenCalledWith('http://test.com');
      expect(mockWorkflow.invoke).toHaveBeenCalledWith(
        expect.objectContaining({
          background: 'bg',
          jobs: expect.arrayContaining([expect.objectContaining({ title: 'Job 1' })]),
          llmConfig: expect.objectContaining({
            primaryModel: 'test-model',
            fallbackModel: 'test-fallback',
            onChunk,
          }),
        }),
        { configurable: { thread_id: 'thread-1' } },
      );
      expect(mockWorkflow.getState).toHaveBeenCalled();
    });
  });

  describe('resumeWorkflow', () => {
    it('updates state and invokes workflow', async () => {
      await WorkflowService.resumeWorkflow({
        threadId: 'thread-2',
        stateUpdates: { some: 'update' },
      });

      expect(mockWorkflow.updateState).toHaveBeenCalledWith(
        { configurable: { thread_id: 'thread-2' } },
        { some: 'update' },
      );
      expect(mockWorkflow.invoke).toHaveBeenCalledWith(null, { configurable: { thread_id: 'thread-2' } });
    });

    it('updates llmConfig correctly', async () => {
      const onChunk = vi.fn();
      await WorkflowService.resumeWorkflow({
        threadId: 'thread-3',
        llmConfig: { model: 'new-model' },
        onChunk,
      });

      expect(mockWorkflow.updateState).toHaveBeenCalledWith(
        { configurable: { thread_id: 'thread-3' } },
        {
          llmConfig: expect.objectContaining({
            primaryModel: 'new-model',
            fallbackModel: 'test-fallback',
            onChunk,
          }),
        },
      );
    });

    it('sanitizes provider and credential fields from stateUpdates', async () => {
      mockWorkflow.getState.mockResolvedValueOnce({
        values: {
          llmConfig: {
            provider: 'gemini',
            geminiApiKey: 'legacy-checkpoint-key',
            primaryModel: 'new-primary',
          },
        },
      });

      await WorkflowService.resumeWorkflow({
        threadId: 'thread-4',
        stateUpdates: {
          llmConfig: {
            provider: 'gemini',
            geminiApiKey: 'injected-key',
            openCodeApiKey: 'injected-opencode-key',
            tools: [{ googleSearch: {} }],
            primaryModel: 'new-primary',
          },
        },
      });

      const firstUpdate = mockWorkflow.updateState.mock.calls[0][1];
      expect(firstUpdate.llmConfig.provider).toBeUndefined();
      expect(firstUpdate.llmConfig.geminiApiKey).toBeUndefined();
      expect(firstUpdate.llmConfig.openCodeApiKey).toBeUndefined();
      expect(firstUpdate.llmConfig.tools).toBeUndefined();
      expect(firstUpdate.llmConfig.primaryModel).toBe('new-primary');

      const secondUpdate = mockWorkflow.updateState.mock.calls[1][1];
      expect(secondUpdate.llmConfig.provider).toBeUndefined();
      expect(secondUpdate.llmConfig.geminiApiKey).toBeUndefined();
      expect(secondUpdate.llmConfig.openCodeApiKey).toBeUndefined();
      expect(secondUpdate.llmConfig.tools).toBeUndefined();
      // Persisted model IDs are not carried forward; the configured catalog wins.
      expect(secondUpdate.llmConfig.primaryModel).not.toBe('new-primary');
    });

    it('strips legacy Gemini fields and model IDs from a persisted checkpoint', async () => {
      mockWorkflow.getState.mockResolvedValueOnce({
        values: {
          llmConfig: {
            provider: 'gemini',
            geminiApiKey: 'legacy-checkpoint-key',
            primaryModel: 'gemini-3.7-flash',
            fallbackModel: 'gemini-3.6-flash',
          },
        },
      });

      await WorkflowService.resumeWorkflow({ threadId: 'thread-5' });

      const update = mockWorkflow.updateState.mock.calls[0][1];
      expect(update.llmConfig.provider).toBeUndefined();
      expect(update.llmConfig.geminiApiKey).toBeUndefined();
      expect(update.llmConfig.primaryModel).not.toBe('gemini-3.7-flash');
      expect(update.llmConfig.fallbackModel).not.toBe('gemini-3.6-flash');
    });
  });
});

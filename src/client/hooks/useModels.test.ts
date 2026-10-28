/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useModels } from './useModels';
import * as apiClient from '../lib/apiClient';

vi.mock('../lib/apiClient');

describe('useModels', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('maps the server catalog without a gemini/gemma filter', async () => {
    vi.mocked(apiClient.fetchModelsApi).mockResolvedValue({
      models: [
        { name: 'deepseek-v4.1-flash', displayName: 'DeepSeek' },
        { name: 'glm-5.3-flash', displayName: 'GLM' },
        { name: 'gemini-3.8-flash', displayName: 'Gemini Grounding' },
      ],
      primaryModel: 'deepseek-v4.1-flash',
      fallbackModel: 'glm-5.3-flash',
      groundingModel: 'gemini-3.8-flash',
      provider: 'opencode',
    });

    const { result } = renderHook(() => useModels());

    await waitFor(() => expect(result.current.availableModels.length).toBe(3));

    expect(result.current.availableModels.map((model) => model.name)).toEqual([
      'deepseek-v4.1-flash',
      'glm-5.3-flash',
      'gemini-3.8-flash',
    ]);
    expect(result.current.availableModels[0].displayName).toContain('Server Default');
  });

  it('preserves a Server Default entry when the configured primary is absent', async () => {
    vi.mocked(apiClient.fetchModelsApi).mockResolvedValue({
      models: [{ name: 'glm-5.3-flash', displayName: 'GLM' }],
      primaryModel: 'missing-model',
    });

    const { result } = renderHook(() => useModels());

    await waitFor(() => expect(result.current.availableModels.length).toBe(2));

    expect(result.current.availableModels[0]).toEqual({
      name: '',
      displayName: 'Server Default',
    });
  });

  it('leaves the catalog empty when the models API fails', async () => {
    vi.mocked(apiClient.fetchModelsApi).mockRejectedValue(new Error('models unavailable'));

    const { result } = renderHook(() => useModels());

    await waitFor(() => expect(apiClient.fetchModelsApi).toHaveBeenCalled());
    expect(result.current.availableModels).toEqual([]);
  });
});

import { TypeSafeClient } from '@typesafe-ai/sdk';
import { getJevConfig } from '../../config/env';

export interface TypeSafeClientOptions {
  apiKey?: string;
  defaultModel?: string;
  timeout?: number;
  retry?: {
    maxRetries?: number;
  };
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
}

/**
 * Factory creating an initialized TypeSafeClient instance.
 *
 * Configures default 1500ms timeout per listing, 1 retry, pinned jev-1.13.0 model,
 * and allows injecting a custom fetch function for hermetic test mocking.
 */
export function createTypeSafeClient(options: TypeSafeClientOptions = {}): TypeSafeClient {
  const envConfig = getJevConfig();
  const apiKey =
    options.apiKey ??
    envConfig.apiKey ??
    process.env.JEV_API_KEY ??
    (process.env.NODE_ENV === 'test' ? 'mock-jev-api-key' : '');
  const defaultModel = options.defaultModel ?? envConfig.model ?? 'jev-1.13.0';
  const timeout = options.timeout ?? envConfig.timeoutMs ?? 1500;

  return new TypeSafeClient({
    apiKey: apiKey || 'unconfigured-jev-api-key',
    defaultModel,
    timeout,
    retry: options.retry ?? { maxRetries: 1 },
    fetch: options.fetch,
    dangerouslyAllowBrowser: true,
  });
}

export const defaultTypeSafeClient = createTypeSafeClient();

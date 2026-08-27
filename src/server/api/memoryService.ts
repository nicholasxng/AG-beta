import logger from '../lib/logger.ts';

const MEM0_API_URL = 'https://api.mem0.ai/v1/memories';

class RetryExhaustedError extends Error {}

export class MemoryService {
  /**
   * Search for relevant memories. Fails open on timeout (returns empty string).
   */
  static async search(threadId: string, query: string): Promise<string> {
    const token = process.env.MEM0_ATLAS_API_KEY;
    if (!token) {
      logger.warn('[MemoryService] Missing MEM0_ATLAS_API_KEY, skipping search');
      return '';
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);

    try {
      const response = await fetch(`${MEM0_API_URL}/search`, {
        method: 'POST',
        headers: {
          Authorization: `Token ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query,
          user_id: threadId,
          top_k: 5,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        logger.error(`[MemoryService] Search failed with status ${response.status}`, { threadId });
        return '';
      }

      const results = await response.json();

      // Map results. Mem0 returns an array of memory objects with `memory` text
      if (Array.isArray(results) && results.length > 0) {
        return results.map((r) => r.memory).join('\n');
      }
      return '';
    } catch (error: any) {
      clearTimeout(timeout);
      if (error.name === 'AbortError') {
        logger.warn('[MemoryService] Search timed out after 1500ms, failing open', { threadId });
      } else {
        logger.error('[MemoryService] Search encountered an error, failing open', { threadId, error: error.message });
      }
      return '';
    }
  }

  /**
   * Retrieves structured career preferences and dealbreaker memories for a candidate from Mem0 SaaS.
   * Returns empty array and fails open gracefully on missing API key, timeouts, or errors.
   */
  static async getCareerMemories(
    userId: string
  ): Promise<Array<{
    id: string;
    memory: string;
    category?: string;
    sentiment?: 'positive' | 'negative' | 'neutral';
    confidence?: number;
  }>> {
    const token = process.env.MEM0_ATLAS_API_KEY;
    if (!token) {
      logger.warn('[MemoryService] Missing MEM0_ATLAS_API_KEY, skipping career memories fetch');
      return [];
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);

    try {
      const response = await fetch(`${MEM0_API_URL}/search`, {
        method: 'POST',
        headers: {
          Authorization: `Token ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: 'career goals work preferences dealbreakers culture tech stack',
          user_id: userId,
          top_k: 10,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        logger.error(`[MemoryService] Career memories fetch failed with status ${response.status}`, { userId });
        return [];
      }

      const results = await response.json();

      if (Array.isArray(results) && results.length > 0) {
        return results
          .map((r: any) => {
            const rawSent = r.metadata?.sentiment || r.sentiment;
            const sentiment: 'positive' | 'negative' | 'neutral' =
              rawSent === 'negative' ? 'negative' : rawSent === 'neutral' ? 'neutral' : 'positive';
            return {
              id: r.id || `mem-${Math.random().toString(36).slice(2, 9)}`,
              memory: r.memory || '',
              category: r.metadata?.category || r.category || 'CareerPreference',
              sentiment,
              confidence: typeof r.score === 'number' ? r.score : r.confidence,
            };
          })
          .filter((m: any) => Boolean(m.memory));
      }
      return [];
    } catch (error: any) {
      clearTimeout(timeout);
      if (error.name === 'AbortError') {
        logger.warn('[MemoryService] Career memories search timed out after 1500ms, failing open', { userId });
      } else {
        logger.error('[MemoryService] Career memories search encountered an error, failing open', {
          userId,
          error: error?.message,
        });
      }
      return [];
    }
  }

  /**
   * Add a batch of messages to the user's thread with exponential backoff on HTTP 429
   */
  static async add(
    threadId: string, 
    messages: { role: 'user' | 'assistant' | 'coach'; content: string }[], 
    options?: { metadata?: Record<string, string>; customInstructions?: string },
    maxRetries = 3
  ): Promise<void> {
    const token = process.env.MEM0_ATLAS_API_KEY;
    if (!token) {
      logger.warn('[MemoryService] Missing MEM0_ATLAS_API_KEY, skipping add');
      return;
    }

    // Map 'coach' to 'assistant'
    const mappedMessages = messages.map(m => ({
      role: m.role === 'coach' ? 'assistant' : m.role,
      content: m.content
    }));

    let attempt = 0;

    while (attempt < maxRetries) {
      try {
        const body: any = {
          messages: mappedMessages,
          user_id: threadId,
          infer: true,
        };
        
        if (options?.metadata) body.metadata = options.metadata;
        if (options?.customInstructions) body.custom_instructions = options.customInstructions;

        const response = await fetch(MEM0_API_URL + '/', {
          method: 'POST',
          headers: {
            Authorization: `Token ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        });

        if (response.ok) {
          logger.debug('[MemoryService] Successfully added memory batch', { threadId });
          return;
        }

        if (response.status === 429) {
          attempt++;
          if (attempt >= maxRetries) {
            throw new RetryExhaustedError(`Failed to add memory after retries`);
          }
          const delay = Math.pow(2, attempt - 1) * 1000; // 1s, 2s, 4s...
          logger.warn(`[MemoryService] Rate limited (429), retrying in ${delay}ms`, { threadId, attempt });
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }

        const responseText = await response.text().catch(() => 'No body');
        logger.error(`[MemoryService] Memory add failed with status ${response.status}`, { threadId, responseBody: responseText });
        return; // Fail open on 500 etc.
      } catch (error: any) {
        if (error instanceof RetryExhaustedError) {
          throw error;
        }
        if (attempt >= maxRetries - 1) {
          logger.error('[MemoryService] Exhausted retries adding memory', { threadId, error: error.message });
          throw new Error('Failed to add memory after retries');
        }
        attempt++;
        const delay = Math.pow(2, attempt - 1) * 1000;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }
}

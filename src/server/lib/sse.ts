import { Response } from 'express';
import logger from './logger.ts';

export function withSSE(res: Response, handler: (onChunk: (chunk: string) => void) => Promise<any>) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  const onChunk = (chunk: string) => {
    res.write(`data: ${JSON.stringify({ type: 'chunk', text: chunk })}\n\n`);
  };

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 15000);

  const cleanup = () => {
    clearInterval(heartbeat);
  };

  handler(onChunk)
    .then((result) => {
      cleanup();
      logger.info('[SSE] Stream ended successfully', { hasResult: !!result });
      res.write(`data: ${JSON.stringify({ type: 'done', result })}\n\n`);
      res.end();
    })
    .catch((error) => {
      cleanup();
      logger.error('[SSE] Stream error', {
        error: error.message,
        stack: error.stack,
      });
      res.write(
        `data: ${JSON.stringify({
          type: 'error',
          code: 'UPSTREAM_STREAM_FAILED',
          error: error.message || 'Stream processing failed',
          canRetry: true,
        })}\n\n`
      );
      res.end();
    });
}

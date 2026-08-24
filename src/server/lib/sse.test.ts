import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { withSSE } from './sse.ts';
import type { Response } from 'express';
import logger from './logger.ts';

vi.mock('./logger.ts', () => ({
  default: {
    info: vi.fn(),
    error: vi.fn(),
  },
}));

describe('withSSE', () => {
  let mockRes: Partial<Response>;
  let res: Response;

  beforeEach(() => {
    mockRes = {
      setHeader: vi.fn(),
      write: vi.fn(),
      end: vi.fn(),
    };
    res = mockRes as Response;
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('sets correct headers for SSE', async () => {
    // Tests: SSE response headers are correctly set
    const p = Promise.resolve({ status: 'ok' });
    withSSE(res, () => p);

    expect(mockRes.setHeader).toHaveBeenCalledWith('Content-Type', 'text/event-stream');
    expect(mockRes.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-cache');
    expect(mockRes.setHeader).toHaveBeenCalledWith('Connection', 'keep-alive');
    expect(mockRes.setHeader).toHaveBeenCalledWith('X-Accel-Buffering', 'no');

    await p;
  });

  it('handles chunks and successful completion', async () => {
    // Tests: withSSE chunk forwarding and stream completion
    const p = Promise.resolve({ final: 'result' });

    withSSE(res, async (onChunk) => {
      onChunk('chunk 1');
      onChunk('chunk 2');
      return p;
    });

    await p;
    // Advance timers so that the Promise.then microtask inside withSSE is flushed (or we wait for microtasks)
    await vi.runAllTimersAsync();

    expect(mockRes.write).toHaveBeenCalledWith(`data: {"type":"chunk","text":"chunk 1"}\n\n`);
    expect(mockRes.write).toHaveBeenCalledWith(`data: {"type":"chunk","text":"chunk 2"}\n\n`);
    expect(mockRes.write).toHaveBeenCalledWith(`data: {"type":"done","result":{"final":"result"}}\n\n`);
    expect(mockRes.end).toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith('[SSE] Stream ended successfully', { hasResult: true });
  });

  it('handles error in handler gracefully', async () => {
    // Tests: withSSE error handling and error JSON formatting
    const error = new Error('Test stream failure');
    const p = Promise.reject(error);

    withSSE(res, () => p);

    try {
      await p;
    } catch {
      // Ignore the rejection
    }
    await vi.runAllTimersAsync();

    expect(mockRes.write).toHaveBeenCalledWith(
      `data: {"type":"error","code":"UPSTREAM_STREAM_FAILED","error":"Test stream failure","canRetry":true}\n\n`
    );
    expect(mockRes.end).toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith('[SSE] Stream error', {
      error: error.message,
      stack: error.stack,
    });
  });

  it('sends heartbeat pings', async () => {
    // Tests: SSE heartbeat ping firing every 15s
    let resolveHandler: (value: any) => void;
    const p = new Promise((resolve) => { resolveHandler = resolve; });

    withSSE(res, () => p);

    vi.advanceTimersByTime(15000);

    expect(mockRes.write).toHaveBeenCalledWith(': ping\n\n');

    resolveHandler!({ done: true });
    await p;
  });

  it('clears interval if res.write throws during heartbeat', async () => {
    // Tests: SSE heartbeat clears interval on write error
    let resolveHandler: (value: any) => void;
    const p = new Promise((resolve) => { resolveHandler = resolve; });

    mockRes.write = vi.fn().mockImplementation((data) => {
      if (data === ': ping\n\n') {
        throw new Error('Connection closed');
      }
    });

    const clearIntervalSpy = vi.spyOn(global, 'clearInterval');

    withSSE(res, () => p);

    vi.advanceTimersByTime(15000);

    expect(mockRes.write).toHaveBeenCalledWith(': ping\n\n');
    expect(clearIntervalSpy).toHaveBeenCalled();

    resolveHandler!({ done: true });
    await p;
  });

  it('handles error in handler gracefully (fallback message)', async () => {
    // Tests: fallback string if error.message is absent
    const error = new Error();
    delete (error as any).message; // force it to be empty/undefined for test
    const p = Promise.reject(error);

    withSSE(res, () => p);

    try {
      await p;
    } catch {
      // Ignore the rejection
    }
    await vi.runAllTimersAsync();

    expect(mockRes.write).toHaveBeenCalledWith(
      `data: {"type":"error","code":"UPSTREAM_STREAM_FAILED","error":"Stream processing failed","canRetry":true}\n\n`
    );
  });
});

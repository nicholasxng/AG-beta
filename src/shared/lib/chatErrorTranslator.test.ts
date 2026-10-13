import { describe, it, expect } from 'vitest';
import { translateChatError } from './chatErrorTranslator';

describe('chatErrorTranslator', () => {
  it('handles null or undefined errors gracefully', () => {
    const res = translateChatError(null);
    expect(res.title).toBe('Connection Issue');
    expect(res.canRetry).toBe(true);
    expect(res.actionType).toBe('retry');
  });

  it('translates Gemini 429 quota exhaustion errors', () => {
    const raw = `[GoogleGenAI:Error: [429 Too Many Requests] Resource has been exhausted (e.g. check quota). {"error":{"code":429,"message":"Resource has been exhausted","status":"RESOURCE_EXHAUSTED"}}]`;
    const res = translateChatError(raw);
    expect(res.title).toBe('AI Capacity Limit Reached');
    expect(res.conversationalMessage).toContain('rate limit');
    expect(res.actionText).toBe('Try again');
    expect(res.actionType).toBe('retry');
    expect(res.canRetry).toBe(true);
    expect(res.technicalDetails).toContain('"code": 429');
  });

  it('translates LangGraph __start__ / uninitialized thread errors', () => {
    const raw = 'Received no input writes for "__start__"';
    const res = translateChatError(raw);
    expect(res.title).toBe('Session Not Initialized');
    expect(res.conversationalMessage).toContain('couldn\'t find an active onboarding session');
    expect(res.actionType).toBe('restart');
    expect(res.canRetry).toBe(false);
    expect(res.technicalDetails).toBe(raw);
  });

  it('translates THREAD_NOT_INITIALIZED error', () => {
    const raw = 'THREAD_NOT_INITIALIZED: No active onboarding state found for this thread.';
    const res = translateChatError(raw);
    expect(res.title).toBe('Session Not Initialized');
    expect(res.actionType).toBe('restart');
  });

  it('translates network disconnect errors', () => {
    const raw = 'TypeError: Failed to fetch';
    const res = translateChatError(raw);
    expect(res.title).toBe('Connection Lost');
    expect(res.actionText).toBe('Reconnect');
    expect(res.canRetry).toBe(true);
    expect(res.actionType).toBe('retry');
  });

  it('translates 500 / 503 upstream server errors', () => {
    const raw = '503 Service Unavailable: UPSTREAM_STREAM_FAILED';
    const res = translateChatError(raw);
    expect(res.title).toBe('Temporary Service Hiccup');
    expect(res.actionText).toBe('Retry turn');
    expect(res.canRetry).toBe(true);
  });

  it('translates generic unexpected errors', () => {
    const raw = 'Some completely unknown error';
    const res = translateChatError(raw);
    expect(res.title).toBe('Unexpected Issue');
    expect(res.actionText).toBe('Try again');
    expect(res.canRetry).toBe(true);
  });
});

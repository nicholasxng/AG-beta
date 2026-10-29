import { describe, it, expect } from 'vitest';
import { translateChatError } from './chatErrorTranslator';

describe('chatErrorTranslator', () => {
  // Tests: translateChatError gracefully handles null, undefined, or missing errors
  it('handles null or undefined errors gracefully', () => {
    const resNull = translateChatError(null);
    expect(resNull.title).toBe('Connection Issue');
    expect(resNull.canRetry).toBe(true);
    expect(resNull.actionType).toBe('retry');

    const resUndefined = translateChatError(undefined);
    expect(resUndefined.title).toBe('Connection Issue');
    expect(resUndefined.canRetry).toBe(true);
    expect(resUndefined.actionType).toBe('retry');
  });

  // Tests: translateChatError accepts Error instances and objects without message property
  it('handles Error instances and objects without a message property', () => {
    const errorInstance = new Error('500 Internal Server Error');
    const resInstance = translateChatError(errorInstance);
    expect(resInstance.title).toBe('Temporary Service Hiccup');
    expect(resInstance.technicalDetails).toBe('500 Internal Server Error');

    const objWithoutMessage = { code: 500 };
    const resObj = translateChatError(objWithoutMessage as unknown as Error);
    expect(resObj.title).toBe('Unexpected Issue');
    expect(resObj.technicalDetails).toBe('[object Object]');
  });

  // Tests: translateChatError formatTechnicalDetails handling malformed JSON embedded in error string
  it('handles error strings with malformed JSON gracefully', () => {
    const malformedJsonError = 'Error occured: { bad json: 123 ';
    const res = translateChatError(malformedJsonError);
    expect(res.title).toBe('Unexpected Issue');
    expect(res.technicalDetails).toBe('Error occured: { bad json: 123');
  });

  // Tests: translateChatError handles 429 quota exhaustion errors (legacy Gemini format; retained for the test harness)
  it('translates 429 quota exhaustion errors', () => {
    const raw = `[GoogleGenAI:Error: [429 Too Many Requests] Resource has been exhausted (e.g. check quota). {"error":{"code":429,"message":"Resource has been exhausted","status":"RESOURCE_EXHAUSTED"}}]`;
    const res = translateChatError(raw);
    expect(res.title).toBe('AI Capacity Limit Reached');
    expect(res.conversationalMessage).toContain('rate limit');
    expect(res.actionText).toBe('Try again');
    expect(res.actionType).toBe('retry');
    expect(res.canRetry).toBe(true);
    expect(res.technicalDetails).toContain('"code": 429');
  });

  // Tests: translateChatError handles LangGraph __start__ / uninitialized thread errors
  it('translates LangGraph __start__ / uninitialized thread errors', () => {
    const raw = 'Received no input writes for "__start__"';
    const res = translateChatError(raw);
    expect(res.title).toBe('Session Not Initialized');
    expect(res.conversationalMessage).toContain('couldn\'t find an active onboarding session');
    expect(res.actionType).toBe('restart');
    expect(res.canRetry).toBe(false);
    expect(res.technicalDetails).toBe(raw);
  });

  // Tests: translateChatError handles THREAD_NOT_INITIALIZED error
  it('translates THREAD_NOT_INITIALIZED error', () => {
    const raw = 'THREAD_NOT_INITIALIZED: No active onboarding state found for this thread.';
    const res = translateChatError(raw);
    expect(res.title).toBe('Session Not Initialized');
    expect(res.actionType).toBe('restart');
  });

  // Tests: translateChatError handles network disconnect errors
  it('translates network disconnect errors', () => {
    const raw = 'TypeError: Failed to fetch';
    const res = translateChatError(raw);
    expect(res.title).toBe('Connection Lost');
    expect(res.actionText).toBe('Reconnect');
    expect(res.canRetry).toBe(true);
    expect(res.actionType).toBe('retry');
  });

  // Tests: translateChatError handles 500 / 503 upstream server errors
  it('translates 500 / 503 upstream server errors', () => {
    const raw = '503 Service Unavailable: UPSTREAM_STREAM_FAILED';
    const res = translateChatError(raw);
    expect(res.title).toBe('Temporary Service Hiccup');
    expect(res.actionText).toBe('Retry turn');
    expect(res.canRetry).toBe(true);
  });

  // Tests: translateChatError handles generic unexpected errors
  it('translates generic unexpected errors', () => {
    const raw = 'Some completely unknown error';
    const res = translateChatError(raw);
    expect(res.title).toBe('Unexpected Issue');
    expect(res.actionText).toBe('Try again');
    expect(res.canRetry).toBe(true);
  });
});

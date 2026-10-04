export interface TranslatedChatError {
  title: string;
  conversationalMessage: string;
  actionText: string;
  actionType: 'retry' | 'restart';
  canRetry: boolean;
  technicalDetails?: string;
}

/**
 * Translates raw backend, Google RPC, network, or LangGraph errors into
 * an in-character Atlas conversational message and user action.
 */
export function translateChatError(rawError: string | Error | null | undefined): TranslatedChatError {
  if (!rawError) {
    return {
      title: 'Connection Issue',
      conversationalMessage: "Something interrupted our session. Let's try reconnecting.",
      actionText: 'Retry connection',
      actionType: 'retry',
      canRetry: true,
    };
  }

  const errStr = typeof rawError === 'string' ? rawError : rawError.message || String(rawError);

  // 1. Quota / Rate Limit (Gemini 429 RESOURCE_EXHAUSTED)
  if (
    errStr.includes('429') ||
    errStr.includes('RESOURCE_EXHAUSTED') ||
    errStr.includes('QuotaFailure') ||
    errStr.includes('GenerateRequestsPerDay') ||
    /quota/i.test(errStr) ||
    /rate limit/i.test(errStr)
  ) {
    return {
      title: 'AI Capacity Limit Reached',
      conversationalMessage:
        "I've hit a temporary rate limit with our AI service while reviewing your details. Don't worry—your resume, profile, and search goals are safely saved. Let's take a quick breather and resume in a moment.",
      actionText: 'Try again',
      actionType: 'retry',
      canRetry: true,
      technicalDetails: formatTechnicalDetails(errStr),
    };
  }

  // 2. LangGraph Uninitialized Thread / __start__ Error
  if (
    errStr.includes('__start__') ||
    errStr.includes('Received no input writes') ||
    errStr.includes('EmptyInputError') ||
    errStr.includes('THREAD_NOT_INITIALIZED')
  ) {
    return {
      title: 'Session Not Initialized',
      conversationalMessage:
        "I couldn't find an active onboarding session to resume. It looks like our connection was interrupted while processing your resume upload before the session could be initialized. Please refresh or restart your upload so we can get started.",
      actionText: 'Restart session',
      actionType: 'restart',
      canRetry: false,
      technicalDetails: formatTechnicalDetails(errStr),
    };
  }

  // 3. Network Disconnect / Drop
  if (
    errStr.includes('Failed to fetch') ||
    errStr.includes('NetworkError') ||
    errStr.includes('ECONNRESET') ||
    errStr.includes('Connection to the stream was lost') ||
    /network/i.test(errStr)
  ) {
    return {
      title: 'Connection Lost',
      conversationalMessage:
        'I lost connection to the server for a moment while streaming my response. Your message and session are completely safe. Click below to reconnect and pick right back up.',
      actionText: 'Reconnect',
      actionType: 'retry',
      canRetry: true,
      technicalDetails: formatTechnicalDetails(errStr),
    };
  }

  // 4. Server / Upstream Failure (500, 502, 503, 504, UPSTREAM_STREAM_FAILED)
  if (
    errStr.includes('500') ||
    errStr.includes('502') ||
    errStr.includes('503') ||
    errStr.includes('504') ||
    errStr.includes('UPSTREAM_STREAM_FAILED') ||
    /service unavailable/i.test(errStr)
  ) {
    return {
      title: 'Temporary Service Hiccup',
      conversationalMessage:
        'I ran into an unexpected hiccup on my end while formulating the response. Your details are safe—let’s give that another shot.',
      actionText: 'Retry turn',
      actionType: 'retry',
      canRetry: true,
      technicalDetails: formatTechnicalDetails(errStr),
    };
  }

  // 5. Generic Fallback
  return {
    title: 'Unexpected Issue',
    conversationalMessage:
      'Something interrupted our conversation. Your progress is saved—let’s try that again.',
    actionText: 'Try again',
    actionType: 'retry',
    canRetry: true,
    technicalDetails: formatTechnicalDetails(errStr),
  };
}

/**
 * Extracts and formats embedded JSON from error strings if present
 */
function formatTechnicalDetails(errStr: string): string {
  try {
    const jsonMatch = errStr.match(/(\{[\s\S]*\})/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[1]);
      return JSON.stringify(parsed, null, 2);
    }
  } catch {
    // If JSON parsing fails, fall through to return raw string
  }
  return errStr.trim();
}

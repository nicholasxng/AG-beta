/**
 * Utility to check the status of job application links.
 */
export async function checkLinkStatus(url: string): Promise<{ active: boolean; status?: number; error?: string }> {
  if (!url) return { active: false, error: 'Empty URL' };

  try {
    const response = await fetch(url, {
      method: 'HEAD', // Try HEAD first for efficiency
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
      },
    });

    if (response.status === 404) {
      return { active: false, status: 404 };
    }

    // Some sites return 405 for HEAD, try GET
    if (response.status === 405 || response.status === 403) {
      const getResponse = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        },
      });

      // Basic check for common SPA 404 text if status is 200 but page is just a placeholder
      if (getResponse.ok) {
        // We could fetch text here, but let's stick to status for now as requested
        return { active: true, status: getResponse.status };
      }

      return { active: getResponse.ok, status: getResponse.status };
    }

    return { active: response.ok, status: response.status };
  } catch (error: any) {
    console.error(`Link check failed for ${url}:`, error.message);
    return { active: false, error: error.message };
  }
}

/**
 * Heuristic check to see if page content suggests a 404 even if status is 200.
 */
export async function isLinkTrulyActive(url: string): Promise<{ active: boolean; reason?: string }> {
  const statusCheck = await checkLinkStatus(url);
  if (!statusCheck.active)
    return {
      active: false,
      reason:
        statusCheck.status === 404
          ? 'Page not found (404)'
          : `Connection error: ${statusCheck.error || statusCheck.status}`,
    };

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
      },
    });
    const text = await response.text();
    const lowerText = text.toLowerCase();

    const deadKeywords = [
      'page not found',
      'job no longer active',
      'this job is no longer available',
      '404 error',
      'no longer active',
      'position has been filled',
    ];

    for (const keyword of deadKeywords) {
      if (lowerText.includes(keyword)) {
        return { active: false, reason: `Link is active but content says: "${keyword}"` };
      }
    }

    return { active: true };
  } catch (e: any) {
    return { active: false, reason: `Failed to verify content: ${e.message}` };
  }
}

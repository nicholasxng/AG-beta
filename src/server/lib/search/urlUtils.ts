/**
 * Capitalizes a hyphenated or underscored slug into human-readable Title Case.
 * e.g., 'scale-ai' -> 'Scale Ai', 'togetherai' -> 'Togetherai'
 */
export function capitalizeSlug(slug: string): string {
  return slug
    .replace(/[^a-zA-Z0-9]/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Extracts a normalized, human-readable company name from a job or careers URL.
 *
 * Adopts the canonical superset supporting:
 * - Greenhouse: boards.greenhouse.io/{company}/... or job-boards.greenhouse.io/{company}/...
 * - Lever: jobs.lever.co/{company}/...
 * - Ashby: jobs.ashbyhq.com/{company}/...
 * - Gem: jobs.gem.com/{company}/...
 * - Workable: careers.workable.com/{company}/... or apply.workable.com/{company}/...
 * - Direct employer career domains: careers.company.com, jobs.company.com, company.com/careers
 */
export function extractCompanyFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname;

    // Greenhouse: boards.greenhouse.io/{company}/jobs/... or job-boards.greenhouse.io/{company}/jobs/...
    if (host.includes('greenhouse.io')) {
      const match = pathname.match(/^\/(?:v1\/boards\/)?([^/]+)/);
      if (match && match[1]) {
        return capitalizeSlug(match[1]);
      }
    }

    // Lever: jobs.lever.co/{company}/...
    if (host.includes('lever.co')) {
      const match = pathname.match(/^\/([^/]+)/);
      if (match && match[1]) {
        return capitalizeSlug(match[1]);
      }
    }

    // Ashby: jobs.ashbyhq.com/{company}/...
    if (host.includes('ashbyhq.com')) {
      const match = pathname.match(/^\/([^/]+)/);
      if (match && match[1]) {
        return capitalizeSlug(match[1]);
      }
    }

    // Gem: jobs.gem.com/{company}/...
    if (host.includes('gem.com')) {
      const match = pathname.match(/^\/([^/]+)/);
      if (match && match[1]) {
        return capitalizeSlug(match[1]);
      }
    }

    // Workable: careers.workable.com/{company}/... or apply.workable.com/{company}/...
    if (host.includes('workable.com')) {
      const match = pathname.match(/^\/([^/]+)/);
      if (match && match[1]) {
        return capitalizeSlug(match[1]);
      }
    }

    // Direct employer career domains
    const parts = host.split('.');
    if (parts.length >= 2) {
      const meaningfulParts = parts.filter(
        (p) => !['careers', 'jobs', 'www', 'apply', 'boards', 'com', 'org', 'io', 'ai', 'co', 'net', 'app'].includes(p)
      );
      if (meaningfulParts.length > 0) {
        return capitalizeSlug(meaningfulParts[0]);
      }
    }
  } catch {
    // Ignore URL parse errors
  }

  return 'Direct Employer';
}

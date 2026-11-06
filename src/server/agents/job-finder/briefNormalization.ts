import type { ResumeData, SearchBrief, SearchBriefSignal } from '../../../shared/types';

function signalText(signal: unknown): string {
  if (typeof signal === 'string') return signal;
  if (signal && typeof signal === 'object' && typeof (signal as any).text === 'string') {
    return (signal as any).text;
  }
  return '';
}

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return value;
  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
}

function normalizeTitleText(value: string): string {
  return value
    .replace(/\bTPM\b/gi, 'Technical Program Manager')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanTitle(value: unknown): string | null {
  const parsed = parseMaybeJson(value);

  if (Array.isArray(parsed)) {
    const titles = parsed.map(cleanTitle).filter((t): t is string => Boolean(t));
    return titles[0] || null;
  }

  if (parsed && typeof parsed === 'object') {
    const record = parsed as Record<string, unknown>;
    for (const key of ['floor_title', 'target_title_two_years', 'role_titles', 'titles', 'exampleRoleTitles']) {
      const candidate = cleanTitle(record[key]);
      if (candidate) return candidate;
    }
    return null;
  }

  if (typeof parsed !== 'string') return null;

  let text = parsed.trim();
  if (!text) return null;

  // Prefer an explicit role-title match inside prose.
  const rolePatterns = [
    /\b(?:Senior|Principal|Staff|Lead\/Group|Lead|Group|Technical|Product)?\s*(?:Technical\s+)?Program\s+Manager\b/i,
    /\b(?:Senior|Principal|Staff|Lead\/Group|Lead|Group|Technical|Product)?\s*TPM\b/i,
    /\b(?:Senior|Principal|Staff|Lead|Group|Technical|Product)?\s*(?:Engineering|Product)\s+Manager\b/i,
  ];
  for (const pattern of rolePatterns) {
    const match = text.match(pattern);
    if (match?.[0]) {
      return normalizeTitleText(match[0]);
    }
  }

  // Fall back to the leading phrase before an explanatory dash/semicolon.
  text = text.split(/\s+[—–-]\s+|;|\n/)[0].trim();
  if (!text || text.length > 80 || text.split(/\s+/).length > 8) {
    return null;
  }
  return text;
}

function uniqueTitles(titles: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const title of titles) {
    const key = title.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(title);
    }
  }
  return result;
}

/**
 * Derives concrete role titles for discovery when the onboarding brief only
 * captured prose (for example `levelFloor` or a `nextRole` object).
 */
export function deriveRoleTitles(searchBrief: SearchBrief, profileData: any = {}): string[] {
  const titles: string[] = [];

  const collect = (value: unknown) => {
    const title = cleanTitle(value);
    if (title) titles.push(title);
  };

  for (const signal of searchBrief.targetJobs?.exampleRoleTitles || []) {
    collect(signalText(signal));
  }

  if (titles.length === 0) {
    collect(profileData.nextRole);
    collect(searchBrief.targetJobs?.levelFloor?.value);
    collect(searchBrief.targetJobs?.narrative?.text);
    collect(profileData.experience);
    collect(profileData.resume?.role);
  }

  return uniqueTitles(titles);
}

/**
 * Filters prose and JSON blobs out of company signals. User-entered signals
 * are trusted; AI-generated blobs such as
 * `{"primary_preference":"growth",...}` are not company names and would
 * otherwise be sent to the ATS adapters as fake company slugs.
 */
export function isLikelyCompanyName(signal: unknown): boolean {
  const text = signalText(signal).trim();
  if (!text) return false;

  const provenance = signal && typeof signal === 'object' ? (signal as any).provenance : undefined;
  if (provenance === 'user') return true;

  if (text.startsWith('{') || text.startsWith('[')) return false;
  if (/"(primary_preference|preference_ranking|least_preferred|notes)"/i.test(text)) return false;
  if (/\b(scaling an existing|building from zero|operating inside|least preferred|preference ranking)\b/i.test(text)) {
    return false;
  }
  if (text.split(/\s+/).length > 6) return false;
  if (/[.;]$/.test(text)) return false;

  return true;
}

/**
 * Produces the read-time discovery view of a Search Brief. The persisted brief
 * is left untouched; this only fills gaps that the onboarding extractor left in
 * free-text fields.
 */
export function normalizeSearchBriefForDiscovery(searchBrief: SearchBrief, profileData: any = {}): SearchBrief {
  const roles = deriveRoleTitles(searchBrief, profileData);
  const existingSignals = new Map<string, SearchBriefSignal>();
  for (const signal of searchBrief.targetJobs?.exampleRoleTitles || []) {
    existingSignals.set(signalText(signal).toLowerCase(), signal as SearchBriefSignal);
  }

  const exampleRoleTitles: SearchBriefSignal[] = roles.map((text) => {
    const existing = existingSignals.get(text.toLowerCase());
    return existing ? { ...existing, text } : { text, provenance: 'ai' };
  });

  const targetCompanies = searchBrief.targetCompanies
    ? {
        ...searchBrief.targetCompanies,
        wouldLike: (searchBrief.targetCompanies.wouldLike || []).filter(isLikelyCompanyName),
        similarTo: (searchBrief.targetCompanies.similarTo || []).filter(isLikelyCompanyName),
      }
    : searchBrief.targetCompanies;

  return {
    ...searchBrief,
    targetJobs: {
      ...(searchBrief.targetJobs || { exclusions: [] }),
      exampleRoleTitles,
      exclusions: searchBrief.targetJobs?.exclusions || [],
    },
    targetCompanies,
  };
}

/**
 * Builds a minimal ResumeData object from the checkpoint's `resumeText` so the
 * simulator does not run in MISSING_RESUME mode after onboarding.
 */
export function buildResumeDataFromText(text: string, fallbackRole?: string): ResumeData {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const role =
    fallbackRole ||
    lines.find((line) => /(?:manager|engineer|director|lead|architect)\b/i.test(line))?.slice(0, 100) ||
    'Candidate';

  const bullets = lines.filter((line) => line !== role).slice(0, 60);
  return { role, company: '', period: '', bullets };
}

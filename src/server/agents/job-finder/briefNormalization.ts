import { SEARCH_BRIEF_DESCRIPTOR, type ResumeData, type SearchBrief, type SearchBriefSignal } from '../../../shared/types';
import { normalizeSearchBriefShape } from '../../../shared/lib/searchBriefShape';

function signalText(signal: unknown): string {
  if (typeof signal === 'string') return signal;
  if (signal && typeof signal === 'object' && typeof (signal as any).text === 'string') {
    return (signal as any).text;
  }
  return '';
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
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
  const words = text.split(/\s+/);
  if (!text || text.length > 80 || words.length > 6) {
    return null;
  }
  if (/^(i|he|she|they|nicholas|(?:the\s+)?candidate)\b/i.test(text)) {
    return null;
  }
  if (/\b(is|are|was|were|wants|targeting|seeking|looking|prefers?)\b/i.test(text)) {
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
    const parsed = parseMaybeJson(value);
    if (Array.isArray(parsed)) {
      parsed.forEach(collect);
      return;
    }
    const title = cleanTitle(parsed);
    if (title) titles.push(title);
  };

  const collectSource = (value: unknown): boolean => {
    const before = titles.length;
    const parsed = parseMaybeJson(value);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      for (const key of ['floor_title', 'target_title_two_years', 'role_titles', 'titles', 'exampleRoleTitles']) {
        collect(record[key]);
      }
    } else {
      collect(value);
    }
    return titles.length > before;
  };

  for (const signal of asArray<SearchBriefSignal>(searchBrief.targetJobs?.exampleRoleTitles)) {
    collect(signalText(signal));
  }

  if (titles.length === 0) {
    // Stop at the first source that produces a concrete title. Falling through
    // to narrative prose is what produced junk titles like
    // "Nicholas is targeting a deeply owned program".
    collectSource(profileData.nextRole) ||
      collectSource(searchBrief.targetJobs?.levelFloor?.value) ||
      collectSource(searchBrief.targetJobs?.narrative?.text) ||
      collectSource(profileData.experience) ||
      collectSource(profileData.resume?.role);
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
 * Extracts short, query-safe location clauses from a Search Brief.
 *
 * The onboarding extractor puts preferences in `location.wouldLike` as prose
 * (for example "Bay Area (SF / Peninsula / South Bay) is the primary
 * geography"). The discovery runner previously read only `mustHave`, so those
 * preferences were silently ignored and every query fell back to "Remote".
 */
export function deriveLocationClauses(searchBrief: SearchBrief): string[] {
  const signals = [
    ...asArray<SearchBriefSignal>(searchBrief.location?.mustHave),
    ...asArray<SearchBriefSignal>(searchBrief.location?.wouldLike),
  ];

  const knownLocations: Array<[RegExp, string]> = [
    [/bay area/i, 'Bay Area'],
    [/\bsan francisco\b|\bSF\b/i, 'San Francisco'],
    [/\bpeninsula\b/i, 'Peninsula'],
    [/\bsouth bay\b/i, 'South Bay'],
    [/\bsacramento\b/i, 'Sacramento'],
    [/\blos angeles\b|\bLA\b/i, 'Los Angeles'],
    [/\bseattle\b/i, 'Seattle'],
    [/\bnew york\b|\bNYC\b|\bNY\b/i, 'New York'],
    [/\bremote\b/i, 'Remote'],
  ];

  const results: string[] = [];
  const add = (value: string) => {
    const trimmed = value.trim();
    if (trimmed && !results.some((r) => r.toLowerCase() === trimmed.toLowerCase())) {
      results.push(trimmed);
    }
  };

  for (const signal of signals) {
    const text = signalText(signal).trim();
    if (!text) continue;

    const matched = knownLocations.filter(([pattern]) => pattern.test(text)).map(([, label]) => label);
    if (matched.length > 0) {
      matched.forEach(add);
      continue;
    }

    const short = text.split(/\s+[—–-]\s+|;|\n|\bis\b|\bif\b/i)[0].trim();
    if (
      short &&
      short.split(/\s+/).length <= 5 &&
      !/\b(open to|willing|relocat|office|hybrid|onsite|in-office)\b/i.test(short)
    ) {
      add(short);
    }
  }

  return results;
}

/**
 * Produces the read-time discovery view of a Search Brief. The persisted brief
 * is left untouched; this only fills gaps that the onboarding extractor left in
 * free-text fields.
 */
export function normalizeSearchBriefForDiscovery(searchBrief: SearchBrief, profileData: any = {}): SearchBrief {
  const normalizedShape = normalizeSearchBriefShape(searchBrief, profileData.nextRole) || searchBrief;
  const base: any = { ...normalizedShape };

  // Coerce every array-valued Search Brief field before any consumer calls
  // .map()/.filter(). A malformed checkpoint can otherwise crash discovery.
  for (const [section, config] of Object.entries(SEARCH_BRIEF_DESCRIPTOR)) {
    const sectionValue = base[section];
    if (!sectionValue || typeof sectionValue !== 'object') continue;
    for (const key of config.array) {
      if (!Array.isArray(sectionValue[key])) {
        sectionValue[key] = [];
      }
    }
  }

  const roles = deriveRoleTitles(base, profileData);
  const existingSignals = new Map<string, SearchBriefSignal>();
  for (const signal of asArray<SearchBriefSignal>(base.targetJobs?.exampleRoleTitles)) {
    existingSignals.set(signalText(signal).toLowerCase(), signal);
  }

  const exampleRoleTitles: SearchBriefSignal[] = roles.map((text) => {
    const existing = existingSignals.get(text.toLowerCase());
    return existing ? { ...existing, text } : { text, provenance: 'ai' };
  });

  const targetCompanies = base.targetCompanies
    ? {
        ...base.targetCompanies,
        wouldLike: asArray<SearchBriefSignal>(base.targetCompanies.wouldLike).filter(isLikelyCompanyName),
        similarTo: asArray<SearchBriefSignal>(base.targetCompanies.similarTo).filter(isLikelyCompanyName),
        exclusions: asArray<SearchBriefSignal>(base.targetCompanies.exclusions),
      }
    : base.targetCompanies;

  return {
    ...base,
    targetJobs: {
      ...(base.targetJobs || { exclusions: [] }),
      exampleRoleTitles,
      exclusions: asArray<SearchBriefSignal>(base.targetJobs?.exclusions),
    },
    targetCompanies,
  };
}

/**
 * Builds a minimal ResumeData object from the checkpoint's `resumeText` so the
 * simulator does not run in MISSING_RESUME mode after onboarding.
 *
 * The derived object is a discovery summary, not a copy of the resume: the
 * name/header line, contact details, links, and section headers are removed
 * before persistence.
 */
export function buildResumeDataFromText(text: string, fallbackRole?: string): ResumeData {
  const rawLines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const roleKeywordPattern =
    /\b(engineer|manager|director|lead|architect|developer|designer|analyst|consultant|scientist|specialist|program|product|operations|officer|president|founder)\b/i;
  const nameLinePattern = /^[A-Z][\p{L}.'’-]+(?:\s+[A-Z][\p{L}.'’-]+){1,4}$/u;
  const contactPatterns = [
    /@/,
    /https?:\/\//i,
    /\bwww\.\S+/i,
    /\b(?:linkedin|github|gitlab|bitbucket|twitter|x)\.com(?:\/\S*)?/i,
    /\b[a-z0-9-]+\.(?:com|io|dev|org|net)\/\S+/i,
    /(?:\+?\d{1,3}[\s.-]?)?\(?\d{2,4}\)?[\s.-]\d{3,4}[\s.-]\d{3,4}/,
  ];
  const sectionHeaderPattern =
    /^(?:professional\s+)?(experience|education|skills|projects|summary|certifications|awards|publications)\b/i;

  const isLikelyNameLine =
    rawLines.length > 1 &&
    rawLines[0].length <= 80 &&
    !/[0-9@]/.test(rawLines[0]) &&
    !roleKeywordPattern.test(rawLines[0]) &&
    nameLinePattern.test(rawLines[0]);

  // Drop the name line only when it actually looks like one. A resume whose
  // first line is a summary or role must not lose its only usable content.
  const linesToScan = isLikelyNameLine ? rawLines.slice(1) : rawLines;

  const contentLines = linesToScan
    .filter((line) => !contactPatterns.some((pattern) => pattern.test(line)))
    .filter((line) => !sectionHeaderPattern.test(line));

  const role =
    fallbackRole ||
    contentLines.find((line) => roleKeywordPattern.test(line))?.slice(0, 100) ||
    'Candidate';

  const bullets = contentLines.filter((line) => line !== role).slice(0, 40);
  return { role, company: '', period: '', bullets };
}

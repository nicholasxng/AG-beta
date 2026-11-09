/**
 * Cheap, local resume-content heuristics.
 *
 * The upload and replace-resume routes must not overwrite a good profile with
 * whatever text happened to be in the PDF. There is no LLM call here: these
 * checks are deliberately conservative and only accept text that carries the
 * three structural signals every real resume has.
 */

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

// Requires a grouped number of at least 7 digits, so year ranges such as
// "2024 - 2025" never read as a phone number.
const PHONE_PATTERN = /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b/;

const MONTH =
  '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const ONGOING = '(?:Present|Current|Now|Today)';

const MONTH_YEAR_RANGE_PATTERN = new RegExp(
  `\\b${MONTH}\\.?\\s+(?:19|20)\\d{2}\\s*[-–—]\\s*(?:${MONTH}\\.?\\s+(?:19|20)\\d{2}|${ONGOING})\\b`,
  'i',
);
const YEAR_RANGE_PATTERN = /\b(?:19|20)\d{2}\s*[-–—]\s*(?:(?:19|20)\d{2}|Present|Current|Now|Today)\b/i;

// A "role-title-shaped" line must contain a recognised role noun. This is the
// conservative reading of the plan: title-case headings such as "Financial
// Report" or "Strategic Priorities" must not count as job titles.
const ROLE_NOUN_PATTERN =
  /\b(accountant|administrator|advisor|adviser|agent|analyst|architect|artist|assistant|associate|attorney|auditor|barista|broker|buyer|chef|chief|counsel|consultant|coordinator|copywriter|designer|developer|director|dispatcher|doctor|driver|editor|electrician|engineer|executive|founder|guard|head|intern|lawyer|lead|lecturer|manager|marketer|master|mechanic|merchandiser|nurse|officer|operations|owner|paralegal|partner|pharmacist|photographer|physician|pilot|planner|plumber|president|principal|producer|product|professor|program|programmer|project|recruiter|researcher|sales|scientist|specialist|strategist|supervisor|teacher|technician|therapist|tutor|videographer|vp|writer)\b/i;

// Common document headings that are title-case but are not job titles.
const NON_ROLE_HEADING_PATTERN =
  /\b(minutes|agenda|attendees?|meeting|board|committee|report|reports|summary|financial|budget|approval|approvals|resolution|resolutions|quorum|apologies|discussion|memo|invoice|receipt|statement|notice|policy|proposal|priorities|section)\b/i;

const TITLE_CASE_WORD = /^[A-Z][A-Za-z'’.-]*$/;
// Lower-case connectors are still title case: "Head of Design".
const CONNECTOR_WORDS = new Set(['of', 'and', 'the', 'for', 'in', 'at', 'to', '&']);
// Metadata labels such as "PRESIDENT: Jason Leung" are meeting-minutes lines,
// not job titles. Resume role lines never use an ALL-CAPS label + colon.
const METADATA_LABEL_PATTERN = /^[A-Z][A-Z\s&/.-]{1,40}:\s/;
// Achievement bullets are never role lines, even when they mention a role or a year.
const BULLET_PREFIX = /^\s*(?:[-•*·]|\d+[.)])\s+/;

function getLetterWords(line: string): string[] {
  return line
    .split(/[\s/]+/)
    .map((word) => word.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, ''))
    .filter((word) => /[A-Za-z]/.test(word));
}

function hasDateRange(line: string): boolean {
  return MONTH_YEAR_RANGE_PATTERN.test(line) || YEAR_RANGE_PATTERN.test(line);
}

function isRoleTitleLine(line: string): boolean {
  const candidate = line.trim();
  if (!candidate || candidate.length > 120) return false;
  // Achievement bullets are not role lines, even when they name a role and a year.
  if (BULLET_PREFIX.test(candidate)) return false;
  // Emails and URLs belong to the contact block, never to a role line.
  if (/@|https?:\/\//i.test(candidate)) return false;
  if (METADATA_LABEL_PATTERN.test(candidate)) return false;
  if (NON_ROLE_HEADING_PATTERN.test(candidate)) return false;
  if (!ROLE_NOUN_PATTERN.test(candidate)) return false;

  // A dated role line is authoritative regardless of casing. Company
  // descriptors are often lower-case ("Stealth startup", "freelance"), and
  // presentation should not decide whether a real role counts.
  if (hasDateRange(candidate)) return true;

  // Undated lines still need to look like a title: 2-12 words, title case.
  const words = getLetterWords(candidate);
  if (words.length < 2 || words.length > 12) return false;

  return words.every(
    (word) => CONNECTOR_WORDS.has(word.toLowerCase()) || TITLE_CASE_WORD.test(word),
  );
}

/**
 * Returns true when `text` carries the structural signals of a resume:
 * a contact block, at least one dated range, and at least two role-title lines.
 */
export function looksLikeResume(text: string): boolean {
  if (!text || text.trim().length === 0) return false;

  const hasContactBlock = EMAIL_PATTERN.test(text) || PHONE_PATTERN.test(text);
  if (!hasContactBlock) return false;

  const hasDatedRange = MONTH_YEAR_RANGE_PATTERN.test(text) || YEAR_RANGE_PATTERN.test(text);
  if (!hasDatedRange) return false;

  const roleTitleLines = text.split(/\r?\n/).filter(isRoleTitleLine);
  return roleTitleLines.length >= 2;
}

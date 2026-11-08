import type { SearchBrief, SearchBriefScalar, SearchBriefSignal } from '../types';

const STRONG_STAGE_PATTERN =
  /\b(startup|startups|early[- ]stage|seed|pre[- ]seed|series\s+[a-e]|post[- ]series\s+[a-e]|growth[- ]stage|hypergrowth|scale[- ]?up|zero[- ]to[- ]one|0[- ]to[- ]1|building from zero|scaling an existing)\b/i;

const STAGE_PATTERN =
  /\b(startup|startups|early[- ]stage|seed|pre[- ]seed|series\s+[a-e]|post[- ]series\s+[a-e]|growth[- ]stage|hypergrowth|scale[- ]?up|enterprise|fortune\s+\d{2,3}|big\s+tech|public(?:ly)?\s+(?:traded|listed)|pre-?ipo|zero[- ]to[- ]one|0[- ]to[- ]1|building from zero|scaling an existing|large established)\b/i;

const PREFERENCE_PATTERN =
  /\b(prefer|preference|preferred|least|first choice|second|ranking|rather|operating inside|building from zero|scaling|established|company type|environment|stage)\b/i;

function parseJsonObject(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'string') {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  }

  const trimmed = value.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) {
    return null;
  }

  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function stringValue(value: unknown): string | null {
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }
  return null;
}

/**
 * Converts the onboarding `environment` vector (or legacy stage prose) into a
 * single human-readable scalar. Free text is intentional: the user's ranking
 * carries nuance that an enum would lose.
 */
export function canonicalizeCompanyStage(value: unknown): string | null {
  if (Array.isArray(value)) {
    const parts = value
      .map(canonicalizeCompanyStage)
      .filter((part): part is string => Boolean(part));
    return parts.length > 0 ? parts.join(' > ') : null;
  }

  const record = parseJsonObject(value);
  if (record) {
    const ranking = record.preference_ranking ?? record.ranking;
    if (Array.isArray(ranking)) {
      const parts = ranking
        .map((item) => canonicalizeCompanyStage(item))
        .filter((item): item is string => Boolean(item));
      const least = stringValue(record.least_preferred);
      if (parts.length > 0) {
        const leastAlreadyRanked =
          least && parts.some((part) => part.toLowerCase().includes(least.toLowerCase()));
        return `Preferred: ${parts.join('; then ')}${least && !leastAlreadyRanked ? `; least preferred: ${least}` : ''}`;
      }
    }

    const primary =
      record.primary_preference ??
      record.primary ??
      record.environment ??
      record.company_type ??
      record.preference ??
      record.value ??
      record.text;

    if (primary) {
      const canonical = canonicalizeCompanyStage(primary);
      const least = stringValue(record.least_preferred);
      if (canonical) {
        return least && !canonical.toLowerCase().includes(least.toLowerCase())
          ? `${canonical}; least preferred: ${least}`
          : canonical;
      }
    }
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  return null;
}

/**
 * Conservative check for legacy stage prose that was accidentally stored in
 * `targetCompanies.wouldLike`. Avoid misclassifying real company names such as
 * "Enterprise Products" or "Startup Studios".
 */
export function isCompanyStageText(value: unknown): boolean {
  if (typeof value !== 'string') {
    return false;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }

  const record = parseJsonObject(trimmed);
  if (record) {
    return (
      'primary_preference' in record ||
      'preference_ranking' in record ||
      'least_preferred' in record ||
      'company_type' in record ||
      'environment' in record
    );
  }

  if (!STAGE_PATTERN.test(trimmed)) {
    return false;
  }

  return STRONG_STAGE_PATTERN.test(trimmed) || PREFERENCE_PATTERN.test(trimmed) || trimmed.length > 40;
}

function dedupeEvidenceText(evidence: string | undefined): string | undefined {
  if (!evidence?.trim()) {
    return evidence;
  }

  const sentences = evidence
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  const normalized = sentences.map((sentence) => ({
    sentence,
    key: normalizeSignalText(sentence),
  }));

  const kept = normalized.filter((entry, index) => {
    if (!entry.key) return false;
    return !normalized.some(
      (other, otherIndex) =>
        otherIndex !== index &&
        other.key.length > entry.key.length &&
        other.key.includes(entry.key),
    );
  });

  const unique = kept
    .map((entry) => entry.sentence)
    .filter(
      (sentence, index, all) =>
        all.findIndex((candidate) => normalizeSignalText(candidate) === normalizeSignalText(sentence)) ===
        index,
    );

  return unique.join(' ') || evidence;
}

/**
 * Moves legacy stage prose out of `targetCompanies.wouldLike` and into the
 * dedicated `companyStage` scalar. Idempotent: a populated companyStage is only
 * cleaned for repeated evidence, never overwritten.
 */
export function migrateCompanyStageFromWouldLike(brief: SearchBrief | undefined): SearchBrief | undefined {
  if (!brief?.targetCompanies) {
    return brief;
  }

  const existingStage = brief.targetCompanies.companyStage;
  if (existingStage?.value?.trim()) {
    const dedupedEvidence = dedupeEvidenceText(existingStage.evidence);
    if (dedupedEvidence && dedupedEvidence !== existingStage.evidence) {
      return {
        ...brief,
        targetCompanies: {
          ...brief.targetCompanies,
          companyStage: {
            ...existingStage,
            evidence: dedupedEvidence,
            updatedAt: new Date().toISOString(),
          },
        },
      };
    }
    return brief;
  }

  const wouldLike = Array.isArray(brief.targetCompanies.wouldLike)
    ? brief.targetCompanies.wouldLike
    : [];
  const stageSignals = wouldLike.filter((signal) => isCompanyStageText(signal.text));
  if (stageSignals.length === 0) {
    return brief;
  }

  // Prefer the structured JSON signal over prose because it preserves the
  // explicit ordered labels (growth > startup > enterprise).
  const selected =
    stageSignals.find((signal) => parseJsonObject(signal.text)) || stageSignals[0];
  const value = canonicalizeCompanyStage(selected.text);
  if (!value) {
    return brief;
  }

  const evidenceParts = stageSignals
    .map((signal) => signal.evidence)
    .filter((evidence): evidence is string => Boolean(evidence));
  const uniqueEvidenceParts = evidenceParts.filter(
    (part, index, all) =>
      all.findIndex((candidate) => normalizeSignalText(candidate) === normalizeSignalText(part)) === index,
  );

  return {
    ...brief,
    targetCompanies: {
      ...brief.targetCompanies,
      wouldLike: wouldLike.filter((signal) => !stageSignals.includes(signal)),
      companyStage: {
        value,
        provenance: stageSignals.some((signal) => signal.provenance === 'user') ? 'user' : 'ai',
        evidence: dedupeEvidenceText(uniqueEvidenceParts.join('. ')) || selected.evidence,
        updatedAt: new Date().toISOString(),
      },
    },
  };
}

/**
 * Extracts role titles from the legacy `nextRole` payload, which may be a
 * string, a JSON string, an object with floor/target titles, or an array.
 */
export function extractRoleTitlesFromNextRole(nextRole: unknown): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  const add = (value: unknown) => {
    if (typeof value !== 'string') return;
    const trimmed = value.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(trimmed);
  };

  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }

    const record = parseJsonObject(value);
    if (record) {
      for (const key of [
        'floor_title',
        'target_title_two_years',
        'role_titles',
        'titles',
        'exampleRoleTitles',
        'value',
        'text',
      ]) {
        visit(record[key]);
      }
      return;
    }

    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed) return;
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
          visit(JSON.parse(trimmed));
          return;
        } catch {
          // Not valid JSON; treat it as a plain title below.
        }
      }
      trimmed
        .split(/\s*(?:,|;|\||\s>\s)\s*/)
        .map((part) => part.trim())
        .filter(Boolean)
        .forEach(add);
    }
  };

  visit(nextRole);
  return result.slice(0, 6);
}

export function materializeRoleTitlesFromNextRole(
  brief: SearchBrief | undefined,
  nextRole: unknown,
): SearchBrief | undefined {
  if (!brief?.targetJobs) {
    return brief;
  }
  if (Array.isArray(brief.targetJobs.exampleRoleTitles) && brief.targetJobs.exampleRoleTitles.length > 0) {
    return brief;
  }

  const titles = extractRoleTitlesFromNextRole(nextRole);
  if (titles.length === 0) {
    return brief;
  }

  return {
    ...brief,
    targetJobs: {
      ...brief.targetJobs,
      exampleRoleTitles: titles.map((text) => ({ text, provenance: 'ai' as const })),
    },
  };
}

function normalizeSignalText(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/g, '')
    .replace(/\s+/g, ' ');
}

function dedupeSignals(signals: SearchBriefSignal[]): SearchBriefSignal[] {
  const seen = new Set<string>();
  return signals.filter((signal) => {
    const key = normalizeSignalText(signal.text);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Removes a broad prose signal when it is just a summary of several more
 * specific signals (for example "gambling, alcohol, and drug-related
 * businesses" alongside individual gambling/alcohol/drugs chips).
 */
function dropRedundantSummarySignals(signals: SearchBriefSignal[]): SearchBriefSignal[] {
  const entries = signals.map((signal) => ({ signal, key: normalizeSignalText(signal.text) }));

  return entries
    .filter(({ key }) => {
      if (key.split(/\s+/).length < 4) return true;
      const covered = entries.filter(
        (other) => other.key !== key && other.key.length >= 3 && key.includes(other.key),
      ).length;
      return covered < 2;
    })
    .map((entry) => entry.signal);
}

function expandSectorSignals(
  signals: SearchBriefSignal[] | undefined,
  fallbackSubCategory: 'ideal' | 'openTo' | 'exclusions',
): { [key in 'ideal' | 'openTo' | 'exclusions']?: SearchBriefSignal[] } {
  const expanded: { [key in 'ideal' | 'openTo' | 'exclusions']?: SearchBriefSignal[] } = {};

  for (const signal of Array.isArray(signals) ? signals : []) {
    const record = parseJsonObject(signal.text);
    if (!record) {
      const target = fallbackSubCategory;
      expanded[target] = [...(expanded[target] || []), signal];
      continue;
    }

    const buckets: Array<['ideal' | 'openTo' | 'exclusions', unknown]> = [
      ['ideal', record.preferred ?? record.ideal ?? record.ideal_sectors],
      ['openTo', record.open_to ?? record.openTo ?? record.open_sectors],
      ['exclusions', record.excluded ?? record.exclusions ?? record.excluded_sectors],
    ];

    let matched = false;
    for (const [bucket, value] of buckets) {
      if (!value) continue;
      matched = true;
      const items = Array.isArray(value) ? value : [value];
      for (const item of items) {
        if (typeof item !== 'string' || !item.trim()) continue;
        expanded[bucket] = [
          ...(expanded[bucket] || []),
          {
            text: item.trim(),
            provenance: signal.provenance,
            evidence: signal.evidence,
          },
        ];
      }
    }

    if (!matched) {
      expanded[fallbackSubCategory] = [...(expanded[fallbackSubCategory] || []), signal];
    }
  }

  return expanded;
}

function normalizeTargetSectors(brief: SearchBrief): SearchBrief {
  const ideal = expandSectorSignals(brief.targetSectors?.ideal, 'ideal');
  const openTo = expandSectorSignals(brief.targetSectors?.openTo, 'openTo');
  const exclusions = expandSectorSignals(brief.targetSectors?.exclusions, 'exclusions');
  const merge = (key: 'ideal' | 'openTo' | 'exclusions') => [
    ...(ideal[key] || []),
    ...(openTo[key] || []),
    ...(exclusions[key] || []),
  ];

  return {
    ...brief,
    targetSectors: {
      ...brief.targetSectors,
      ideal: dedupeSignals(merge('ideal')),
      openTo: dedupeSignals(merge('openTo')),
      exclusions: dropRedundantSummarySignals(dedupeSignals(merge('exclusions'))),
    },
  };
}

function normalizeCompensation(brief: SearchBrief): SearchBrief {
  const minimum = brief.compensation?.minimum;
  const record = minimum ? parseJsonObject(minimum.value) : null;
  if (!record) {
    return brief;
  }

  const base = stringValue(record.base_floor) ?? stringValue(record.minimum) ?? stringValue(record.base);
  const total =
    stringValue(record.total_comp_target) ?? stringValue(record.total) ?? stringValue(record.expected);

  if (!base && !total) {
    return brief;
  }

  const expected = Array.isArray(brief.compensation?.expected) ? [...brief.compensation.expected] : [];
  if (total && expected.length === 0) {
    expected.push({
      text: total,
      provenance: minimum?.provenance || 'ai',
      evidence: minimum?.evidence,
    });
  }

  return {
    ...brief,
    compensation: {
      ...brief.compensation,
      minimum: base
        ? {
            ...(minimum as SearchBriefScalar),
            value: base,
          }
        : minimum,
      expected,
    },
  };
}

/**
 * Applies all legacy read-time shape repairs to a Search Brief. Callers should
 * treat this as a pure function; it returns a new brief when something changes.
 */
export function normalizeSearchBriefShape(
  brief: SearchBrief | undefined,
  nextRole?: unknown,
): SearchBrief | undefined {
  if (!brief) {
    return brief;
  }

  let normalized = migrateCompanyStageFromWouldLike(brief) || brief;
  normalized = materializeRoleTitlesFromNextRole(normalized, nextRole) || normalized;
  normalized = normalizeTargetSectors(normalized);
  normalized = normalizeCompensation(normalized);
  return normalized;
}

/**
 * Compact location summary for the profile header.
 *
 * Signals are meant to be short values ("Sacramento"), but legacy AI seeding
 * stored whole sentences. The header only needs a glanceable geography, so this
 * takes at most two short values and truncates anything still too long. The
 * full reasoning stays in `location.narrative`, which the Location section
 * renders.
 */

export interface LocationSignalLike {
  text?: string;
  provenance?: string;
}

export interface LocationPreferenceLike {
  mustHave?: LocationSignalLike[];
  wouldLike?: LocationSignalLike[];
}

const MAX_ITEM_LENGTH = 28;
const FALLBACK = 'Location Flexible';

function compact(text: string): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (clean.length <= MAX_ITEM_LENGTH) return clean;
  return `${clean.slice(0, MAX_ITEM_LENGTH - 1).trimEnd()}…`;
}

function texts(signals?: LocationSignalLike[]): string[] {
  return (signals || [])
    .map((signal) => signal?.text?.trim())
    .filter((text): text is string => Boolean(text));
}

export function formatLocationSummary(location?: LocationPreferenceLike | null): string {
  const seen = new Set<string>();
  const picks = [...texts(location?.mustHave), ...texts(location?.wouldLike)]
    .filter((text) => {
      const key = text.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 2);

  if (picks.length === 0) return FALLBACK;
  return picks.map(compact).join(' · ');
}

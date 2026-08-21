import { SearchBrief, SearchBriefSection } from '../types';
import { deriveSectionNarrative } from './deriveSectionNarrative';

/**
 * Computes a deterministic hash/fingerprint of a section's active signals and scalar fields.
 * Profile-level changes (motivations, resume, etc.) do NOT invalidate section hashes.
 */
export function computeSectionHash(section: any): string {
  if (!section || typeof section !== 'object') return '';

  const normalized: Record<string, any> = {};

  // Extract and sort all array fields (signals) and scalar fields, ignoring metadata like narrative
  const keys = Object.keys(section).filter(k => k !== 'narrative').sort();
  for (const key of keys) {
    const val = section[key];
    if (Array.isArray(val)) {
      normalized[key] = val
        .map((item: any) => (typeof item === 'string' ? item : item?.text || ''))
        .filter(Boolean)
        .sort();
    } else if (val && typeof val === 'object' && 'value' in val) {
      normalized[key] = val.value || '';
    } else if (typeof val === 'string') {
      normalized[key] = val;
    }
  }

  // Generate lightweight deterministic hash string
  const str = JSON.stringify(normalized);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0; // Convert to 32bit integer
  }
  return `h_${Math.abs(hash).toString(36)}`;
}

/**
 * Resolves the appropriate narrative for a search brief section:
 * 1. Returns the stored narrative if valid and matching sourceHash.
 * 2. Otherwise falls back to deterministic deriveSectionNarrative.
 */
export function resolveSectionNarrative(
  sectionKey: SearchBriefSection,
  brief?: SearchBrief
): string | null {
  if (!brief) return null;

  // Fit calibration is strictly bullets-only (1:1 spec parity)
  if (sectionKey === 'fitCalibration') return null;

  const section = (brief as any)[sectionKey];
  if (!section) return null;

  // If a stored narrative exists, verify its sourceHash strictly
  if (section.narrative?.text && section.narrative.text.trim().length > 0) {
    const currentHash = computeSectionHash(section);
    // Strict hash match guarantees stored prose is never stale against active signals
    if (section.narrative.sourceHash && section.narrative.sourceHash === currentHash) {
      return section.narrative.text.trim();
    }
  }

  // Honest automatic degradation to deterministic template on hash mismatch or absence
  return deriveSectionNarrative(sectionKey, brief);
}

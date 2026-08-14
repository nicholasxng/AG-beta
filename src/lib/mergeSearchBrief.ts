import { SearchBrief, FitLevel, SearchBriefSignal, SearchBriefCategory } from '../types';

export interface SearchBriefDelta {
  type: 'add' | 'remove';
  category: keyof SearchBrief;
  fitLevel: FitLevel;
  text: string;
  evidenceQuote?: string;
  provenance: 'ai' | 'user';
}

export interface SearchBriefTombstone {
  category: keyof SearchBrief;
  text: string;
}

export function normalize(text: string): string {
  // Bounded normalize: trim and strip basic punctuation/politeness
  return text.trim().toLowerCase().replace(/[!?.\s]+$/g, '');
}

export interface PendingOverride {
  category: string;
  fitLevel: string;
  removal: string;
  replacement?: string;
}

export function mergeSearchBrief(
  currentBrief: SearchBrief | undefined,
  deltas: SearchBriefDelta[],
  currentTombstones: SearchBriefTombstone[]
): { newBrief: SearchBrief; newTombstones: SearchBriefTombstone[]; pendingOverrides: PendingOverride[] } {
  const newBrief: SearchBrief = currentBrief ? JSON.parse(JSON.stringify(currentBrief)) : {
    location: { excellent: [], good: [], borderline: [], not_a_fit: [] },
    compensation: { excellent: [], good: [], borderline: [], not_a_fit: [] },
    culture: { excellent: [], good: [], borderline: [], not_a_fit: [] },
    role: { excellent: [], good: [], borderline: [], not_a_fit: [] },
  };

  let newTombstones = [...currentTombstones];
  const pendingOverrides: PendingOverride[] = [];

  // Helper to find a signal across all fitLevels in a category
  const findSignal = (cat: keyof SearchBrief, text: string): { level: FitLevel; signal: SearchBriefSignal } | null => {
    const category = newBrief[cat];
    const normalizedTarget = normalize(text);
    for (const level of ['excellent', 'good', 'borderline', 'not_a_fit'] as FitLevel[]) {
      const found = category[level].find((s) => normalize(s.text) === normalizedTarget);
      if (found) return { level, signal: found };
    }
    return null;
  };

  for (const delta of deltas) {
    const normalizedText = normalize(delta.text);
    const originalText = delta.text.trim();
    const isTombstoned = newTombstones.some(
      (t) => t.category === delta.category && normalize(t.text) === normalizedText
    );

    if (delta.type === 'add') {
      const existing = findSignal(delta.category, normalizedText);

      // Manual re-add clears tombstone
      if (delta.provenance === 'user' && isTombstoned) {
        newTombstones = newTombstones.filter(
          (t) => !(t.category === delta.category && normalize(t.text) === normalizedText)
        );
      } else if (delta.provenance === 'ai' && isTombstoned) {
        // AI add blocked by tombstone
        continue;
      }

      if (existing) {
        // Add collision
        const isUpgradingProvenance = delta.provenance === 'user' && existing.signal.provenance === 'ai';
        if (isUpgradingProvenance) {
          // User overrides AI -> upgrade provenance
          existing.signal.provenance = 'user';
        }

        // If user is adding this (or upgrading), they might be changing the fitLevel
        if (delta.provenance === 'user') {
          existing.signal.evidence = delta.evidenceQuote || existing.signal.evidence;
          // Move to new fit level if changed
          if (existing.level !== delta.fitLevel) {
            newBrief[delta.category][existing.level] = newBrief[delta.category][existing.level].filter(
              (s) => normalize(s.text) !== normalize(existing.signal.text)
            );
            newBrief[delta.category][delta.fitLevel].push(existing.signal);
          }
        }
      } else {
        // New addition
        newBrief[delta.category][delta.fitLevel].push({
          text: originalText,
          provenance: delta.provenance,
          evidence: delta.evidenceQuote,
        });
      }
    } else if (delta.type === 'remove') {
      const existing = findSignal(delta.category, normalizedText);
      if (!existing) continue;

      if (delta.provenance === 'ai') {
        if (existing.signal.provenance === 'user') {
          // AI cannot silently remove user signal. Emit pending override
          pendingOverrides.push({
            category: delta.category,
            fitLevel: existing.level,
            removal: existing.signal.text,
          });
          continue;
        }
      } else if (delta.provenance === 'user') {
        // User manual remove generates a tombstone
        newTombstones.push({ category: delta.category, text: originalText });
      }

      // Perform removal
      newBrief[delta.category][existing.level] = newBrief[delta.category][existing.level].filter(
        (s) => normalize(s.text) !== normalizedText
      );
    }
  }

  return { newBrief, newTombstones, pendingOverrides };
}

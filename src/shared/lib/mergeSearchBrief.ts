import {
  SearchBrief,
  SearchBriefSignal,
  SearchBriefScalar,
  SearchBriefTombstone,
  SEARCH_BRIEF_DESCRIPTOR,
  SearchBriefSection,
} from '../types';

export interface SearchBriefDelta {
  type: 'add' | 'remove' | 'set';
  category: string;
  subCategory: string;
  text: string;
  evidenceQuote?: string;
  provenance: 'ai' | 'user';
}

export type { SearchBriefTombstone };

export function normalize(text: string): string {
  // Bounded normalize: trim and strip basic punctuation/politeness
  return text.trim().toLowerCase().replace(/[!?.\s]+$/g, '');
}

export interface PendingOverride {
  category: string;
  subCategory: string;
  removal: string;
  replacement?: string;
}

export function createEmptySearchBrief(): SearchBrief {
  return {
    schemaVersion: 2,
    overview: { text: '', provenance: 'user' },
    targetSectors: { ideal: [], openTo: [], exclusions: [] },
    targetCompanies: { similarTo: [], wouldLike: [], exclusions: [] },
    targetJobs: { exampleRoleTitles: [], levelFloor: undefined, exclusions: [] },
    location: { mustHave: [], wouldLike: [], exclusions: [] },
    compensation: { minimum: undefined, expected: [] },
    skillsAndTools: { wantsToWorkWith: [], exclusions: [] },
    fitCalibration: { excellent: [], good: [], borderline: [], notAFit: [] },
  };
}

// Helper to find a signal across all subcategories in a section
export function findSignal(
  brief: SearchBrief,
  category: string,
  text: string
): { subCategory: string; signal: SearchBriefSignal } | null {
  const catConfig = (SEARCH_BRIEF_DESCRIPTOR as any)[category];
  if (!catConfig) return null;
  const normalizedTarget = normalize(text);
  const catObj = (brief as any)[category];
  if (!catObj) return null;

  for (const subCat of catConfig.array) {
    const list = catObj[subCat] as SearchBriefSignal[] | undefined;
    if (Array.isArray(list)) {
      const found = list.find((s) => normalize(s.text) === normalizedTarget);
      if (found) return { subCategory: subCat, signal: found };
    }
  }
  return null;
}

// Helper to detect completely empty sections for session-start natural revisit
export function findEmptySections(brief: SearchBrief | undefined): SearchBriefSection[] {
  if (!brief) return Object.keys(SEARCH_BRIEF_DESCRIPTOR) as SearchBriefSection[];
  const emptySections: SearchBriefSection[] = [];

  for (const [sectionKey, config] of Object.entries(SEARCH_BRIEF_DESCRIPTOR) as [SearchBriefSection, { array: readonly string[]; scalar: readonly string[] }][]) {
    const sectionObj = (brief as any)[sectionKey];
    if (!sectionObj) {
      emptySections.push(sectionKey);
      continue;
    }

    let hasContent = false;
    for (const subCat of config.array) {
      const list = sectionObj[subCat];
      if (Array.isArray(list) && list.length > 0) {
        hasContent = true;
        break;
      }
    }

    if (!hasContent && config.scalar.length > 0) {
      for (const scalarKey of config.scalar) {
        const scalarVal = sectionObj[scalarKey];
        if (scalarVal && typeof scalarVal === 'object' && scalarVal.value && scalarVal.value.trim().length > 0) {
          hasContent = true;
          break;
        }
      }
    }

    if (!hasContent) {
      emptySections.push(sectionKey);
    }
  }

  return emptySections;
}

export function mergeSearchBrief(
  currentBrief: SearchBrief | undefined,
  deltas: SearchBriefDelta[],
  currentTombstones: SearchBriefTombstone[] = [],
  now: string = new Date().toISOString()
): { newBrief: SearchBrief; newTombstones: SearchBriefTombstone[]; pendingOverrides: PendingOverride[] } {
  const empty = createEmptySearchBrief();
  const rawBrief = currentBrief ? JSON.parse(JSON.stringify(currentBrief)) : {};
  const newBrief: SearchBrief = {
    ...empty,
    ...rawBrief,
    overview: { ...empty.overview, ...(rawBrief.overview || {}) },
    targetSectors: { ...empty.targetSectors, ...(rawBrief.targetSectors || {}) },
    targetCompanies: { ...empty.targetCompanies, ...(rawBrief.targetCompanies || {}) },
    targetJobs: { ...empty.targetJobs, ...(rawBrief.targetJobs || {}) },
    location: { ...empty.location, ...(rawBrief.location || {}) },
    compensation: { ...empty.compensation, ...(rawBrief.compensation || {}) },
    skillsAndTools: { ...empty.skillsAndTools, ...(rawBrief.skillsAndTools || {}) },
    fitCalibration: { ...empty.fitCalibration, ...(rawBrief.fitCalibration || {}) },
    schemaVersion: 2,
  };

  let newTombstones = [...currentTombstones];
  const pendingOverrides: PendingOverride[] = [];

  for (const delta of deltas) {
    const category = delta.category as keyof typeof SEARCH_BRIEF_DESCRIPTOR;
    const catConfig = SEARCH_BRIEF_DESCRIPTOR[category];
    const originalText = delta.text ? delta.text.trim() : '';
    const normalizedText = normalize(originalText);

    // Special handling for top-level overview
    if (delta.category === 'overview') {
      if (delta.type === 'set' || delta.type === 'add') {
        const existing = newBrief.overview;
        if (delta.provenance === 'user' || !existing?.text || existing.provenance === 'ai') {
          newBrief.overview = {
            text: originalText,
            provenance: delta.provenance,
            evidence: delta.evidenceQuote,
            updatedAt: now,
          };
        }
      }
      continue;
    }

    if (!catConfig) continue;

    // Check if target is a scalar field (e.g. compensation.minimum or targetJobs.levelFloor)
    const isScalarField = (catConfig.scalar as readonly string[]).includes(delta.subCategory);

    if (isScalarField) {
      const sectionObj = (newBrief as any)[category];
      if (!sectionObj) continue;
      const currentScalar = sectionObj[delta.subCategory] as SearchBriefScalar | undefined;

      if (delta.type === 'remove') {
        if (delta.provenance === 'user' || currentScalar?.provenance === 'ai') {
          sectionObj[delta.subCategory] = undefined;
        } else if (delta.provenance === 'ai' && currentScalar?.provenance === 'user' && currentScalar.value) {
          // AI cannot silently remove a user scalar without pending override
          pendingOverrides.push({
            category: delta.category,
            subCategory: delta.subCategory,
            removal: currentScalar.value,
            replacement: '',
          });
        }
      } else {
        // 'set' or 'add' on a scalar
        if (delta.provenance === 'user' || !currentScalar?.value || currentScalar.provenance === 'ai') {
          sectionObj[delta.subCategory] = {
            value: originalText,
            provenance: delta.provenance,
            evidence: delta.evidenceQuote,
            updatedAt: now,
          };
        } else if (delta.provenance === 'ai' && currentScalar?.provenance === 'user' && currentScalar.value !== originalText) {
          // AI cannot silently overwrite user scalar. Emit pending override
          pendingOverrides.push({
            category: delta.category,
            subCategory: delta.subCategory,
            removal: currentScalar.value,
            replacement: originalText,
          });
        }
      }
      continue;
    }

    // Array field handling
    const isTombstoned = newTombstones.some(
      (t) => t.category === delta.category && t.subCategory === delta.subCategory && normalize(t.text) === normalizedText
    );

    if (delta.type === 'add' || delta.type === 'set') {
      const existing = findSignal(newBrief, delta.category, normalizedText);

      // Manual re-add clears tombstone for this exact (category, subCategory)
      if (delta.provenance === 'user' && isTombstoned) {
        newTombstones = newTombstones.filter(
          (t) => !(t.category === delta.category && t.subCategory === delta.subCategory && normalize(t.text) === normalizedText)
        );
      } else if (delta.provenance === 'ai' && isTombstoned) {
        // AI add blocked by tombstone
        continue;
      }

      const sectionObj = (newBrief as any)[delta.category];
      if (!sectionObj || !Array.isArray(sectionObj[delta.subCategory])) {
        // If subcategory doesn't exist, ensure array exists or fallback to first array subcategory
        const validSub = (catConfig.array as readonly string[]).includes(delta.subCategory) ? delta.subCategory : catConfig.array[0];
        if (!sectionObj[validSub]) sectionObj[validSub] = [];
        delta.subCategory = validSub;
      }

      if (existing) {
        // Add collision / update
        const isUpgradingProvenance = delta.provenance === 'user' && existing.signal.provenance === 'ai';
        if (isUpgradingProvenance) {
          existing.signal.provenance = 'user';
        }

        if (delta.provenance === 'user') {
          existing.signal.evidence = delta.evidenceQuote || existing.signal.evidence;
          // Move subCategory if changed
          if (existing.subCategory !== delta.subCategory) {
            sectionObj[existing.subCategory] = sectionObj[existing.subCategory].filter(
              (s: SearchBriefSignal) => normalize(s.text) !== normalize(existing.signal.text)
            );
            sectionObj[delta.subCategory].push(existing.signal);
          }
        }
      } else {
        // New addition
        sectionObj[delta.subCategory].push({
          text: originalText,
          provenance: delta.provenance,
          evidence: delta.evidenceQuote,
        });
      }
    } else if (delta.type === 'remove') {
      const existing = findSignal(newBrief, delta.category, normalizedText);
      if (!existing) continue;

      if (delta.provenance === 'ai') {
        if (existing.signal.provenance === 'user') {
          // AI cannot silently remove user signal. Emit pending override
          pendingOverrides.push({
            category: delta.category,
            subCategory: existing.subCategory,
            removal: existing.signal.text,
          });
          continue;
        }
      } else if (delta.provenance === 'user') {
        // User manual remove generates a tombstone
        newTombstones.push({
          category: delta.category,
          subCategory: existing.subCategory,
          text: originalText,
        });
      }

      // Perform removal
      const sectionObj = (newBrief as any)[delta.category];
      if (sectionObj && Array.isArray(sectionObj[existing.subCategory])) {
        sectionObj[existing.subCategory] = sectionObj[existing.subCategory].filter(
          (s: SearchBriefSignal) => normalize(s.text) !== normalizedText
        );
      }
    }
  }

  return { newBrief, newTombstones, pendingOverrides };
}

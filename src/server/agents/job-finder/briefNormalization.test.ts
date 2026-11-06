import { describe, it, expect } from 'vitest';
import {
  buildResumeDataFromText,
  deriveRoleTitles,
  isLikelyCompanyName,
  normalizeSearchBriefForDiscovery,
} from './briefNormalization';
import { createEmptySearchBrief } from '../../../shared/lib/mergeSearchBrief';

describe('briefNormalization', () => {
  it('derives concrete role titles from a nextRole object and levelFloor prose', () => {
    const brief = createEmptySearchBrief();
    brief.targetJobs = {
      exampleRoleTitles: [],
      exclusions: [],
      levelFloor: {
        value: 'Technical Program Manager — anything below TPM is out; Lead/Group Program Manager is the two-year target',
        provenance: 'ai',
      },
    };

    const titles = deriveRoleTitles(brief, {
      nextRole: {
        floor_title: 'Technical Program Manager',
        target_title_two_years: 'Lead/Group Program Manager',
      },
    });

    expect(titles).toContain('Technical Program Manager');
    expect(titles.some((t) => t.includes('Program Manager'))).toBe(true);
  });

  it('normalizes Staff TPM and fills exampleRoleTitles', () => {
    const brief = createEmptySearchBrief();
    brief.targetJobs = {
      exampleRoleTitles: [],
      exclusions: [],
      levelFloor: { value: 'Staff TPM', provenance: 'ai' },
    };

    const normalized = normalizeSearchBriefForDiscovery(brief, {});
    expect(normalized.targetJobs?.exampleRoleTitles?.[0]?.text).toBe('Staff Technical Program Manager');
  });

  it('filters JSON blobs and prose out of company signals but keeps user signals', () => {
    expect(isLikelyCompanyName({ text: 'Stripe', provenance: 'user' })).toBe(true);
    expect(isLikelyCompanyName({ text: '{"primary_preference":"growth"}', provenance: 'ai' })).toBe(false);
    expect(
      isLikelyCompanyName({
        text: 'Scaling an existing working product is first preference',
        provenance: 'ai',
      }),
    ).toBe(false);
    expect(isLikelyCompanyName({ text: 'OpenAI', provenance: 'ai' })).toBe(true);
  });

  it('builds ResumeData from checkpoint resumeText', () => {
    const resume = buildResumeDataFromText(
      'Nicholas Ng\nTechnical Program Manager\n- Led a cross-team program\n- Reduced cycle time',
      'Technical Program Manager',
    );
    expect(resume.role).toBe('Technical Program Manager');
    expect(resume.bullets.length).toBeGreaterThan(0);
    expect(resume.bullets.join(' ')).toContain('cross-team program');
  });
});

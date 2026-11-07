import { describe, it, expect } from 'vitest';
import {
  buildResumeDataFromText,
  deriveLocationClauses,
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

  it('builds a sanitized ResumeData from checkpoint resumeText', () => {
    const resume = buildResumeDataFromText(
      'Nicholas Ng\nnick.ng@example.com | +1 415 555 0100 | linkedin.com/in/nicholas\nEXPERIENCE\nTechnical Program Manager\n- Led a cross-team program\n- Reduced cycle time',
      'Technical Program Manager',
    );
    expect(resume.role).toBe('Technical Program Manager');
    expect(resume.bullets.length).toBeGreaterThan(0);
    expect(resume.bullets.join(' ')).toContain('cross-team program');
    expect(resume.bullets.join(' ')).not.toContain('nick.ng@example.com');
    expect(resume.bullets.join(' ')).not.toContain('415 555 0100');
    expect(resume.bullets.join(' ')).not.toContain('linkedin.com');
    expect(resume.bullets.join(' ')).not.toContain('Nicholas Ng');
  });

  it('keeps a role line when the resume has no separate name header', () => {
    const resume = buildResumeDataFromText('Technical Program Manager with 12 years of experience');

    expect(resume.role).toBe('Technical Program Manager with 12 years of experience');
    expect(resume.bullets).toEqual([]);
  });

  it('strips scheme-less profile links and keeps dated role lines', () => {
    const resume = buildResumeDataFromText(
      'Jane Doe\nwww.janedoe.dev | github.com/janedoe\nAcme Corp | 2020 - 2024\n- Led a cross-team program',
      'Technical Program Manager',
    );

    expect(resume.bullets).toContain('Acme Corp | 2020 - 2024');
    expect(resume.bullets.join(' ')).not.toContain('www.janedoe.dev');
    expect(resume.bullets.join(' ')).not.toContain('github.com/janedoe');
  });

  it('does not treat a narrative sentence as a role title', () => {
    const brief = createEmptySearchBrief();
    brief.targetJobs = {
      exampleRoleTitles: [],
      exclusions: [],
      narrative: {
        text: 'Nicholas is targeting a deeply owned program — one program held end-to-end across teams',
        provenance: 'ai',
      },
    };

    const titles = deriveRoleTitles(brief, {});
    expect(titles).toEqual([]);
  });

  it('does not promote the Candidate resume fallback into a role title', () => {
    const resume = buildResumeDataFromText(
      'Accomplished professional with 12 years of experience leading cross-functional initiatives.',
    );
    expect(resume.role).toBe('Candidate');

    const brief = createEmptySearchBrief();
    brief.targetJobs = { exampleRoleTitles: [], exclusions: [] };

    const normalized = normalizeSearchBriefForDiscovery(brief, { resume });
    expect(normalized.targetJobs?.exampleRoleTitles).toEqual([]);
  });

  it('extracts query-safe locations from wouldLike prose', () => {
    const brief = createEmptySearchBrief();
    brief.location = {
      mustHave: [],
      wouldLike: [
        {
          text: 'Bay Area (SF / Peninsula / South Bay) is the primary geography',
          provenance: 'ai',
        },
        {
          text: 'Sacramento area is workable as a secondary location — parents live there',
          provenance: 'ai',
        },
        {
          text: 'Open to relocating to Los Angeles, Seattle, or New York if needed for the right role',
          provenance: 'ai',
        },
        {
          text: 'In-office / hybrid with significant onsite days is fine — he likes the office',
          provenance: 'ai',
        },
      ],
      exclusions: [],
    };

    const locations = deriveLocationClauses(brief);
    expect(locations[0]).toBe('Bay Area');
    expect(locations).toContain('Sacramento');
    expect(locations).toContain('Seattle');
    expect(locations).toContain('New York');
    expect(locations).not.toContain('In-office / hybrid with significant onsite days');
  });

  it('does not throw on malformed checkpoint brief arrays', () => {
    const brief = createEmptySearchBrief();
    brief.targetJobs = { exampleRoleTitles: 'not-an-array' as any, exclusions: [] };
    brief.targetCompanies = {
      wouldLike: 'not-an-array' as any,
      similarTo: null as any,
      exclusions: undefined as any,
    };
    brief.location = {
      mustHave: 'not-an-array' as any,
      wouldLike: null as any,
      exclusions: undefined as any,
    };
    brief.skillsAndTools = {
      wantsToWorkWith: 'not-an-array' as any,
      exclusions: undefined as any,
    };

    expect(() => normalizeSearchBriefForDiscovery(brief, {})).not.toThrow();
    expect(deriveLocationClauses(brief)).toEqual([]);
    const normalized = normalizeSearchBriefForDiscovery(brief, {});
    expect(normalized.targetCompanies?.wouldLike).toEqual([]);
    expect(normalized.skillsAndTools?.wantsToWorkWith).toEqual([]);
  });
});

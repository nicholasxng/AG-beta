import { describe, it, expect } from 'vitest';
import { looksLikeResume } from './resumeGuards';

const RESUME_TEXT = `Nicholas Ng
nick.ng@example.com | +64 21 123 4567 | linkedin.com/in/nicholas
Senior Software Engineer
April 2025 - Present
- Built distributed systems for payments
Engineering Manager
2019 - 2022
- Led a team of eight engineers`;

const BOARD_MINUTES_TEXT = `Board Meeting Minutes
Acme Holdings — Board Meeting
Attendees: A. Smith, B. Jones
Contact the board secretary at secretary@acme-holdings.example
Financial Year 2024 - 2025
Financial Report
Approval of Minutes
Strategic Priorities
The committee discussed the annual budget at length.`;

describe('looksLikeResume', () => {
  it('accepts a resume with a contact block, dated roles, and job titles', () => {
    expect(looksLikeResume(RESUME_TEXT)).toBe(true);
  });

  it('accepts a resume using a bare year range and a phone number only', () => {
    const text = `Jordan Lee
+64 21 555 0199
Product Manager
2020 - 2023
Senior Business Analyst
2017 - 2020`;

    expect(looksLikeResume(text)).toBe(true);
  });

  it('rejects board meeting minutes', () => {
    expect(looksLikeResume(BOARD_MINUTES_TEXT)).toBe(false);
  });

  it('rejects a resume-shaped document with no contact block', () => {
    const text = `Senior Software Engineer
April 2025 - Present
Engineering Manager
2019 - 2022`;

    expect(looksLikeResume(text)).toBe(false);
  });

  it('rejects a document with no dated range', () => {
    const text = `Nicholas Ng
nick.ng@example.com
Senior Software Engineer
Engineering Manager
Product Designer`;

    expect(looksLikeResume(text)).toBe(false);
  });

  it('rejects a document with only one role-title line', () => {
    const text = `Nicholas Ng
nick.ng@example.com
Senior Software Engineer
April 2025 - Present
- Built distributed systems`;

    expect(looksLikeResume(text)).toBe(false);
  });

  it('does not accept lower-case lines as role titles', () => {
    const text = `Nicholas Ng
nick.ng@example.com
senior software engineer
April 2025 - Present
engineering manager
2019 - 2022`;

    expect(looksLikeResume(text)).toBe(false);
  });

  it('accepts a resume whose role lines also carry company, location and dates', () => {
    // Shape taken from a real extracted resume: job title, company, location and
    // date range share one line. This must not be treated as a non-resume.
    const text = `Nicholas Ng
nicholas@nicholasng.me | (510) 333-6355 | San Francisco Bay Area | linkedin/in/nicholasxng
EXPERIENCE
Founder/Product | Stealth startup | April 2025 - Present
- Defined the product vision
Senior Program Manager | Apple | Cupertino, CA | September 2022 – May 2024
- Reduced sales motion cycles by 15%
Staff Technical Program Manager | King Games | Foster City, CA | September 2021 – August 2022
- Increased player retention by 10%`;

    expect(looksLikeResume(text)).toBe(true);
  });

  it('accepts a dated role line whose company descriptor is lower-case', () => {
    // Real extracted shape: "Founder/Product | Stealth startup | April 2025 - Present".
    // Presentation (casing) must not disqualify a dated role.
    const text = `Nicholas Ng
nicholas@nicholasng.me | (510) 333-6355
Founder/Product | Stealth startup | April 2025 - Present
Senior Program Manager | Apple | Cupertino, CA | September 2022 – May 2024`;

    expect(looksLikeResume(text)).toBe(true);
  });

  it('does not count a dated achievement bullet as a role line', () => {
    const text = `Nicholas Ng
nicholas@nicholasng.me
Senior Program Manager | Apple | Cupertino, CA | September 2022 – May 2024
• Led operations from 2019 - 2022 across five regions`;

    // Only the dated role line counts; the bullet must not supply a second one.
    expect(looksLikeResume(text)).toBe(false);
  });

  it('rejects association meeting minutes that list officers with title labels', () => {
    const text = `The 400 Association
Tuesday, May 27, 2025 – General Session Meeting Minutes
BOARD OF DIRECTORS MEETING
Contact: secretary@400association.example
PRESIDENT: Jason Leung Present
VICE PRESIDENT: Eric Rosenkrantz Present
TREASURER: Madhav Gopinath Absent
Financial Year 2024 - 2025
GENERAL SESSION PRESIDENT: Jason Leung Present`;

    expect(looksLikeResume(text)).toBe(false);
  });

  it('rejects empty or whitespace-only text', () => {
    expect(looksLikeResume('')).toBe(false);
    expect(looksLikeResume('   \n\t  ')).toBe(false);
  });
});

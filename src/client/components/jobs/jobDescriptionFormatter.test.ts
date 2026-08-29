import { describe, it, expect } from 'vitest';
import { formatJobDescriptionMarkdown } from './jobDescriptionFormatter';

describe('formatJobDescriptionMarkdown (AGY-182)', () => {
  it('returns an empty string when given null, undefined, or empty text', () => {
    expect(formatJobDescriptionMarkdown('')).toBe('');
    expect(formatJobDescriptionMarkdown(null as any)).toBe('');
    expect(formatJobDescriptionMarkdown(undefined as any)).toBe('');
  });

  it('preserves already formatted simple text without adding spurious headers', () => {
    const text = 'Temporal is looking for a Principal Engineer to scale workflow execution engines.';
    const result = formatJobDescriptionMarkdown(text);
    expect(result).toBe(text);
  });

  it('formats uppercase section headers into markdown H3 headings', () => {
    const text =
      'ABOUT THE TEAM We build platform capabilities. ABOUT THE ROLE As a TPM you will lead strategy.';
    const result = formatJobDescriptionMarkdown(text);
    expect(result).toContain('### ABOUT THE TEAM');
    expect(result).toContain('### ABOUT THE ROLE');
  });

  it('does not erroneously convert lowercase mid-sentence words like requirements into headings', () => {
    const text =
      'You will translate enterprise customer requirements into actionable product priorities and understand the benefits of AI.';
    const result = formatJobDescriptionMarkdown(text);
    expect(result).not.toContain('### requirements');
    expect(result).not.toContain('### benefits');
    expect(result).toBe(text);
  });

  it('formats inline flattened bullet points into markdown list items', () => {
    const text =
      'IN THIS ROLE, YOU WILL: - Drive technical strategy across teams. - Partner with engineering on interfaces. - Represent the needs of enterprise buyers.';
    const result = formatJobDescriptionMarkdown(text);
    expect(result).toContain('### IN THIS ROLE, YOU WILL:');
    expect(result).toContain('\n\n- Drive technical strategy across teams.');
    expect(result).toContain('\n\n- Partner with engineering on interfaces.');
    expect(result).toContain('\n\n- Represent the needs of enterprise buyers.');
  });

  it('separates legal and compliance boilerplate paragraphs', () => {
    const text =
      'Great company to work at. We are an equal opportunity employer and we do not discriminate. Background checks for applicants will be administered.';
    const result = formatJobDescriptionMarkdown(text);
    expect(result).toContain('\n\nWe are an equal opportunity employer and we do not discriminate.');
    expect(result).toContain('\n\nBackground checks for applicants will be administered.');
  });

  it('converts bare URLs into clickable markdown links', () => {
    const text = 'For details, visit https://openai.com/careers today.';
    const result = formatJobDescriptionMarkdown(text);
    expect(result).toContain('[https://openai.com/careers](https://openai.com/careers)');
  });

  it('accurately parses real-world flattened ATS postings (OpenAI TPM Enterprise)', () => {
    const raw = `Role Overview ABOUT THE TEAM OpenAI's Enterprise team builds AI-powered enterprise products and shared platform capabilities that help organizations put advanced AI to work securely and at scale. ABOUT THE ROLE As a Technical Program Manager on Enterprise, you will lead the technical strategy and execution. IN THIS ROLE, YOU WILL: - Drive technical strategy and execution for enterprise product initiatives. - Partner with engineering teams to influence architectural direction. YOU MIGHT THRIVE IN THIS ROLE IF YOU: - Have a strong track record leading complex technical programs. - Understand enterprise requirements such as SSO, SCIM, and RBAC. About OpenAI OpenAI is an AI research and deployment company.`;

    const result = formatJobDescriptionMarkdown(raw);
    expect(result).toContain('### ABOUT THE TEAM');
    expect(result).toContain('### ABOUT THE ROLE');
    expect(result).toContain('### IN THIS ROLE, YOU WILL:');
    expect(result).toContain('- Drive technical strategy and execution');
    expect(result).toContain('### YOU MIGHT THRIVE IN THIS ROLE IF YOU:');
    expect(result).toContain('- Have a strong track record leading');
    expect(result).toContain('### About OpenAI');
    expect(result).not.toContain('### requirements');
  });
});

/**
 * Utility to format raw, unstructured job description strings from ATS scrapers,
 * search grounding, and external feeds into structured Markdown with section headers,
 * bullet lists, clean paragraph breaks, and clickable links.
 */
export function formatJobDescriptionMarkdown(text: string): string {
  if (!text || typeof text !== 'string') return '';
  let formatted = text.trim();

  // 1. Strip redundant top-level "Role Overview" header prefix if already present in text
  formatted = formatted.replace(/^Role Overview\s*/i, '');

  // 2. Identify and format known uppercase or title-case section headers
  const sectionPatterns = [
    /\b(ABOUT THE (?:TEAM|ROLE|COMPANY|MISSION|POSITION))\b/g,
    /\b(IN THIS ROLE,?\s*(?:YOU WILL|YOU'LL):?)/g,
    /\b(YOU MIGHT THRIVE IN THIS ROLE IF YOU:?)/g,
    /\b(WHAT YOU(?:'LL| WILL) DO:?)/g,
    /\b(WHAT (?:WE'RE|WE ARE) LOOKING FOR:?)/g,
    /\b(WHO YOU ARE:?)/g,
    /\b(MINIMUM QUALIFICATIONS:?)/g,
    /\b(PREFERRED QUALIFICATIONS:?)/g,
    /\b(BASIC QUALIFICATIONS:?)/g,
    /\b(QUALIFICATIONS:)/g,
    /\b(KEY RESPONSIBILITIES:?)/g,
    /\b(RESPONSIBILITIES:)/g,
    /\b(ROLE REQUIREMENTS:?)/g,
    /\b(REQUIREMENTS:)/g,
    /\b(COMPENSATION (?:&|AND) BENEFITS:?)/g,
    /\b(BENEFITS:)/g,
    /\b(About [A-Z][a-zA-Z0-9]+)\s+(?=[A-Z][a-zA-Z0-9]+\s+is\b)/g,
    /\b(EQUAL OPPORTUNITY EMPLOYER:?)/g,
  ];

  for (const pattern of sectionPatterns) {
    formatted = formatted.replace(pattern, (match) => `\n\n### ${match.trim()}\n\n`);
  }

  // 3. Format inline flattened bullet items: replace " - " or " • " with newline + markdown list item
  formatted = formatted.replace(/\s+-\s+/g, '\n\n- ');
  formatted = formatted.replace(/\s+•\s+/g, '\n\n- ');

  // 4. Separate standard legal/compliance boilerplate blocks into clean paragraphs
  formatted = formatted.replace(/(We are an equal opportunity employer[^\n]+)/g, '\n\n$1\n\n');
  formatted = formatted.replace(/(Background checks for applicants[^\n]+)/g, '\n\n$1\n\n');
  formatted = formatted.replace(/(For unincorporated Los Angeles County[^\n]+)/g, '\n\n$1\n\n');

  // 5. Convert bare URLs into Markdown links if not already wrapped
  formatted = formatted.replace(/(?<!\]\()(https?:\/\/[^\s)]+)/g, '[$1]($1)');

  // 6. Clean up excessive consecutive newlines
  formatted = formatted.replace(/\n{3,}/g, '\n\n').trim();

  return formatted;
}

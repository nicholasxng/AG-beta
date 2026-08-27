/**
 * Known alias overrides for companies where the public ATS board token differs from the raw name.
 */
export const ATS_COMPANY_ALIASES: Record<string, string> = {
  'scale ai': 'scaleai',
  'scale': 'scaleai',
  'openai': 'openai',
  'open ai': 'openai',
  'anthropic': 'anthropic',
  'stripe': 'stripe',
  'linear': 'linear',
  'figma': 'figma',
  'vercel': 'vercel',
  'retool': 'retool',
  'datadog': 'datadog',
  'data dog': 'datadog',
  'airbnb': 'airbnb',
  'pinterest': 'pinterest',
  'perplexity': 'perplexity',
  'perplexity ai': 'perplexity',
  'ramp': 'ramp',
  'brex': 'brex',
  'notion': 'notion',
  'coinbase': 'coinbase',
  'github': 'github',
  'doordash': 'doordash',
  'roblox': 'roblox',
  'instacart': 'instacart',
  'gusto': 'gusto',
  'plaid': 'plaid',
  'affirm': 'affirm',
  'chime': 'chime',
  'duolingo': 'duolingo',
  'discord': 'discord',
  'canva': 'canva',
  'snowflake': 'snowflake',
  'hashicorp': 'hashicorp',
  'gitlab': 'gitlab',
  'dropbox': 'dropbox',
  'reddit': 'reddit',
  'spotify': 'spotify',
  'netflix': 'netflix',
  'disney': 'disney',
  'google': 'google',
  'jp morgan': 'jpmorgan',
  'jpmorgan': 'jpmorgan',
  'united healthcare': 'unitedhealth',
  'unitedhealth': 'unitedhealth',
};

/**
 * Resolves a company name to a normalized ATS board token slug.
 */
export function resolveAtsBoardToken(companyName: string): string {
  if (!companyName || typeof companyName !== 'string') {
    return '';
  }

  const cleaned = companyName
    .trim()
    .toLowerCase()
    .replace(/[,.]/g, '')
    .replace(/\s+(inc|llc|corp|corporation|technologies|tech|labs|software)$/i, '')
    .trim();

  if (ATS_COMPANY_ALIASES[cleaned]) {
    return ATS_COMPANY_ALIASES[cleaned];
  }

  // Fallback: strip all non-alphanumeric characters (e.g. "Scale-AI" -> "scaleai", "Data Dog" -> "datadog")
  return cleaned.replace(/[^a-z0-9]/g, '');
}

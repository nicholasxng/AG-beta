/**
 * Coerces legacy structured profile values into a display string.
 *
 * Earlier onboarding versions could persist `nextRole` as an object such as
 * `{ floor_title, target_title_two_years, scope }`, and some of those were
 * stringified into the string field before being written. Both shapes reach
 * the UI, so parsing here keeps the same value readable everywhere.
 */
export function coerceProfileString(value: unknown, depth = 0): string | undefined {
  if (depth > 3) return undefined;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return undefined;

    // A stringified object or array: unwrap it and coerce the result.
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object') {
          return coerceProfileString(parsed, depth + 1);
        }
      } catch {
        // Not JSON — treat it as ordinary text.
      }
    }

    return trimmed;
  }

  if (Array.isArray(value)) {
    const parts = value
      .map((part) => coerceProfileString(part, depth + 1))
      .filter((part): part is string => Boolean(part));
    return parts.length > 0 ? parts.join(', ') : undefined;
  }

  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of [
      'floor_title',
      'target_title_two_years',
      'role_titles',
      'titles',
      'exampleRoleTitles',
      'value',
      'text',
    ]) {
      const text = coerceProfileString(record[key], depth + 1);
      if (text) return text;
    }
  }

  return undefined;
}

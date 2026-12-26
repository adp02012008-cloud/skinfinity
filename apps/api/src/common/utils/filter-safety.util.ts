/**
 * Escapes user-provided text so it can be safely used inside a RegExp
 * without catastrophic backtracking or regex injection.
 */
export function escapeRegex(input: string, maxLength = 100): string {
  const trimmed = input.trim().slice(0, maxLength);
  return trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export type SortDirection = 1 | -1;

/**
 * Converts client-requested sort parameters into a MongoDB sort object
 * strictly constrained to an explicit per-resource allowlist.
 */
export function buildSortSpec(
  sortBy: string | undefined,
  sortOrder: 'asc' | 'desc' | undefined,
  allowlist: readonly string[],
  defaultField = 'createdAt',
): Record<string, SortDirection> {
  const field = sortBy && allowlist.includes(sortBy) ? sortBy : defaultField;
  const direction: SortDirection = sortOrder === 'asc' ? 1 : -1;
  return { [field]: direction };
}

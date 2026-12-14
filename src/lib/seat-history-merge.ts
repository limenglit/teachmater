export interface SeatHistoryRecord<S = unknown> {
  id: string;
  name: string;
  createdAt: string;
  snapshot: S;
}

/**
 * A local save and its uploaded copy have different ids/timestamps but the same
 * name and snapshot. The content key prevents either one being uploaded twice.
 */
function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    const source = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(source).sort().map(key => [key, canonicalize(source[key])]),
    );
  }
  return value;
}

export function seatHistoryContentKey(item: Pick<SeatHistoryRecord, 'name' | 'snapshot'>): string {
  // JSONB may return object keys in another order; key order is not content.
  return `${item.name}\u0000${JSON.stringify(canonicalize(item.snapshot))}`;
}

/** Cloud records win over their local copies; local-only records are retained. */
export function mergeSeatHistory<T extends SeatHistoryRecord>(
  localItems: T[],
  cloudItems: T[],
): T[] {
  const ids = new Set<string>();
  const contents = new Set<string>();
  const merged: T[] = [];

  for (const item of [...cloudItems, ...localItems]) {
    const contentKey = seatHistoryContentKey(item);
    if (ids.has(item.id) || contents.has(contentKey)) continue;
    ids.add(item.id);
    contents.add(contentKey);
    merged.push(item);
  }

  return merged.sort((a, b) => {
    const timeDifference = Date.parse(b.createdAt) - Date.parse(a.createdAt);
    return Number.isFinite(timeDifference) && timeDifference !== 0
      ? timeDifference
      : b.id.localeCompare(a.id);
  });
}

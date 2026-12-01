export interface StableListEntry<T> {
  item: T;
  key: string;
}

/** Builds content-based keys while keeping repeated identical values distinct. */
export function withStableOccurrenceKeys<T>(
  items: readonly T[],
  identity: (item: T) => string,
): StableListEntry<T>[] {
  const occurrences = new Map<string, number>();
  return items.map((item) => {
    const itemIdentity = identity(item);
    const occurrence = occurrences.get(itemIdentity) ?? 0;
    occurrences.set(itemIdentity, occurrence + 1);
    return { item, key: `${itemIdentity}:${occurrence}` };
  });
}

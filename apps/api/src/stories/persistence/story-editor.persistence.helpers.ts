import { isNonEmptyString } from '@paralleax/shared';
import type { StatAssignmentRow } from './story-editor.persistence.rows';

export function statOwner(row: StatAssignmentRow): { ownerId?: string } {
  if (row.owner_type === 'character' && isNonEmptyString(row.character_id)) {
    return { ownerId: row.character_id };
  }
  if (row.owner_type === 'location' && isNonEmptyString(row.location_id)) {
    return { ownerId: row.location_id };
  }
  if (row.owner_type === 'item_definition' && isNonEmptyString(row.item_definition_id)) {
    return { ownerId: row.item_definition_id };
  }
  return {};
}

export function groupBy<T>(items: T[], key: (item: T) => string) {
  const grouped = new Map<string, T[]>();
  for (const item of items) {
    grouped.set(key(item), [...(grouped.get(key(item)) ?? []), item]);
  }
  return grouped;
}

export function pageQueryParameters(storyId: string, pageSize: number, offset: number) {
  return [storyId, pageSize + 1, offset];
}

export function hasPageLookahead(rows: readonly unknown[], pageSize: number) {
  return rows.length > pageSize;
}

export function pageRows<T>(rows: T[], pageSize: number) {
  return rows.slice(0, pageSize);
}

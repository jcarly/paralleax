import { isNonEmptyString } from '@paralleax/shared';
import type {
  CharacterItemRow,
  ItemRelationshipRow,
  StatAssignmentRow,
} from './stories.repository.types';
export { projectGraphDecorationRow } from './stories.repository.decoration-projector';

export function groupBy<T>(items: T[], key: (item: T) => string) {
  const grouped = new Map<string, T[]>();
  for (const item of items) {
    grouped.set(key(item), [...(grouped.get(key(item)) ?? []), item]);
  }
  return grouped;
}

export function resolveItemCharacterOwner(
  item: CharacterItemRow,
  itemsById: ReadonlyMap<string, CharacterItemRow>,
  relationshipsByChild: ReadonlyMap<string, ItemRelationshipRow>,
) {
  const visited = new Set<string>();
  let current: CharacterItemRow | undefined = item;
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    if (isNonEmptyString(current.character_id)) {
      return current.character_id;
    }
    const parentId: string | undefined = relationshipsByChild.get(current.id)?.parent_item_id;
    current = isNonEmptyString(parentId) ? itemsById.get(parentId) : undefined;
  }
  return '';
}

export function resolveItemLocationOwner(
  item: CharacterItemRow,
  itemsById: ReadonlyMap<string, CharacterItemRow>,
  relationshipsByChild: ReadonlyMap<string, ItemRelationshipRow>,
) {
  const visited = new Set<string>();
  let current: CharacterItemRow | undefined = item;
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    if (isNonEmptyString(current.location_id)) {
      return current.location_id;
    }
    const parentId: string | undefined = relationshipsByChild.get(current.id)?.parent_item_id;
    current = isNonEmptyString(parentId) ? itemsById.get(parentId) : undefined;
  }
  return '';
}

export function projectItemInstance(
  item: CharacterItemRow,
  relationshipsByChild: ReadonlyMap<string, ItemRelationshipRow>,
) {
  const relationship = relationshipsByChild.get(item.id);
  return {
    id: item.id,
    itemDefinitionId: item.item_definition_id,
    ...(relationship
      ? {
          parentItemId: relationship.parent_item_id,
          relationshipType: relationship.relationship_type,
          ...(isNonEmptyString(relationship.slot_key) ? { slotKey: relationship.slot_key } : {}),
        }
      : {}),
  };
}

export function projectStatAssignment(row: StatAssignmentRow) {
  return {
    id: row.id,
    statDefinitionId: row.stat_definition_id,
    initialValue: row.initial_value,
  };
}

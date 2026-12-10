import type { ItemInstance, MoveItemInstanceInput, Story } from '../model/index.js';
import { isNonEmptyString } from '../strings.js';

export type StoryItemOwnerType = 'character' | 'location';

export interface StoryItemEntry {
  ownerType: StoryItemOwnerType;
  ownerId: string;
  item: ItemInstance;
  sortOrder: number;
}

export type MoveItemInstanceError =
  | 'item-not-found'
  | 'invalid-target-count'
  | 'character-not-found'
  | 'location-not-found'
  | 'relationship-required'
  | 'cycle'
  | 'parent-not-found'
  | 'root-relationship-metadata';

export type MoveItemInstanceResult =
  { ok: true; story: Story } | { ok: false; error: MoveItemInstanceError };

type ItemMoveTarget =
  { targetOwner: Pick<StoryItemEntry, 'ownerType' | 'ownerId'> } | { error: MoveItemInstanceError };

interface ItemSubtreeMoveContext {
  story: Story;
  entries: StoryItemEntry[];
  subtreeIds: ReadonlySet<string>;
  targetOwner: Pick<StoryItemEntry, 'ownerType' | 'ownerId'>;
  itemId: string;
  placement: MoveItemInstanceInput;
}

export function getStoryItemEntries(
  story: Pick<Story, 'characters' | 'locations'>,
): StoryItemEntry[] {
  return [
    ...(story.characters ?? []).flatMap((character) =>
      (character.items ?? []).map((item, sortOrder) => ({
        ownerType: 'character' as const,
        ownerId: character.id,
        item,
        sortOrder,
      })),
    ),
    ...(story.locations ?? []).flatMap((location) =>
      (location.items ?? []).map((item, sortOrder) => ({
        ownerType: 'location' as const,
        ownerId: location.id,
        item,
        sortOrder,
      })),
    ),
  ];
}

export function groupItemInstancesByParent(
  items: readonly ItemInstance[],
): Map<string, ItemInstance[]> {
  const childrenByParent = new Map<string, ItemInstance[]>();
  for (const item of items) {
    if (!isNonEmptyString(item.parentItemId)) {
      continue;
    }
    const siblings = childrenByParent.get(item.parentItemId);
    if (siblings) {
      siblings.push(item);
    } else {
      childrenByParent.set(item.parentItemId, [item]);
    }
  }
  return childrenByParent;
}

export function getItemDescendantIds(items: readonly ItemInstance[], itemId: string): Set<string> {
  const childrenByParent = groupItemInstancesByParent(items);
  const visited = new Set([itemId]);
  const descendants = new Set<string>();
  const pending = [...(childrenByParent.get(itemId) ?? [])];
  while (pending.length > 0) {
    const child = pending.pop();
    if (!child || visited.has(child.id)) {
      continue;
    }
    visited.add(child.id);
    descendants.add(child.id);
    pending.push(...(childrenByParent.get(child.id) ?? []));
  }
  return descendants;
}

export function getStructurallyPlacedItemInstances(
  story: Pick<Story, 'characters' | 'locations'>,
): StoryItemEntry[] {
  const ownerEntries = [
    ...(story.characters ?? []).map((character) => ({
      ownerType: 'character' as const,
      ownerId: character.id,
      items: character.items ?? [],
    })),
    ...(story.locations ?? []).map((location) => ({
      ownerType: 'location' as const,
      ownerId: location.id,
      items: location.items ?? [],
    })),
  ];

  return ownerEntries.flatMap(({ ownerType, ownerId, items }) => {
    const childrenByParent = groupItemInstancesByParent(items);
    const reachableIds = new Set<string>();
    const pending = items.filter((item) => !isNonEmptyString(item.parentItemId));
    while (pending.length > 0) {
      const item = pending.pop();
      if (!item || reachableIds.has(item.id)) {
        continue;
      }
      reachableIds.add(item.id);
      pending.push(...(childrenByParent.get(item.id) ?? []));
    }

    return items.flatMap((item, sortOrder) =>
      reachableIds.has(item.id) ? [{ ownerType, ownerId, item, sortOrder }] : [],
    );
  });
}

export function moveItemInstanceInStory(
  story: Story,
  itemId: string,
  placement: MoveItemInstanceInput,
): MoveItemInstanceResult {
  const entries = getStoryItemEntries(story);
  const moving = entries.find(({ item }) => item.id === itemId);
  if (!moving) {
    return { ok: false, error: 'item-not-found' };
  }

  const placementError = validateItemPlacementShape(placement);
  if (placementError !== undefined) {
    return { ok: false, error: placementError };
  }

  const subtreeIds = new Set([
    itemId,
    ...getItemDescendantIds(
      entries.map(({ item }) => item),
      itemId,
    ),
  ]);
  const target = resolveItemMoveTarget(story, entries, subtreeIds, placement);
  if ('error' in target) {
    return { ok: false, error: target.error };
  }
  return {
    ok: true,
    story: moveItemSubtree({
      story,
      entries,
      subtreeIds,
      targetOwner: target.targetOwner,
      itemId,
      placement,
    }),
  };
}

function resolveItemMoveTarget(
  story: Story,
  entries: StoryItemEntry[],
  subtreeIds: ReadonlySet<string>,
  placement: MoveItemInstanceInput,
): ItemMoveTarget {
  if (isNonEmptyString(placement.parentItemId)) {
    if (subtreeIds.has(placement.parentItemId)) {
      return { error: 'cycle' };
    }
    const parent = entries.find(({ item }) => item.id === placement.parentItemId);
    if (!parent) {
      return { error: 'parent-not-found' };
    }
    return { targetOwner: parent };
  }
  if (isNonEmptyString(placement.characterId)) {
    const character = story.characters?.find(({ id }) => id === placement.characterId);
    if (!character) {
      return { error: 'character-not-found' };
    }
    return { targetOwner: { ownerType: 'character', ownerId: character.id } };
  }
  const location = story.locations?.find(({ id }) => id === placement.locationId);
  if (!location) {
    return { error: 'location-not-found' };
  }
  return { targetOwner: { ownerType: 'location', ownerId: location.id } };
}

function moveItemSubtree(context: ItemSubtreeMoveContext): Story {
  const { story, entries, subtreeIds, targetOwner, itemId, placement } = context;
  const subtree = entries
    .filter(({ item }) => subtreeIds.has(item.id))
    .map(({ item }) => (item.id === itemId ? applyItemPlacement(item, placement) : item));
  const withoutSubtree = (items: readonly ItemInstance[] | undefined) =>
    (items ?? []).filter(({ id }) => !subtreeIds.has(id));

  return {
    ...story,
    ...(story.characters
      ? {
          characters: story.characters.map((character) => ({
            ...character,
            items:
              targetOwner.ownerType === 'character' && targetOwner.ownerId === character.id
                ? [...withoutSubtree(character.items), ...subtree]
                : withoutSubtree(character.items),
          })),
        }
      : {}),
    ...(story.locations
      ? {
          locations: story.locations.map((location) => ({
            ...location,
            items:
              targetOwner.ownerType === 'location' && targetOwner.ownerId === location.id
                ? [...withoutSubtree(location.items), ...subtree]
                : withoutSubtree(location.items),
          })),
        }
      : {}),
  };
}

/** Validate the placement fields independently of an item's current location. */
export function validateItemPlacementShape(
  placement: MoveItemInstanceInput,
): MoveItemInstanceError | undefined {
  const targetCount =
    Number(Boolean(placement.characterId)) +
    Number(Boolean(placement.locationId)) +
    Number(Boolean(placement.parentItemId));
  if (targetCount !== 1) {
    return 'invalid-target-count';
  }
  const hasParent = placement.parentItemId !== undefined && placement.parentItemId.length > 0;
  const hasRelationship =
    placement.relationshipType !== undefined && placement.relationshipType.length > 0;
  const hasSlot = placement.slotKey !== undefined && placement.slotKey.length > 0;
  if (hasParent && !hasRelationship) {
    return 'relationship-required';
  }
  if (!hasParent && (hasRelationship || hasSlot)) {
    return 'root-relationship-metadata';
  }
  return undefined;
}

function applyItemPlacement(item: ItemInstance, placement: MoveItemInstanceInput): ItemInstance {
  if (!isNonEmptyString(placement.parentItemId)) {
    const root = { ...item };
    delete root.parentItemId;
    delete root.relationshipType;
    delete root.slotKey;
    return root;
  }

  const nested: ItemInstance = {
    ...item,
    parentItemId: placement.parentItemId,
    relationshipType: placement.relationshipType,
  };
  if (isNonEmptyString(placement.slotKey)) {
    nested.slotKey = placement.slotKey;
  } else {
    delete nested.slotKey;
  }
  return nested;
}

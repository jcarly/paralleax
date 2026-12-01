import {
  getStoryItemEntries,
  isNonEmptyString,
  type Character,
  type Story,
} from '@paralleax/shared';
import { type Queryable } from './stories.persistence.types';
import { addChange } from './stories.persistence.fields';
import { updateEntityRow } from './stories.persistence.entity-common';

export async function insertItemInstance(
  client: Queryable,
  storyId: string,
  entry: ReturnType<typeof itemEntries>[number],
) {
  const { ownerCharacterId, ownerLocationId, item, sortOrder } = entry;
  await client.query(
    `INSERT INTO item_instances
     (id, story_id, owner_character_id, owner_location_id, item_definition_id, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      item.id,
      storyId,
      isNonEmptyString(item.parentItemId) ? null : ownerCharacterId,
      isNonEmptyString(item.parentItemId) ? null : ownerLocationId,
      item.itemDefinitionId,
      sortOrder,
    ],
  );
}

export async function insertItemRelationship(
  client: Queryable,
  storyId: string,
  item: NonNullable<Character['items']>[number],
  sortOrder: number,
) {
  await client.query(
    `INSERT INTO item_instance_relationships
     (story_id, parent_item_id, child_item_id, relationship_type, slot_key, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [storyId, item.parentItemId, item.id, item.relationshipType, item.slotKey ?? null, sortOrder],
  );
}

export async function persistItemInstanceDifference(
  client: Queryable,
  before: Story,
  after: Story,
) {
  const beforeEntries = itemEntries(before);
  const afterEntries = itemEntries(after);
  const beforeItems = new Map(beforeEntries.map((entry) => [entry.item.id, entry]));
  const afterItems = new Map(afterEntries.map((entry) => [entry.item.id, entry]));
  const relationshipsChanged =
    itemRelationshipSignature(beforeEntries) !== itemRelationshipSignature(afterEntries);
  await removeOldItemRelationships({
    client,
    storyId: after.id,
    beforeItems,
    afterItems,
    relationshipsChanged,
  });
  await deleteRemovedItemInstances(client, after.id, beforeEntries, afterItems);
  await persistItemInstanceRows({ client, storyId: after.id, afterEntries, beforeItems });
  if (relationshipsChanged) {
    await insertItemRelationships(client, after.id, afterEntries);
  }
}

async function removeOldItemRelationships({
  client,
  storyId,
  beforeItems,
  afterItems,
  relationshipsChanged,
}: {
  client: Queryable;
  storyId: string;
  beforeItems: Map<string, ReturnType<typeof itemEntries>[number]>;
  afterItems: Map<string, ReturnType<typeof itemEntries>[number]>;
  relationshipsChanged: boolean;
}) {
  if (relationshipsChanged) {
    const childIds = new Set([...beforeItems.keys(), ...afterItems.keys()]);
    for (const childId of childIds) {
      await client.query(
        'DELETE FROM item_instance_relationships WHERE story_id = $1 AND child_item_id = $2',
        [storyId, childId],
      );
    }
  }
}

async function deleteRemovedItemInstances(
  client: Queryable,
  storyId: string,
  beforeEntries: ReturnType<typeof itemEntries>,
  afterItems: Map<string, ReturnType<typeof itemEntries>[number]>,
) {
  for (const { item } of beforeEntries) {
    if (!afterItems.has(item.id)) {
      await client.query('DELETE FROM item_instances WHERE id = $1 AND story_id = $2', [
        item.id,
        storyId,
      ]);
    }
  }
}

async function persistItemInstanceRows({
  client,
  storyId,
  afterEntries,
  beforeItems,
}: {
  client: Queryable;
  storyId: string;
  afterEntries: ReturnType<typeof itemEntries>;
  beforeItems: Map<string, ReturnType<typeof itemEntries>[number]>;
}) {
  for (const entry of afterEntries) {
    const previous = beforeItems.get(entry.item.id);
    if (!previous) {
      await insertItemInstance(client, storyId, entry);
      continue;
    }
    await updateItemInstance(client, previous, entry);
  }
}

async function updateItemInstance(
  client: Queryable,
  previous: ReturnType<typeof itemEntries>[number],
  current: ReturnType<typeof itemEntries>[number],
) {
  const changes: string[] = [];
  const values: unknown[] = [current.item.id];
  addChange(
    changes,
    values,
    'item_definition_id',
    previous.item.itemDefinitionId,
    current.item.itemDefinitionId,
  );
  addChange(
    changes,
    values,
    'owner_character_id',
    isNonEmptyString(previous.item.parentItemId) ? null : previous.ownerCharacterId,
    isNonEmptyString(current.item.parentItemId) ? null : current.ownerCharacterId,
  );
  addChange(
    changes,
    values,
    'owner_location_id',
    isNonEmptyString(previous.item.parentItemId) ? null : previous.ownerLocationId,
    isNonEmptyString(current.item.parentItemId) ? null : current.ownerLocationId,
  );
  addChange(changes, values, 'sort_order', previous.sortOrder, current.sortOrder);
  await updateEntityRow(client, 'item_instances', changes, values);
}

async function insertItemRelationships(
  client: Queryable,
  storyId: string,
  entries: ReturnType<typeof itemEntries>,
) {
  for (const { item, sortOrder } of entries) {
    if (isNonEmptyString(item.parentItemId) && item.relationshipType) {
      await insertItemRelationship(client, storyId, item, sortOrder);
    }
  }
}

export function itemEntries(story: Story) {
  return getStoryItemEntries(story).map(({ ownerType, ownerId, item, sortOrder }) => ({
    ownerCharacterId: ownerType === 'character' ? ownerId : null,
    ownerLocationId: ownerType === 'location' ? ownerId : null,
    item,
    sortOrder,
  }));
}

function itemRelationshipSignature(entries: ReturnType<typeof itemEntries>) {
  return JSON.stringify(
    entries.map(({ item: { id, parentItemId, relationshipType, slotKey } }) => ({
      id,
      parentItemId,
      relationshipType,
      slotKey,
    })),
  );
}

import {
  isNonEmptyString,
  type Character,
  type ItemDefinition,
  type Location,
  type StatDefinition,
  type Story,
} from '@paralleax/shared';
import { type Queryable } from './stories.persistence.types';
import { persistEntityRows, updateEntityFields } from './stories.persistence.entity-common';
import { persistItemInstanceDifference } from './stories.persistence.items';

export async function insertLocation(
  client: Queryable,
  storyId: string,
  location: Location,
  sortOrder: number,
) {
  await client.query(
    `INSERT INTO locations (id, story_id, name, description, category, image_url, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      location.id,
      storyId,
      location.name,
      location.description,
      location.category ?? '',
      location.imageUrl ?? '',
      sortOrder,
    ],
  );
}

export async function persistLocationDifference(client: Queryable, before: Story, after: Story) {
  await persistEntityRows({
    client,
    storyId: after.id,
    table: 'locations',
    before: before.locations ?? [],
    after: after.locations ?? [],
    insert: (location, sortOrder) => insertLocation(client, after.id, location, sortOrder),
    update: (previous, current, previousSortOrder, sortOrder) =>
      updateLocationDifference({ client, previous, current, previousSortOrder, sortOrder }),
  });
}

async function updateLocationDifference(input: {
  client: Queryable;
  previous: Location;
  current: Location;
  previousSortOrder: number;
  sortOrder: number;
}) {
  const { client, previous, current, previousSortOrder, sortOrder } = input;
  await updateEntityFields(client, 'locations', current.id, [
    { column: 'name', previous: previous.name, current: current.name },
    { column: 'description', previous: previous.description, current: current.description },
    { column: 'category', previous: previous.category ?? '', current: current.category ?? '' },
    { column: 'image_url', previous: previous.imageUrl ?? '', current: current.imageUrl ?? '' },
    { column: 'sort_order', previous: previousSortOrder, current: sortOrder },
  ]);
}

export async function insertCharacter(
  client: Queryable,
  storyId: string,
  character: Character,
  sortOrder: number,
) {
  await client.query(
    `INSERT INTO characters
     (id, story_id, name, description, category, image_url, is_playable, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      character.id,
      storyId,
      character.name,
      character.description,
      character.category ?? '',
      character.imageUrl ?? '',
      character.isPlayable ?? false,
      sortOrder,
    ],
  );
}

export async function insertStatDefinition(
  client: Queryable,
  storyId: string,
  definition: StatDefinition,
  sortOrder: number,
) {
  await client.query(
    `INSERT INTO stat_definitions
     (id, story_id, name, value_type, category, image_url, change_per_hour, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      definition.id,
      storyId,
      definition.name,
      definition.valueType ?? 'number',
      definition.category ?? '',
      definition.imageUrl ?? '',
      definition.changePerHour ?? 0,
      sortOrder,
    ],
  );
}

export async function insertItemDefinition(
  client: Queryable,
  storyId: string,
  definition: ItemDefinition,
  sortOrder: number,
) {
  await client.query(
    `INSERT INTO item_definitions
     (id, story_id, name, description, category, image_url, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      definition.id,
      storyId,
      definition.name,
      definition.description,
      definition.category ?? '',
      definition.imageUrl ?? '',
      sortOrder,
    ],
  );
}

export async function persistStatDefinitionDifference(
  client: Queryable,
  before: Story,
  after: Story,
) {
  await persistEntityRows({
    client,
    storyId: after.id,
    table: 'stat_definitions',
    before: before.statDefinitions ?? [],
    after: after.statDefinitions ?? [],
    insert: (definition, sortOrder) =>
      insertStatDefinition(client, after.id, definition, sortOrder),
    update: (previous, current, previousSortOrder, sortOrder) =>
      updateStatDefinitionDifference({ client, previous, current, previousSortOrder, sortOrder }),
  });
}

async function updateStatDefinitionDifference(input: {
  client: Queryable;
  previous: StatDefinition;
  current: StatDefinition;
  previousSortOrder: number;
  sortOrder: number;
}) {
  const { client, previous, current, previousSortOrder, sortOrder } = input;
  await updateEntityFields(client, 'stat_definitions', current.id, [
    { column: 'name', previous: previous.name, current: current.name },
    {
      column: 'value_type',
      previous: previous.valueType ?? 'number',
      current: current.valueType ?? 'number',
    },
    { column: 'category', previous: previous.category ?? '', current: current.category ?? '' },
    { column: 'image_url', previous: previous.imageUrl ?? '', current: current.imageUrl ?? '' },
    {
      column: 'change_per_hour',
      previous: previous.changePerHour ?? 0,
      current: current.changePerHour ?? 0,
    },
    { column: 'sort_order', previous: previousSortOrder, current: sortOrder },
  ]);
}

export async function persistItemDefinitionDifference(
  client: Queryable,
  before: Story,
  after: Story,
) {
  await persistEntityRows({
    client,
    storyId: after.id,
    table: 'item_definitions',
    before: before.itemDefinitions ?? [],
    after: after.itemDefinitions ?? [],
    insert: (definition, sortOrder) =>
      insertItemDefinition(client, after.id, definition, sortOrder),
    update: (previous, current, previousSortOrder, sortOrder) =>
      updateItemDefinitionDifference({ client, previous, current, previousSortOrder, sortOrder }),
  });
}

async function updateItemDefinitionDifference(input: {
  client: Queryable;
  previous: ItemDefinition;
  current: ItemDefinition;
  previousSortOrder: number;
  sortOrder: number;
}) {
  const { client, previous, current, previousSortOrder, sortOrder } = input;
  await updateEntityFields(client, 'item_definitions', current.id, [
    { column: 'name', previous: previous.name, current: current.name },
    { column: 'description', previous: previous.description, current: current.description },
    { column: 'category', previous: previous.category ?? '', current: current.category ?? '' },
    { column: 'image_url', previous: previous.imageUrl ?? '', current: current.imageUrl ?? '' },
    { column: 'sort_order', previous: previousSortOrder, current: sortOrder },
  ]);
}

export async function persistCharacterDifference(client: Queryable, before: Story, after: Story) {
  const previousPlayableId = (before.characters ?? []).find(
    ({ isPlayable }) => isPlayable === true,
  )?.id;
  const nextPlayableId = (after.characters ?? []).find(({ isPlayable }) => isPlayable === true)?.id;
  if (previousPlayableId !== nextPlayableId && isNonEmptyString(previousPlayableId)) {
    await client.query('UPDATE characters SET is_playable = false WHERE story_id = $1', [after.id]);
  }
  await persistEntityRows({
    client,
    storyId: after.id,
    table: 'characters',
    before: before.characters ?? [],
    after: after.characters ?? [],
    insert: (character, sortOrder) => insertCharacter(client, after.id, character, sortOrder),
    update: (previous, current, previousSortOrder, sortOrder) =>
      updateCharacterDifference({ client, previous, current, previousSortOrder, sortOrder }),
  });
  await persistItemInstanceDifference(client, before, after);
}

async function updateCharacterDifference(input: {
  client: Queryable;
  previous: Character;
  current: Character;
  previousSortOrder: number;
  sortOrder: number;
}) {
  const { client, previous, current, previousSortOrder, sortOrder } = input;
  await updateEntityFields(client, 'characters', current.id, [
    { column: 'name', previous: previous.name, current: current.name },
    { column: 'description', previous: previous.description, current: current.description },
    { column: 'category', previous: previous.category ?? '', current: current.category ?? '' },
    { column: 'image_url', previous: previous.imageUrl ?? '', current: current.imageUrl ?? '' },
    {
      column: 'is_playable',
      previous: previous.isPlayable ?? false,
      current: current.isPlayable ?? false,
    },
    { column: 'sort_order', previous: previousSortOrder, current: sortOrder },
  ]);
}

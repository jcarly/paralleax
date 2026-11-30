import { type Story } from '@paralleax/shared';
import { type Queryable } from './stories.persistence.types';
import { insertJsonRows } from './stories.persistence.json-rows';

export async function persistStatAssignmentDifference(
  client: Queryable,
  before: Story,
  after: Story,
) {
  const statAssignmentsChanged =
    JSON.stringify(storyStatAssignmentState(before)) !==
    JSON.stringify(storyStatAssignmentState(after));
  if (statAssignmentsChanged) {
    await client.query('DELETE FROM interaction_stat_effects WHERE story_id = $1', [after.id]);
    await client.query('DELETE FROM stat_assignments WHERE story_id = $1', [after.id]);
    await insertStatAssignments(client, after);
  }
  return statAssignmentsChanged;
}

function storyStatAssignmentState(story: Story) {
  return [
    { ownerType: 'story', stats: story.stats ?? [] },
    ...(story.characters ?? []).map((character) => ({
      ownerType: 'character',
      ownerId: character.id,
      stats: character.stats ?? [],
    })),
    ...(story.locations ?? []).map((location) => ({
      ownerType: 'location',
      ownerId: location.id,
      stats: location.stats ?? [],
    })),
    ...(story.itemDefinitions ?? []).map((definition) => ({
      ownerType: 'item_definition',
      ownerId: definition.id,
      stats: definition.stats ?? [],
    })),
  ];
}

export async function insertStatAssignments(client: Queryable, story: Story) {
  const assignments = collectStatAssignmentEntries(story);
  await insertJsonRows(
    client,
    `INSERT INTO stat_assignments
     (id, story_id, stat_definition_id, owner_type, character_id, location_id,
      item_definition_id, initial_value, sort_order)
     SELECT id, story_id, stat_definition_id, owner_type, character_id, location_id,
            item_definition_id, initial_value, sort_order
     FROM jsonb_to_recordset($1::jsonb) AS row(
       id text, story_id text, stat_definition_id text, owner_type text,
       character_id text, location_id text, item_definition_id text,
       initial_value jsonb, sort_order integer
     )`,
    assignments.map(
      ({ stat, ownerType, characterId, locationId, itemDefinitionId, sortOrder }) => ({
        id: stat.id,
        story_id: story.id,
        stat_definition_id: stat.statDefinitionId,
        owner_type: ownerType,
        character_id: characterId,
        location_id: locationId,
        item_definition_id: itemDefinitionId,
        initial_value: stat.initialValue,
        sort_order: sortOrder,
      }),
    ),
  );
}

function collectStatAssignmentEntries(story: Story) {
  return [
    ...(story.stats ?? []).map((stat, sortOrder) => ({
      stat,
      ownerType: 'story',
      characterId: null,
      locationId: null,
      itemDefinitionId: null,
      sortOrder,
    })),
    ...(story.characters ?? []).flatMap((character) =>
      (character.stats ?? []).map((stat, sortOrder) => ({
        stat,
        ownerType: 'character',
        characterId: character.id,
        locationId: null,
        itemDefinitionId: null,
        sortOrder,
      })),
    ),
    ...(story.locations ?? []).flatMap((location) =>
      (location.stats ?? []).map((stat, sortOrder) => ({
        stat,
        ownerType: 'location',
        characterId: null,
        locationId: location.id,
        itemDefinitionId: null,
        sortOrder,
      })),
    ),
    ...(story.itemDefinitions ?? []).flatMap((definition) =>
      (definition.stats ?? []).map((stat, sortOrder) => ({
        stat,
        ownerType: 'item_definition',
        characterId: null,
        locationId: null,
        itemDefinitionId: definition.id,
        sortOrder,
      })),
    ),
  ];
}

export async function insertInteractionStatEffects(client: Queryable, story: Story) {
  await insertJsonRows(
    client,
    `INSERT INTO interaction_stat_effects
     (story_id, interaction_id, stat_id, item_id, operation, value, expression, sort_order)
     SELECT story_id, interaction_id, stat_id, item_id, operation, value, expression, sort_order
     FROM jsonb_to_recordset($1::jsonb) AS row(
       story_id text, interaction_id text, stat_id text, item_id text,
       operation text, value jsonb, expression text, sort_order integer
     )`,
    story.interactions.flatMap((interaction) =>
      (interaction.statEffects ?? []).map((effect, sortOrder) => ({
        story_id: story.id,
        interaction_id: interaction.id,
        stat_id: effect.statId,
        item_id: effect.itemId ?? null,
        operation: effect.operation,
        value: effect.value ?? null,
        expression: effect.expression ?? null,
        sort_order: sortOrder,
      })),
    ),
  );
}

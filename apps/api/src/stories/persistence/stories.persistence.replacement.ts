import {
  getTriggerAppearanceProbability,
  getTriggerConditionGroups,
  getTriggerTimerSeconds,
  isNonEmptyString,
  type Interaction,
  type Story,
  type Trigger,
} from '@paralleax/shared';
import { type Queryable } from './stories.persistence.types';
import { insertStatAssignments } from './stories.persistence.stats';
import {
  insertLocation,
  insertStatDefinition,
  insertItemDefinition,
  insertCharacter,
} from './stories.persistence.catalog';
import {
  itemEntries,
  insertItemInstance,
  insertItemRelationship,
} from './stories.persistence.items';
import { insertGraphDecoration } from './stories.persistence.decorations';
import { insertGroup } from './stories.persistence.groups';
import { insertJsonRows } from './stories.persistence.json-rows';

export async function replaceStoryGraph(client: Queryable, story: Story) {
  await clearStoryGraph(client, story.id);
  await insertStoryLocations(client, story);
  await insertStoryStatDefinitions(client, story);
  await insertStoryItemDefinitions(client, story);
  await insertStoryCharacters(client, story);
  await insertAuthoredItems(client, story);
  await insertStoryDecorations(client, story);
  await insertStatAssignments(client, story);
  await insertInteractionGraph(client, story);
  await insertStoryGroups(client, story);
}

async function clearStoryGraph(client: Queryable, storyId: string) {
  await client.query('DELETE FROM story_groups WHERE story_id = $1', [storyId]);
  await client.query('DELETE FROM graph_decorations WHERE story_id = $1', [storyId]);
  await client.query('DELETE FROM interactions WHERE story_id = $1', [storyId]);
  await client.query('DELETE FROM characters WHERE story_id = $1', [storyId]);
  await client.query('DELETE FROM item_definitions WHERE story_id = $1', [storyId]);
  await client.query('DELETE FROM stat_definitions WHERE story_id = $1', [storyId]);
  await client.query('DELETE FROM locations WHERE story_id = $1', [storyId]);
}

async function insertStoryLocations(client: Queryable, story: Story) {
  for (const [index, location] of (story.locations ?? []).entries()) {
    await insertLocation(client, story.id, location, index);
  }
}

async function insertStoryStatDefinitions(client: Queryable, story: Story) {
  for (const [index, definition] of (story.statDefinitions ?? []).entries()) {
    await insertStatDefinition(client, story.id, definition, index);
  }
}

async function insertStoryItemDefinitions(client: Queryable, story: Story) {
  for (const [index, definition] of (story.itemDefinitions ?? []).entries()) {
    await insertItemDefinition(client, story.id, definition, index);
  }
}

async function insertStoryCharacters(client: Queryable, story: Story) {
  for (const [index, character] of (story.characters ?? []).entries()) {
    await insertCharacter(client, story.id, character, index);
  }
}

async function insertAuthoredItems(client: Queryable, story: Story) {
  const authoredItems = itemEntries(story);
  for (const entry of authoredItems) {
    await insertItemInstance(client, story.id, entry);
  }
  for (const { item, sortOrder } of authoredItems) {
    if (isNonEmptyString(item.parentItemId) && item.relationshipType) {
      await insertItemRelationship(client, story.id, item, sortOrder);
    }
  }
}

async function insertStoryDecorations(client: Queryable, story: Story) {
  for (const [index, decoration] of (story.graphDecorations ?? []).entries()) {
    await insertGraphDecoration(client, story.id, decoration, index);
  }
}

async function insertStoryGroups(client: Queryable, story: Story) {
  for (const [index, group] of (story.groups ?? []).entries()) {
    await insertGroup(client, story.id, group, index);
  }
}

async function insertInteractionGraph(client: Queryable, story: Story) {
  await insertInteractionRows(client, story);
  await insertInteractionCharacterRows(client, story);
  await insertInteractionStatEffectRows(client, story);
  await insertInteractionItemEffectRows(client, story);
  const triggers = story.interactions.flatMap((interaction) =>
    interaction.triggers.map((trigger, sortOrder) => ({ interaction, trigger, sortOrder })),
  );
  await insertTriggerRows(client, story, triggers);
  await insertTriggerInputRows(client, story, triggers);
}

async function insertInteractionRows(client: Queryable, story: Story) {
  await insertJsonRows(
    client,
    `INSERT INTO interactions
     (id, story_id, title, body, position_x, position_y, location_id, duration_minutes,
      conditional_text_blocks, sort_order)
     SELECT id, story_id, title, body, position_x, position_y, location_id, duration_minutes,
            conditional_text_blocks, sort_order
     FROM jsonb_to_recordset($1::jsonb) AS row(
       id text, story_id text, title text, body text, position_x double precision,
       position_y double precision, location_id text, duration_minutes integer,
       conditional_text_blocks jsonb, sort_order integer
     )`,
    story.interactions.map((interaction, sortOrder) => ({
      id: interaction.id,
      story_id: story.id,
      title: interaction.title,
      body: interaction.body,
      position_x: interaction.position.x,
      position_y: interaction.position.y,
      location_id: interaction.locationId ?? null,
      duration_minutes: interaction.durationMinutes ?? 0,
      conditional_text_blocks: interaction.conditionalTextBlocks ?? [],
      sort_order: sortOrder,
    })),
  );
}

async function insertInteractionCharacterRows(client: Queryable, story: Story) {
  await insertJsonRows(
    client,
    `INSERT INTO interaction_characters (story_id, interaction_id, character_id, sort_order)
     SELECT story_id, interaction_id, character_id, sort_order
     FROM jsonb_to_recordset($1::jsonb) AS row(
       story_id text, interaction_id text, character_id text, sort_order integer
     )`,
    story.interactions.flatMap((interaction) =>
      (interaction.characterIds ?? []).map((characterId, sortOrder) => ({
        story_id: story.id,
        interaction_id: interaction.id,
        character_id: characterId,
        sort_order: sortOrder,
      })),
    ),
  );
}

async function insertInteractionStatEffectRows(client: Queryable, story: Story) {
  await insertJsonRows(
    client,
    `INSERT INTO interaction_stat_effects
     (story_id, interaction_id, stat_id, item_id, operation, value, expression, sort_order)
     SELECT story_id, interaction_id, stat_id, item_id, operation, value, expression, sort_order
     FROM jsonb_to_recordset($1::jsonb) AS row(
       story_id text, interaction_id text, stat_id text, item_id text, operation text,
       value jsonb, expression text, sort_order integer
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

async function insertInteractionItemEffectRows(client: Queryable, story: Story) {
  await insertJsonRows(
    client,
    `INSERT INTO interaction_item_effects
     (story_id, interaction_id, item_id, item_definition_id, character_id, operation, sort_order)
     SELECT story_id, interaction_id, item_id, item_definition_id, character_id, operation,
            sort_order
     FROM jsonb_to_recordset($1::jsonb) AS row(
       story_id text, interaction_id text, item_id text, item_definition_id text,
       character_id text, operation text, sort_order integer
     )`,
    story.interactions.flatMap((interaction) =>
      (interaction.itemEffects ?? []).map((effect, sortOrder) => ({
        story_id: story.id,
        interaction_id: interaction.id,
        item_id: effect.itemId ?? null,
        item_definition_id: effect.itemDefinitionId ?? null,
        character_id: effect.characterId ?? null,
        operation: effect.operation,
        sort_order: sortOrder,
      })),
    ),
  );
}

type TriggerInsertRow = { interaction: Interaction; trigger: Trigger; sortOrder: number };

async function insertTriggerRows(client: Queryable, story: Story, triggers: TriggerInsertRow[]) {
  await insertJsonRows(
    client,
    `INSERT INTO triggers
     (id, story_id, output_interaction_id, position_x, position_y, condition_groups,
      appearance_probability, timer_seconds, sort_order, probability_key)
     SELECT id, story_id, output_interaction_id, position_x, position_y, condition_groups,
       appearance_probability, timer_seconds, sort_order, probability_key
     FROM jsonb_to_recordset($1::jsonb) AS row(
       id text, story_id text, output_interaction_id text, position_x double precision,
       position_y double precision, condition_groups jsonb, appearance_probability smallint,
       timer_seconds integer, sort_order integer, probability_key text
     )`,
    triggers.map(({ interaction, trigger, sortOrder }) => ({
      id: trigger.id,
      story_id: story.id,
      output_interaction_id: interaction.id,
      position_x: trigger.position?.x ?? null,
      position_y: trigger.position?.y ?? null,
      condition_groups: getTriggerConditionGroups(trigger),
      appearance_probability: getTriggerAppearanceProbability(trigger),
      timer_seconds: getTriggerTimerSeconds(trigger),
      probability_key: trigger.probabilityKey ?? null,
      sort_order: sortOrder,
    })),
  );
}

async function insertTriggerInputRows(
  client: Queryable,
  story: Story,
  triggers: TriggerInsertRow[],
) {
  await insertJsonRows(
    client,
    `INSERT INTO trigger_inputs (story_id, trigger_id, input_interaction_id, sort_order)
     SELECT story_id, trigger_id, input_interaction_id, sort_order
     FROM jsonb_to_recordset($1::jsonb) AS row(
       story_id text, trigger_id text, input_interaction_id text, sort_order integer
     )`,
    triggers.flatMap(({ trigger }) =>
      trigger.inputInteractionIds.map((inputInteractionId, sortOrder) => ({
        story_id: story.id,
        trigger_id: trigger.id,
        input_interaction_id: inputInteractionId,
        sort_order: sortOrder,
      })),
    ),
  );
}

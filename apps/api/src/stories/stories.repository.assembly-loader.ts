import type { Queryable } from './persistence/stories.persistence.types';
import type {
  CharacterItemRow,
  CharacterRow,
  GraphDecorationRow,
  GroupInteractionRow,
  GroupRow,
  InteractionCharacterRow,
  InteractionRow,
  ItemDefinitionRow,
  ItemRelationshipRow,
  LocationRow,
  StatAssignmentRow,
  StatDefinitionRow,
  StoryAssemblyRows,
} from './stories.repository.types';
import type {
  PersistedItemEffectRow,
  PersistedStatEffectRow,
  PersistedTriggerInputRow,
  PersistedTriggerRow,
} from './persistence/story-projections';

export async function loadStoryAssemblyRows(
  queryable: Queryable,
  storyIds: string[],
): Promise<StoryAssemblyRows> {
  return {
    ...(await loadStoryStructureRows(queryable, storyIds)),
    ...(await loadStoryContextRows(queryable, storyIds)),
    ...(await loadStoryInventoryRows(queryable, storyIds)),
    ...(await loadStoryEffectRows(queryable, storyIds)),
    ...(await loadStoryTriggerRows(queryable, storyIds)),
  };
}

async function loadStoryStructureRows(
  queryable: Queryable,
  storyIds: string[],
): Promise<
  Pick<StoryAssemblyRows, 'interactions' | 'graphDecorations' | 'groups' | 'groupInteractions'>
> {
  const interactions = await queryable.query<InteractionRow>(
    `SELECT id, story_id, title, body, position_x, position_y, location_id,
            duration_minutes, conditional_text_blocks, sort_order
       FROM interactions WHERE story_id = ANY($1::text[])
       ORDER BY story_id, sort_order`,
    [storyIds],
  );
  const graphDecorations = await queryable.query<GraphDecorationRow>(
    `SELECT id, story_id, kind, position_x, position_y, width, height,
            text_content, color, font_size, font_family, font_weight, font_style, sort_order
       FROM graph_decorations WHERE story_id = ANY($1::text[])
       ORDER BY story_id, sort_order`,
    [storyIds],
  );
  const groups = await queryable.query<GroupRow>(
    `SELECT id, story_id, title, parent_group_id, sort_order
       FROM story_groups WHERE story_id = ANY($1::text[])
       ORDER BY story_id, sort_order`,
    [storyIds],
  );
  const groupInteractions = await queryable.query<GroupInteractionRow>(
    `SELECT story_id, group_id, interaction_id, sort_order
       FROM story_group_interactions WHERE story_id = ANY($1::text[])
       ORDER BY story_id, group_id, sort_order`,
    [storyIds],
  );
  return {
    interactions: interactions.rows,
    graphDecorations: graphDecorations.rows,
    groups: groups.rows,
    groupInteractions: groupInteractions.rows,
  };
}

async function loadStoryContextRows(
  queryable: Queryable,
  storyIds: string[],
): Promise<
  Pick<
    StoryAssemblyRows,
    | 'locations'
    | 'characters'
    | 'statDefinitions'
    | 'statAssignments'
    | 'itemDefinitions'
    | 'interactionCharacters'
  >
> {
  return {
    ...(await loadStoryPlaceRows(queryable, storyIds)),
    ...(await loadStoryDefinitionRows(queryable, storyIds)),
  };
}

async function loadStoryPlaceRows(
  queryable: Queryable,
  storyIds: string[],
): Promise<Pick<StoryAssemblyRows, 'locations' | 'characters'>> {
  const locations = await queryable.query<LocationRow>(
    `SELECT id, story_id, name, description, category, image_url, sort_order
       FROM locations WHERE story_id = ANY($1::text[])
       ORDER BY story_id, sort_order`,
    [storyIds],
  );
  const characters = await queryable.query<CharacterRow>(
    `SELECT id, story_id, name, description, category, image_url, is_playable, sort_order
       FROM characters WHERE story_id = ANY($1::text[])
       ORDER BY story_id, sort_order`,
    [storyIds],
  );
  return { locations: locations.rows, characters: characters.rows };
}

async function loadStoryDefinitionRows(
  queryable: Queryable,
  storyIds: string[],
): Promise<
  Pick<
    StoryAssemblyRows,
    'statDefinitions' | 'statAssignments' | 'itemDefinitions' | 'interactionCharacters'
  >
> {
  const statDefinitions = await queryable.query<StatDefinitionRow>(
    `SELECT id, story_id, name, value_type, category, image_url,
            change_per_hour, sort_order
       FROM stat_definitions WHERE story_id = ANY($1::text[])
       ORDER BY story_id, sort_order`,
    [storyIds],
  );
  const statAssignments = await queryable.query<StatAssignmentRow>(
    `SELECT id, story_id, stat_definition_id, owner_type, character_id,
            location_id, item_definition_id, initial_value, sort_order
       FROM stat_assignments WHERE story_id = ANY($1::text[])
       ORDER BY story_id, owner_type, sort_order`,
    [storyIds],
  );
  const itemDefinitions = await queryable.query<ItemDefinitionRow>(
    `SELECT id, story_id, name, description, category, image_url, sort_order
       FROM item_definitions WHERE story_id = ANY($1::text[])
       ORDER BY story_id, sort_order`,
    [storyIds],
  );
  const interactionCharacters = await queryable.query<InteractionCharacterRow>(
    `SELECT story_id, interaction_id, character_id, sort_order
       FROM interaction_characters WHERE story_id = ANY($1::text[])
       ORDER BY story_id, interaction_id, sort_order`,
    [storyIds],
  );
  return {
    statDefinitions: statDefinitions.rows,
    statAssignments: statAssignments.rows,
    itemDefinitions: itemDefinitions.rows,
    interactionCharacters: interactionCharacters.rows,
  };
}

async function loadStoryInventoryRows(
  queryable: Queryable,
  storyIds: string[],
): Promise<Pick<StoryAssemblyRows, 'characterItems' | 'itemRelationships'>> {
  const characterItems = await queryable.query<CharacterItemRow>(
    `SELECT id, story_id, owner_character_id AS character_id,
            owner_location_id AS location_id, item_definition_id, sort_order
       FROM item_instances
       WHERE story_id = ANY($1::text[])
       ORDER BY story_id, owner_character_id, owner_location_id, sort_order`,
    [storyIds],
  );
  const itemRelationships = await queryable.query<ItemRelationshipRow>(
    `SELECT story_id, parent_item_id, child_item_id, relationship_type, slot_key, sort_order
       FROM item_instance_relationships WHERE story_id = ANY($1::text[])
       ORDER BY story_id, parent_item_id, sort_order`,
    [storyIds],
  );
  return { characterItems: characterItems.rows, itemRelationships: itemRelationships.rows };
}

async function loadStoryEffectRows(
  queryable: Queryable,
  storyIds: string[],
): Promise<Pick<StoryAssemblyRows, 'statEffects' | 'itemEffects'>> {
  const statEffects = await queryable.query<PersistedStatEffectRow>(
    `SELECT story_id, interaction_id, stat_id, item_id, operation, value, expression, sort_order
       FROM interaction_stat_effects WHERE story_id = ANY($1::text[])
       ORDER BY story_id, interaction_id, sort_order`,
    [storyIds],
  );
  const itemEffects = await queryable.query<PersistedItemEffectRow>(
    `SELECT story_id, interaction_id, item_id, item_definition_id, character_id,
            operation, sort_order
       FROM interaction_item_effects WHERE story_id = ANY($1::text[])
       ORDER BY story_id, interaction_id, sort_order`,
    [storyIds],
  );
  return { statEffects: statEffects.rows, itemEffects: itemEffects.rows };
}

async function loadStoryTriggerRows(
  queryable: Queryable,
  storyIds: string[],
): Promise<Pick<StoryAssemblyRows, 'triggers' | 'inputs'>> {
  const triggers = await queryable.query<PersistedTriggerRow>(
    `SELECT triggers.id, interactions.story_id, triggers.output_interaction_id,
              triggers.position_x, triggers.position_y, triggers.sort_order,
              triggers.condition_groups, triggers.appearance_probability,
              triggers.timer_seconds, triggers.probability_key
       FROM triggers
       JOIN interactions ON interactions.id = triggers.output_interaction_id
       WHERE interactions.story_id = ANY($1::text[])
       ORDER BY interactions.story_id, triggers.output_interaction_id, triggers.sort_order`,
    [storyIds],
  );
  const inputs = await queryable.query<PersistedTriggerInputRow>(
    `SELECT output.story_id, trigger_inputs.trigger_id,
              trigger_inputs.input_interaction_id, trigger_inputs.sort_order
       FROM trigger_inputs
       JOIN triggers ON triggers.id = trigger_inputs.trigger_id
       JOIN interactions output ON output.id = triggers.output_interaction_id
       WHERE output.story_id = ANY($1::text[])
       ORDER BY output.story_id, trigger_inputs.trigger_id, trigger_inputs.sort_order`,
    [storyIds],
  );
  return { triggers: triggers.rows, inputs: inputs.rows };
}

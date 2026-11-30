import {
  isNonEmptyString,
  type StoryEditorInteractionContentPage,
  type StoryEditorTriggerContentPage,
} from '@paralleax/shared';
import type { Queryable } from './stories.persistence.types';
import {
  groupBy,
  pageQueryParameters,
  hasPageLookahead,
  pageRows,
} from './story-editor.persistence.helpers';
import type {
  ReadPageOptions,
  InteractionContentRow,
  InteractionCharacterRow,
  StatEffectRow,
  ItemEffectRow,
  TriggerContentRow,
} from './story-editor.persistence.rows';

export async function readStoryEditorInteractionContentPage(
  queryable: Queryable,
  options: ReadPageOptions,
): Promise<StoryEditorInteractionContentPage> {
  const { revision, page, pageSize } = options;
  const interactions = await readInteractionContentRows(queryable, options);
  const interactionRows = pageRows(interactions, pageSize);
  const interactionIds = interactionRows.map(({ id }) => id);
  const relations = await readInteractionContentRelations(queryable, interactionIds);
  const charactersByInteraction = groupBy(
    relations.characters,
    ({ interaction_id }) => interaction_id,
  );
  const statEffectsByInteraction = groupBy(
    relations.statEffects,
    ({ interaction_id }) => interaction_id,
  );
  const itemEffectsByInteraction = groupBy(
    relations.itemEffects,
    ({ interaction_id }) => interaction_id,
  );
  return {
    revision,
    page,
    pageSize,
    hasMore: hasPageLookahead(interactions, pageSize),
    interactions: interactionRows.map((row) =>
      mapInteractionContentRow(
        row,
        charactersByInteraction,
        statEffectsByInteraction,
        itemEffectsByInteraction,
      ),
    ),
  };
}

async function readInteractionContentRows(queryable: Queryable, options: ReadPageOptions) {
  const { storyId, page, pageSize } = options;
  return (
    await queryable.query<InteractionContentRow>(
      `SELECT id, body, duration_minutes, conditional_text_blocks, sort_order
       FROM interactions WHERE story_id = $1
       ORDER BY sort_order, id LIMIT $2 OFFSET $3`,
      pageQueryParameters(storyId, pageSize, (page - 1) * pageSize),
    )
  ).rows;
}

async function readInteractionContentRelations(queryable: Queryable, interactionIds: string[]) {
  if (interactionIds.length === 0) {
    return {
      characters: [] as InteractionCharacterRow[],
      statEffects: [] as StatEffectRow[],
      itemEffects: [] as ItemEffectRow[],
    };
  }
  const [characters, statEffects, itemEffects] = await Promise.all([
    queryable.query<InteractionCharacterRow>(
      `SELECT interaction_id, character_id, sort_order
       FROM interaction_characters WHERE interaction_id = ANY($1::text[])
       ORDER BY interaction_id, sort_order`,
      [interactionIds],
    ),
    queryable.query<StatEffectRow>(
      `SELECT interaction_id, stat_id, item_id, operation, value, expression, sort_order
       FROM interaction_stat_effects WHERE interaction_id = ANY($1::text[])
       ORDER BY interaction_id, sort_order`,
      [interactionIds],
    ),
    queryable.query<ItemEffectRow>(
      `SELECT interaction_id, item_id, item_definition_id, character_id,
              operation, sort_order
       FROM interaction_item_effects WHERE interaction_id = ANY($1::text[])
       ORDER BY interaction_id, sort_order`,
      [interactionIds],
    ),
  ]);
  return {
    characters: characters.rows,
    statEffects: statEffects.rows,
    itemEffects: itemEffects.rows,
  };
}

function mapInteractionContentRow(
  row: InteractionContentRow,
  charactersByInteraction: Map<string, InteractionCharacterRow[]>,
  statEffectsByInteraction: Map<string, StatEffectRow[]>,
  itemEffectsByInteraction: Map<string, ItemEffectRow[]>,
) {
  return {
    interactionId: row.id,
    body: row.body,
    durationMinutes: row.duration_minutes,
    conditionalTextBlocks: row.conditional_text_blocks,
    characterIds: (charactersByInteraction.get(row.id) ?? []).map(
      ({ character_id }) => character_id,
    ),
    statEffects: (statEffectsByInteraction.get(row.id) ?? []).map(mapStatEffectRow),
    itemEffects: (itemEffectsByInteraction.get(row.id) ?? []).map((effect) => ({
      ...(isNonEmptyString(effect.item_id) ? { itemId: effect.item_id } : {}),
      ...(isNonEmptyString(effect.item_definition_id)
        ? { itemDefinitionId: effect.item_definition_id }
        : {}),
      ...(isNonEmptyString(effect.character_id) ? { characterId: effect.character_id } : {}),
      operation: effect.operation,
    })),
  };
}

function mapStatEffectRow(effect: StatEffectRow) {
  const target = {
    statId: effect.stat_id,
    ...(isNonEmptyString(effect.item_id) ? { itemId: effect.item_id } : {}),
    operation: effect.operation,
  };
  if (typeof effect.expression === 'string') {
    return { ...target, expression: effect.expression };
  }
  if (effect.value === null) {
    throw new Error('Literal stat effect is missing its value');
  }
  return { ...target, value: effect.value };
}

export async function readStoryEditorTriggerContentPage(
  queryable: Queryable,
  options: ReadPageOptions,
): Promise<StoryEditorTriggerContentPage> {
  const { storyId, revision, page, pageSize } = options;
  const offset = (page - 1) * pageSize;
  const result = await queryable.query<TriggerContentRow>(
    `SELECT triggers.id, triggers.condition_groups, triggers.appearance_probability,
            triggers.timer_seconds, triggers.probability_key,
            interactions.sort_order AS interaction_sort_order,
            triggers.sort_order
       FROM triggers
       JOIN interactions ON interactions.id = triggers.output_interaction_id
       WHERE interactions.story_id = $1
       ORDER BY interactions.sort_order, triggers.sort_order, triggers.id
       LIMIT $2 OFFSET $3`,
    pageQueryParameters(storyId, pageSize, offset),
  );
  const triggers = pageRows(result.rows, pageSize);
  return {
    revision,
    page,
    pageSize,
    hasMore: hasPageLookahead(result.rows, pageSize),
    triggers: triggers.map((row) => ({
      triggerId: row.id,
      ...(typeof row.probability_key === 'string' ? { probabilityKey: row.probability_key } : {}),
      conditionGroups: row.condition_groups,
      appearanceProbability: row.appearance_probability,
      timerSeconds: row.timer_seconds,
    })),
  };
}

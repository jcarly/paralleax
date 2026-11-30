import { type Interaction, type Story } from "@paralleax/shared";
import { type Queryable } from "./stories.persistence.types";
import { persistTriggerDifference } from "./stories.persistence.trigger-difference";
import { insertTrigger } from "./stories.persistence.triggers";
import { addChange } from "./stories.persistence.fields";

export async function persistInteractionDifferences(
  client: Queryable,
  before: Story,
  after: Story,
  statAssignmentsChanged: boolean,
) {
  const beforeInteractions = new Map(before.interactions.map((item) => [item.id, item]));
  const beforeInteractionIndexes = new Map(before.interactions.map(({ id }, index) => [id, index]));
  const afterInteractions = new Map(after.interactions.map((item) => [item.id, item]));
  await deleteRemovedInteractions(client, before.interactions, after.id, afterInteractions);
  for (const [index, interaction] of after.interactions.entries()) {
    await persistInteractionRow({
      client,
      afterStoryId: after.id,
      interaction,
      index,
      previous: beforeInteractions.get(interaction.id),
      previousIndex: beforeInteractionIndexes.get(interaction.id) ?? -1,
      statAssignmentsChanged,
    });
  }
}

async function deleteRemovedInteractions(
  client: Queryable,
  before: Interaction[],
  afterStoryId: string,
  afterInteractions: Map<string, Interaction>,
) {
  for (const interaction of before) {
    if (!afterInteractions.has(interaction.id)) {
      await client.query('DELETE FROM interactions WHERE id = $1 AND story_id = $2', [
        interaction.id,
        afterStoryId,
      ]);
    }
  }
}

type PersistInteractionRowInput = {
  client: Queryable;
  afterStoryId: string;
  interaction: Interaction;
  index: number;
  previous: Interaction | undefined;
  previousIndex: number;
  statAssignmentsChanged: boolean;
};

async function persistInteractionRow(input: PersistInteractionRowInput) {
  if (!input.previous) {
    await insertNewInteraction(input);
    return;
  }
  const previous = input.previous;
  await updateInteractionDifference({
    client: input.client,
    before: previous,
    after: input.interaction,
    beforeSortOrder: input.previousIndex,
    sortOrder: input.index,
  });
  await persistInteractionRelations({ ...input, previous });
  await persistTriggerDifference(input.client, input.afterStoryId, previous, input.interaction);
}

async function insertNewInteraction(input: PersistInteractionRowInput) {
  const { client, afterStoryId, interaction, index, statAssignmentsChanged } = input;
  await insertInteraction(client, afterStoryId, interaction, index);
  await replaceInteractionCharacters(client, afterStoryId, interaction);
  if (!statAssignmentsChanged) {
    await replaceInteractionStatEffects(client, afterStoryId, interaction);
  }
  await replaceInteractionItemEffects(client, afterStoryId, interaction);
  for (const [triggerIndex, trigger] of interaction.triggers.entries()) {
    await insertTrigger(client, afterStoryId, interaction.id, trigger, triggerIndex);
  }
}

async function persistInteractionRelations(
  input: Omit<PersistInteractionRowInput, 'previous'> & { previous: Interaction },
) {
  const { client, afterStoryId, previous, interaction, statAssignmentsChanged } = input;
  if (interactionCharactersChanged(previous, interaction)) {
    await replaceInteractionCharacters(client, afterStoryId, interaction);
  }
  if (!statAssignmentsChanged && interactionStatEffectsChanged(previous, interaction)) {
    await replaceInteractionStatEffects(client, afterStoryId, interaction);
  }
  if (interactionItemEffectsChanged(previous, interaction)) {
    await replaceInteractionItemEffects(client, afterStoryId, interaction);
  }
}

function interactionCharactersChanged(previous: Interaction, current: Interaction) {
  return JSON.stringify(previous.characterIds ?? []) !== JSON.stringify(current.characterIds ?? []);
}

function interactionStatEffectsChanged(previous: Interaction, current: Interaction) {
  return JSON.stringify(previous.statEffects ?? []) !== JSON.stringify(current.statEffects ?? []);
}

function interactionItemEffectsChanged(previous: Interaction, current: Interaction) {
  return JSON.stringify(previous.itemEffects ?? []) !== JSON.stringify(current.itemEffects ?? []);
}

async function replaceInteractionCharacters(
  client: Queryable,
  storyId: string,
  interaction: Interaction,
) {
  await client.query('DELETE FROM interaction_characters WHERE interaction_id = $1', [
    interaction.id,
  ]);
  for (const [index, characterId] of (interaction.characterIds ?? []).entries()) {
    await client.query(
      `INSERT INTO interaction_characters
       (story_id, interaction_id, character_id, sort_order)
       VALUES ($1, $2, $3, $4)`,
      [storyId, interaction.id, characterId, index],
    );
  }
}

async function replaceInteractionStatEffects(
  client: Queryable,
  storyId: string,
  interaction: Interaction,
) {
  await client.query('DELETE FROM interaction_stat_effects WHERE interaction_id = $1', [
    interaction.id,
  ]);
  for (const [index, effect] of (interaction.statEffects ?? []).entries()) {
    await client.query(
      `INSERT INTO interaction_stat_effects
       (story_id, interaction_id, stat_id, item_id, operation, value, expression, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        storyId,
        interaction.id,
        effect.statId,
        effect.itemId ?? null,
        effect.operation,
        effect.value === undefined ? null : JSON.stringify(effect.value),
        effect.expression ?? null,
        index,
      ],
    );
  }
}

async function replaceInteractionItemEffects(
  client: Queryable,
  storyId: string,
  interaction: Interaction,
) {
  await client.query('DELETE FROM interaction_item_effects WHERE interaction_id = $1', [
    interaction.id,
  ]);
  for (const [index, effect] of (interaction.itemEffects ?? []).entries()) {
    await client.query(
      `INSERT INTO interaction_item_effects
       (story_id, interaction_id, item_id, item_definition_id, character_id, operation, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        storyId,
        interaction.id,
        effect.itemId ?? null,
        effect.itemDefinitionId ?? null,
        effect.characterId ?? null,
        effect.operation,
        index,
      ],
    );
  }
}

async function insertInteraction(
  client: Queryable,
  storyId: string,
  interaction: Interaction,
  sortOrder: number,
) {
  await client.query(
    `INSERT INTO interactions
     (id, story_id, title, body, position_x, position_y, location_id, duration_minutes,
      conditional_text_blocks, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      interaction.id,
      storyId,
      interaction.title,
      interaction.body,
      interaction.position.x,
      interaction.position.y,
      interaction.locationId ?? null,
      interaction.durationMinutes ?? 0,
      JSON.stringify(interaction.conditionalTextBlocks ?? []),
      sortOrder,
    ],
  );
}

async function updateInteractionDifference({
  client,
  before,
  after,
  beforeSortOrder,
  sortOrder,
}: {
  client: Queryable;
  before: Interaction;
  after: Interaction;
  beforeSortOrder: number;
  sortOrder: number;
}) {
  const changes: string[] = [];
  const values: unknown[] = [after.id];
  addChange(changes, values, 'title', before.title, after.title);
  addChange(changes, values, 'body', before.body, after.body);
  addChange(changes, values, 'location_id', before.locationId ?? null, after.locationId ?? null);
  addChange(
    changes,
    values,
    'duration_minutes',
    before.durationMinutes ?? 0,
    after.durationMinutes ?? 0,
  );
  addChange(
    changes,
    values,
    'conditional_text_blocks',
    JSON.stringify(before.conditionalTextBlocks ?? []),
    JSON.stringify(after.conditionalTextBlocks ?? []),
  );
  addChange(changes, values, 'sort_order', beforeSortOrder, sortOrder);
  if (changes.length > 0) {
    await client.query(`UPDATE interactions SET ${changes.join(', ')} WHERE id = $1`, values);
  }
}

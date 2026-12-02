import { type StoryEditorInteractionPage, type StoryEditorTriggerPage } from '@paralleax/shared';
import { projectInteractionLocationId } from './story-projections';
import type { Queryable } from './stories.persistence.types';
import {
  groupBy,
  pageQueryParameters,
  hasPageLookahead,
  pageRows,
} from './story-editor.persistence.helpers';
import type {
  ReadPageOptions,
  InteractionSummaryRow,
  TriggerStructureRow,
  TriggerInputRow,
} from './story-editor.persistence.rows';

export async function readStoryEditorInteractionPage(
  queryable: Queryable,
  options: ReadPageOptions,
): Promise<StoryEditorInteractionPage> {
  const { storyId, revision, page, pageSize } = options;
  const offset = (page - 1) * pageSize;
  const result = await queryable.query<InteractionSummaryRow>(
    `SELECT id, title, position_x, position_y, location_id, sort_order
       FROM interactions WHERE story_id = $1
       ORDER BY sort_order, id LIMIT $2 OFFSET $3`,
    pageQueryParameters(storyId, pageSize, offset),
  );
  const interactions = pageRows(result.rows, pageSize);
  return {
    revision,
    page,
    pageSize,
    hasMore: hasPageLookahead(result.rows, pageSize),
    interactions: interactions.map((row) => ({
      id: row.id,
      title: row.title,
      position: { x: row.position_x, y: row.position_y },
      ...projectInteractionLocationId(row.location_id),
    })),
  };
}

export async function readStoryEditorTriggerPage(
  queryable: Queryable,
  options: ReadPageOptions,
): Promise<StoryEditorTriggerPage> {
  const { storyId, revision, page, pageSize } = options;
  const offset = (page - 1) * pageSize;
  const triggers = await queryable.query<TriggerStructureRow>(
    `SELECT triggers.id, triggers.output_interaction_id, triggers.position_x,
            triggers.position_y, interactions.sort_order AS interaction_sort_order,
            triggers.sort_order
       FROM triggers
       JOIN interactions ON interactions.id = triggers.output_interaction_id
       WHERE interactions.story_id = $1
       ORDER BY interactions.sort_order, triggers.sort_order, triggers.id
       LIMIT $2 OFFSET $3`,
    pageQueryParameters(storyId, pageSize, offset),
  );
  const triggerRows = pageRows(triggers.rows, pageSize);
  const triggerIds = triggerRows.map(({ id }) => id);
  const inputs = triggerIds.length
    ? await queryable.query<TriggerInputRow>(
        `SELECT trigger_id, input_interaction_id, sort_order
           FROM trigger_inputs WHERE trigger_id = ANY($1::text[])
           ORDER BY trigger_id, sort_order`,
        [triggerIds],
      )
    : { rows: [] as TriggerInputRow[] };
  const inputsByTrigger = groupBy(inputs.rows, ({ trigger_id }) => trigger_id);
  return {
    revision,
    page,
    pageSize,
    hasMore: hasPageLookahead(triggers.rows, pageSize),
    triggers: triggerRows.map((row) => ({
      id: row.id,
      outputInteractionId: row.output_interaction_id,
      inputInteractionIds: (inputsByTrigger.get(row.id) ?? []).map(
        ({ input_interaction_id }) => input_interaction_id,
      ),
      ...(typeof row.position_x === 'number' && typeof row.position_y === 'number'
        ? { position: { x: row.position_x, y: row.position_y } }
        : {}),
    })),
  };
}

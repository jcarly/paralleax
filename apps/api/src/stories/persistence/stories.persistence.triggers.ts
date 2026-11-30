import {
  getTriggerAppearanceProbability,
  getTriggerConditionGroups,
  getTriggerTimerSeconds,
  type Trigger,
} from '@paralleax/shared';
import type { Queryable } from './stories.persistence.types';

type InsertTriggerArgs = [
  client: Queryable,
  storyId: string,
  outputInteractionId: string,
  trigger: Trigger,
  sortOrder: number,
];

export async function insertTrigger(
  ...[client, storyId, outputInteractionId, trigger, sortOrder]: InsertTriggerArgs
) {
  await client.query(
    `INSERT INTO triggers
     (id, story_id, output_interaction_id, position_x, position_y, condition_groups,
      appearance_probability, timer_seconds, sort_order, probability_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      trigger.id,
      storyId,
      outputInteractionId,
      trigger.position?.x ?? null,
      trigger.position?.y ?? null,
      JSON.stringify(getTriggerConditionGroups(trigger)),
      getTriggerAppearanceProbability(trigger),
      getTriggerTimerSeconds(trigger),
      sortOrder,
      trigger.probabilityKey ?? null,
    ],
  );
  await replaceTriggerInputs(client, storyId, trigger);
}

export async function replaceTriggerInputs(client: Queryable, storyId: string, trigger: Trigger) {
  await client.query('DELETE FROM trigger_inputs WHERE trigger_id = $1', [trigger.id]);
  for (const [index, inputId] of trigger.inputInteractionIds.entries()) {
    await client.query(
      `INSERT INTO trigger_inputs (story_id, trigger_id, input_interaction_id, sort_order)
       VALUES ($1, $2, $3, $4)`,
      [storyId, trigger.id, inputId, index],
    );
  }
}

import {
  getTriggerAppearanceProbability,
  getTriggerConditionGroups,
  getTriggerTimerSeconds,
  type Interaction,
  type Trigger,
} from '@paralleax/shared';
import { type Queryable } from './stories.persistence.types';
import { insertTrigger, replaceTriggerInputs } from './stories.persistence.triggers';

export async function persistTriggerDifference(
  client: Queryable,
  storyId: string,
  beforeInteraction: Interaction,
  afterInteraction: Interaction,
) {
  const beforeTriggers = new Map(beforeInteraction.triggers.map((item) => [item.id, item]));
  const afterTriggers = new Map(afterInteraction.triggers.map((item) => [item.id, item]));
  await deleteRemovedTriggers(client, beforeInteraction.triggers, afterTriggers);
  for (const [index, trigger] of afterInteraction.triggers.entries()) {
    await persistTriggerRow({
      client,
      storyId,
      beforeInteraction,
      trigger,
      sortOrder: index,
      previous: beforeTriggers.get(trigger.id),
    });
  }
}

async function deleteRemovedTriggers(
  client: Queryable,
  beforeTriggers: Trigger[],
  afterTriggers: Map<string, Trigger>,
) {
  for (const trigger of beforeTriggers) {
    if (!afterTriggers.has(trigger.id)) {
      await client.query('DELETE FROM triggers WHERE id = $1', [trigger.id]);
    }
  }
}

async function persistTriggerRow({
  client,
  storyId,
  beforeInteraction,
  trigger,
  sortOrder,
  previous,
}: {
  client: Queryable;
  storyId: string;
  beforeInteraction: Interaction;
  trigger: Trigger;
  sortOrder: number;
  previous: Trigger | undefined;
}) {
  if (!previous) {
    await insertTrigger(client, storyId, beforeInteraction.id, trigger, sortOrder);
    return;
  }
  const previousSortOrder = beforeInteraction.triggers.findIndex(({ id }) => id === trigger.id);
  if (previousSortOrder !== sortOrder) {
    await client.query('UPDATE triggers SET sort_order = $2 WHERE id = $1', [
      trigger.id,
      sortOrder,
    ]);
  }
  await persistTriggerFields(client, storyId, previous, trigger);
}

async function persistTriggerFields(
  client: Queryable,
  storyId: string,
  previous: Trigger,
  trigger: Trigger,
) {
  if (triggerRulesChanged(previous, trigger)) {
    await client.query(
      `UPDATE triggers
       SET condition_groups = $2, appearance_probability = $3, timer_seconds = $4,
           probability_key = $5
       WHERE id = $1`,
      [
        trigger.id,
        JSON.stringify(getTriggerConditionGroups(trigger)),
        getTriggerAppearanceProbability(trigger),
        getTriggerTimerSeconds(trigger),
        trigger.probabilityKey ?? null,
      ],
    );
  }
  if (triggerInputsChanged(previous, trigger)) {
    await replaceTriggerInputs(client, storyId, trigger);
  }
}

function triggerRulesChanged(previous: Trigger, current: Trigger) {
  return (
    JSON.stringify(getTriggerConditionGroups(previous)) !==
      JSON.stringify(getTriggerConditionGroups(current)) ||
    getTriggerAppearanceProbability(previous) !== getTriggerAppearanceProbability(current) ||
    getTriggerTimerSeconds(previous) !== getTriggerTimerSeconds(current) ||
    previous.probabilityKey !== current.probabilityKey
  );
}

function triggerInputsChanged(previous: Trigger, current: Trigger) {
  return (
    JSON.stringify(previous.inputInteractionIds) !== JSON.stringify(current.inputInteractionIds)
  );
}

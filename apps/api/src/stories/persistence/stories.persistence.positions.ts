import { type Interaction, type Story, type Trigger } from '@paralleax/shared';
import { type Queryable } from './stories.persistence.types';

export async function persistGraphPositionDifference(
  client: Queryable,
  before: Story,
  after: Story,
) {
  const { interactionRows, triggerRows } = collectGraphPositionRows(before, after);
  await updateInteractionPositions(client, after.id, interactionRows);
  await updateTriggerPositions(client, after.id, triggerRows);
}

function collectGraphPositionRows(before: Story, after: Story) {
  const beforeInteractions = new Map(
    before.interactions.map((interaction) => [interaction.id, interaction]),
  );
  const interactionRows: object[] = [];
  const triggerRows: object[] = [];

  for (const interaction of after.interactions) {
    const previous = beforeInteractions.get(interaction.id);
    if (!previous) {
      continue;
    }
    if (
      previous.position.x !== interaction.position.x ||
      previous.position.y !== interaction.position.y
    ) {
      interactionRows.push({
        id: interaction.id,
        position_x: interaction.position.x,
        position_y: interaction.position.y,
      });
    }
    triggerRows.push(...collectTriggerPositionRows(previous, interaction));
  }
  return { interactionRows, triggerRows };
}

function collectTriggerPositionRows(previous: Interaction, interaction: Interaction) {
  const beforeTriggers = new Map(previous.triggers.map((trigger) => [trigger.id, trigger]));
  const rows: object[] = [];
  for (const trigger of interaction.triggers) {
    const previousTrigger = beforeTriggers.get(trigger.id);
    if (triggerPositionChanged(previousTrigger, trigger)) {
      rows.push({
        id: trigger.id,
        position_x: trigger.position?.x ?? null,
        position_y: trigger.position?.y ?? null,
      });
    }
  }
  return rows;
}

function triggerPositionChanged(previous: Trigger | undefined, current: Trigger) {
  return (
    previous !== undefined &&
    (previous.position?.x !== current.position?.x || previous.position?.y !== current.position?.y)
  );
}

async function updateInteractionPositions(client: Queryable, storyId: string, rows: object[]) {
  if (rows.length > 0) {
    await client.query(
      `UPDATE interactions AS target
       SET position_x = row.position_x, position_y = row.position_y
       FROM jsonb_to_recordset($1::jsonb) AS row(
         id text, position_x double precision, position_y double precision
       )
       WHERE target.id = row.id AND target.story_id = $2`,
      [JSON.stringify(rows), storyId],
    );
  }
}

async function updateTriggerPositions(client: Queryable, storyId: string, rows: object[]) {
  if (rows.length > 0) {
    await client.query(
      `UPDATE triggers AS target
       SET position_x = row.position_x, position_y = row.position_y
       FROM jsonb_to_recordset($1::jsonb) AS row(
         id text, position_x double precision, position_y double precision
       )
       WHERE target.id = row.id AND target.story_id = $2`,
      [JSON.stringify(rows), storyId],
    );
  }
}

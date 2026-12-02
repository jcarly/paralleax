import { type Group, type Story } from '@paralleax/shared';
import { type Queryable } from './stories.persistence.types';
import { insertJsonRows } from './stories.persistence.json-rows';

export async function insertGroup(
  client: Queryable,
  storyId: string,
  group: Group,
  sortOrder: number,
) {
  await client.query(
    `INSERT INTO story_groups (id, story_id, title, sort_order, parent_group_id)
     VALUES ($1, $2, $3, $4, $5)`,
    [group.id, storyId, group.title, sortOrder, group.parentGroupId ?? null],
  );
  await replaceGroupInteractions(client, storyId, group);
}

async function replaceGroupInteractions(client: Queryable, storyId: string, group: Group) {
  await client.query('DELETE FROM story_group_interactions WHERE group_id = $1 AND story_id = $2', [
    group.id,
    storyId,
  ]);
  await insertJsonRows(
    client,
    `INSERT INTO story_group_interactions (story_id, group_id, interaction_id, sort_order)
     SELECT story_id, group_id, interaction_id, sort_order
     FROM jsonb_to_recordset($1::jsonb) AS row(
       story_id text, group_id text, interaction_id text, sort_order integer
     )`,
    group.interactionIds.map((interactionId, sortOrder) => ({
      story_id: storyId,
      group_id: group.id,
      interaction_id: interactionId,
      sort_order: sortOrder,
    })),
  );
}

export async function persistGroupDifference(client: Queryable, before: Story, after: Story) {
  const beforeGroups = new Map((before.groups ?? []).map((group) => [group.id, group]));
  const afterGroups = new Map((after.groups ?? []).map((group) => [group.id, group]));
  await deleteRemovedGroups(client, before.groups ?? [], after.id, afterGroups);
  for (const [sortOrder, group] of (after.groups ?? []).entries()) {
    await persistGroupRow({
      client,
      storyId: after.id,
      group,
      sortOrder,
      previous: beforeGroups.get(group.id),
      beforeGroups: before.groups ?? [],
    });
  }
}

async function deleteRemovedGroups(
  client: Queryable,
  beforeGroups: Group[],
  storyId: string,
  afterGroups: Map<string, Group>,
) {
  for (const group of beforeGroups) {
    if (!afterGroups.has(group.id)) {
      await client.query('DELETE FROM story_groups WHERE id = $1 AND story_id = $2', [
        group.id,
        storyId,
      ]);
    }
  }
}

async function persistGroupRow({
  client,
  storyId,
  group,
  sortOrder,
  previous,
  beforeGroups,
}: {
  client: Queryable;
  storyId: string;
  group: Group;
  sortOrder: number;
  previous: Group | undefined;
  beforeGroups: Group[];
}) {
  if (!previous) {
    await insertGroup(client, storyId, group, sortOrder);
    return;
  }

  if (
    previous.title !== group.title ||
    previous.parentGroupId !== group.parentGroupId ||
    beforeGroups.indexOf(previous) !== sortOrder
  ) {
    await client.query(
      'UPDATE story_groups SET title = $1, sort_order = $2, parent_group_id = $5 WHERE id = $3 AND story_id = $4',
      [group.title, sortOrder, group.id, storyId, group.parentGroupId ?? null],
    );
  }
  if (JSON.stringify(previous.interactionIds) !== JSON.stringify(group.interactionIds)) {
    await replaceGroupInteractions(client, storyId, group);
  }
}

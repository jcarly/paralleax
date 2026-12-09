import { moveStoryGroup, setStoryGroupInteractions, type Story } from '@paralleax/shared';
import { createPostgresTestHarness } from './stories.postgres.test-harness';
import { persistedStory } from './stories.postgres.test-fixtures';
import { StoriesRepository } from './stories.repository';
const harness = createPostgresTestHarness();
const { ownerId, pool, database, repository, storyIds } = harness;
harness.registerSuite('StoriesRepository PostgreSQL group persistence', () => {
  it(
    'round trips nested groups, promotes children and preserves same-Story parent constraints',
    runNestedGroupMoves,
  );
  it(
    'persists moved sibling order through the existing sort_order column and editor reload',
    runSiblingGroupOrder,
  );
});

async function runNestedGroupMoves() {
  const story = persistedStory(storyIds);
  // Children can precede parents in the persisted authoring order.
  story.groups = [
    {
      id: 'child-group',
      title: 'Child',
      parentGroupId: 'parent-group',
      interactionIds: ['interaction-1'],
    },
    { id: 'parent-group', title: 'Parent', interactionIds: ['interaction-2'] },
  ];
  await repository.save(story, ownerId);
  const freshRepository = new StoriesRepository(database);
  await expectSavedNestedGroups(freshRepository, story);
  await expectDuplicateGroupInteraction(story.id);
  // The destination precedes the source; checks must wait until transaction commit.
  await repository.mutate(story.id, moveChildGroupInteractions, ownerId);
  await expectChildGroupInteractions(freshRepository, story.id);
  await repository.mutate(story.id, promoteChildGroup, ownerId);
  await expectPromotedChildGroup(freshRepository, story.id);
  await expectForeignParentConstraint();
  const loaded = await freshRepository.find(story.id, ownerId);
  expect(loaded?.interactions).toHaveLength(2);
}

async function expectSavedNestedGroups(freshRepository: StoriesRepository, story: Story) {
  expect((await freshRepository.find(story.id, ownerId))?.groups).toEqual(story.groups);
  expect((await freshRepository.findEditorContextPage(story.id, ownerId, 1, 100))?.groups).toEqual(
    story.groups,
  );
}

async function expectDuplicateGroupInteraction(storyId: string) {
  await expect(
    pool.query(
      `INSERT INTO story_group_interactions
       (story_id, group_id, interaction_id, sort_order)
       VALUES ($1, 'child-group', 'interaction-2', 1)`,
      [storyId],
    ),
  ).rejects.toMatchObject({ code: '23505' });
}

function moveChildGroupInteractions(current: Story): Story {
  return setStoryGroupInteractions(current, 'child-group', ['interaction-1', 'interaction-2']);
}

function promoteChildGroup(current: Story): Story {
  const firstGroup = current.groups?.[0];
  if (!firstGroup) {
    throw new Error('Expected a child group to promote');
  }
  return {
    ...current,
    groups: [{ ...firstGroup, title: 'Moved', parentGroupId: undefined }],
  };
}

async function expectChildGroupInteractions(freshRepository: StoriesRepository, storyId: string) {
  expect(
    (await freshRepository.find(storyId, ownerId))?.groups?.map(
      ({ interactionIds }) => interactionIds,
    ),
  ).toEqual([['interaction-1', 'interaction-2'], []]);
}

async function expectPromotedChildGroup(freshRepository: StoriesRepository, storyId: string) {
  expect((await freshRepository.find(storyId, ownerId))?.groups).toEqual([
    { id: 'child-group', title: 'Moved', interactionIds: ['interaction-1', 'interaction-2'] },
  ]);
}

async function expectForeignParentConstraint() {
  await expect(
    pool.query('UPDATE story_groups SET parent_group_id = $1 WHERE id = $2', [
      'foreign-group',
      'child-group',
    ]),
  ).rejects.toMatchObject({ code: '23503' });
}

async function runSiblingGroupOrder() {
  const story = persistedStory(storyIds);
  story.groups = [
    { id: 'first', title: 'First', interactionIds: ['interaction-1'] },
    { id: 'second', title: 'Second', interactionIds: ['interaction-2'] },
    { id: 'child', title: 'Child', interactionIds: [], parentGroupId: 'first' },
  ];
  await repository.save(story, ownerId);
  await repository.mutate(story.id, moveSecondIntoChild, ownerId, 'group.updated');
  const fresh = new StoriesRepository(database);
  const loaded = await fresh.find(story.id, ownerId);
  await expectSecondGroupNested(fresh, story.id, loaded, story);
  await repository.mutate(story.id, moveSecondToRoot, ownerId, 'group.updated');
  await expectSecondGroupAtRoot(fresh, story.id);
  await expectGroupMoveUndoRedo(fresh, story.id, loaded);
}

function moveSecondIntoChild(current: Story): Story {
  const moved = moveStoryGroup(current, 'second', 'first', 'child');
  return { ...moved, revision: (current.revision ?? 1) + 1 };
}

function moveSecondToRoot(current: Story): Story {
  const moved = moveStoryGroup(current, 'second', null, 'first');
  return { ...moved, revision: (current.revision ?? 1) + 1 };
}

async function expectSecondGroupNested(
  fresh: StoriesRepository,
  storyId: string,
  loaded: Story | undefined,
  story: Story,
) {
  expect(loaded?.groups?.map(({ id }) => id)).toEqual(['first', 'second', 'child']);
  expect(loaded?.groups?.[1].parentGroupId).toBe('first');
  expect((await fresh.findEditorContextPage(storyId, ownerId, 1, 100))?.groups).toEqual(
    loaded?.groups,
  );
  expect(loaded?.interactions.map(({ position }) => position)).toEqual(
    story.interactions.map(({ position }) => position),
  );
}

async function expectSecondGroupAtRoot(fresh: StoriesRepository, storyId: string) {
  expect(
    (await fresh.find(storyId, ownerId))?.groups?.map(({ id, parentGroupId }) => ({
      id,
      parentGroupId,
    })),
  ).toEqual([
    { id: 'second', parentGroupId: undefined },
    { id: 'first', parentGroupId: undefined },
    { id: 'child', parentGroupId: 'first' },
  ]);
}

async function expectGroupMoveUndoRedo(
  fresh: StoriesRepository,
  storyId: string,
  loaded: Story | undefined,
) {
  expect((await fresh.revertHistory(storyId, ownerId, 'undo'))?.kind).toBe('applied');
  expect((await fresh.find(storyId, ownerId))?.groups).toEqual(loaded?.groups);
  expect((await fresh.revertHistory(storyId, ownerId, 'redo'))?.kind).toBe('applied');
  expect((await fresh.find(storyId, ownerId))?.groups?.map(({ id }) => id)).toEqual([
    'second',
    'first',
    'child',
  ]);
}

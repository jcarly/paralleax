import {
  mockClientQuery,
  mockQuery,
  mockRelease,
  ownerId,
  repository,
  resetRepositoryMocks,
} from './stories.repository.test-db';
import { firstRequired, graphStory } from './stories.repository.test-fixtures';
import { relationalRead } from './stories.repository.test-relational';
import type { StoriesRepository } from './stories.repository';

describe('StoriesRepository inventory and progress', () => {
  beforeEach(resetRepositoryMocks);
  it(
    'persists a typed parent relationship and removes the child root owner',
    runParentItemRelationship,
  );
  it(
    'transfers an item by id without deleting and recreating it',
    runItemTransferBetweenCharacters,
  );
  it('transfers an item from a character root to a location root', runItemTransferToLocation);
  it('rolls back and releases the transaction when a mutation fails', runMutationRollback);
  it('reads, upserts, and deletes user-scoped reader progress', runReaderProgressPersistence);
});

export async function runParentItemRelationship() {
  const saved = graphStory();
  relationalRead(mockClientQuery, saved);

  await repository().mutate(
    saved.id,
    (value) => {
      const items = value.characters?.at(0)?.items ?? [];
      const parentItem = items.at(0);
      const childItem = items.at(1);
      if (parentItem === undefined || childItem === undefined) {
        throw new Error('Expected two character items for the relationship');
      }
      childItem.parentItemId = parentItem.id;
      childItem.relationshipType = 'contained';
      childItem.slotKey = 'main';
      return value;
    },
    ownerId,
  );

  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('UPDATE item_instances SET owner_character_id = $2'),
    ['item-2', null],
  );
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO item_instance_relationships'),
    [saved.id, 'item-1', 'item-2', 'contained', 'main', 1],
  );
}

export async function runItemTransferBetweenCharacters() {
  const saved = graphStory();
  const savedCharacters = saved.characters;
  if (!savedCharacters) {
    throw new Error('Expected saved characters');
  }
  savedCharacters.push({ id: 'character-2', name: 'Luc', description: '', items: [] });
  relationalRead(mockClientQuery, saved);

  await repository().mutate(
    saved.id,
    (value) => {
      const source = firstRequired(value.characters, 'source character');
      const destination = firstRequired(value.characters?.slice(1), 'destination character');
      const item = source.items?.shift();
      if (!item) {
        throw new Error('Expected an item to transfer');
      }
      destination.items = [...(destination.items ?? []), item];
      return value;
    },
    ownerId,
  );

  expect(mockClientQuery).not.toHaveBeenCalledWith(
    'DELETE FROM item_instances WHERE id = $1 AND story_id = $2',
    expect.anything(),
  );
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('UPDATE item_instances SET owner_character_id = $2'),
    ['item-1', 'character-2'],
  );
}

export async function runItemTransferToLocation() {
  const saved = graphStory();
  relationalRead(mockClientQuery, saved);

  await repository().mutate(
    saved.id,
    (value) => {
      const character = firstRequired(value.characters, 'source character');
      const location = firstRequired(value.locations, 'destination location');
      const item = character.items?.shift();
      if (!item) {
        throw new Error('Expected an item to transfer');
      }
      location.items = [item];
      return value;
    },
    ownerId,
  );

  expect(mockClientQuery).not.toHaveBeenCalledWith(
    'DELETE FROM item_instances WHERE id = $1 AND story_id = $2',
    expect.anything(),
  );
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining(
      'UPDATE item_instances SET owner_character_id = $2, owner_location_id = $3',
    ),
    ['item-1', null, 'location-1'],
  );
}

export async function runMutationRollback() {
  relationalRead(mockClientQuery);
  await expect(
    repository().mutate(
      'story-1',
      () => {
        throw new Error('mutation failed');
      },
      ownerId,
    ),
  ).rejects.toThrow('mutation failed');

  expect(mockClientQuery).toHaveBeenLastCalledWith('ROLLBACK');
  expect(mockRelease).toHaveBeenCalledTimes(1);
}

export async function runReaderProgressPersistence() {
  const state = {
    version: 1 as const,
    journeyInteractionIds: ['interaction-1'],
    currentInteractionId: 'interaction-1',
    visitedInteractionIds: ['interaction-1'],
    currentDateTime: '2026-07-27T09:15',
    currentLocationId: null,
    statValues: {},
    ownedItemIds: [],
  };
  mockQuery
    .mockResolvedValueOnce({
      rows: [
        {
          slot_id: 'reader-autosave',
          name: null,
          state,
          created_at: new Date('2026-07-27T09:15:00.000Z'),
          updated_at: new Date('2026-07-27T09:15:00.000Z'),
        },
      ],
      rowCount: 1,
    })
    .mockResolvedValueOnce({ rows: [], rowCount: 1 })
    .mockResolvedValueOnce({ rows: [], rowCount: 1 });

  await expect(repository().findProgress('story-1', ownerId)).resolves.toEqual({
    id: 'reader-autosave',
    kind: 'reader-autosave',
    state,
    createdAt: '2026-07-27T09:15:00.000Z',
    updatedAt: '2026-07-27T09:15:00.000Z',
  });
  await expect(
    repository().saveProgress('story-1', ownerId, state, '2026-07-27T09:15:00.000Z'),
  ).resolves.toBe(true);
  await repository().deleteProgress('story-1', ownerId);
  expectReaderProgressQueries(state);
}

export function expectReaderProgressQueries(
  state: Parameters<StoriesRepository['saveProgress']>[2],
) {
  expect(mockQuery).toHaveBeenNthCalledWith(
    2,
    expect.stringContaining('INSERT INTO story_reader_progress'),
    [
      'story-1',
      ownerId,
      JSON.stringify(state),
      '2026-07-27T09:15:00.000Z',
      'reader-autosave',
      null,
      '2026-07-27T09:15:00.000Z',
    ],
  );
  expect(mockQuery).toHaveBeenLastCalledWith(
    'DELETE FROM story_reader_progress WHERE story_id = $1 AND user_id = $2 AND slot_id = $3',
    ['story-1', ownerId, 'reader-autosave'],
  );
}

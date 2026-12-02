import type { Story } from '@paralleax/shared';
import {
  mockClientQuery,
  mockQuery,
  ownerId,
  repository,
  resetRepositoryMocks,
} from './stories.repository.test-db';
import { graphStory, story } from './stories.repository.test-fixtures';

describe('StoriesRepository saves', () => {
  beforeEach(resetRepositoryMocks);
  it('saves the story metadata and graph transactionally', runTransactionalSave);
  it('saves a demo catalog in one transaction', runTransactionalCatalogSave);
  it('inserts relational interactions, triggers, inputs, and conditions', runRelationalGraphInsert);
  it('deletes stories by owner and id', runDeleteByOwner);
});

export async function runTransactionalSave() {
  mockClientQuery.mockResolvedValue({ rows: [], rowCount: 1 });
  const saved = story();

  await repository().save(saved, ownerId);

  expect(mockClientQuery).toHaveBeenCalledWith('BEGIN');
  expect(mockClientQuery).toHaveBeenCalledWith(expect.stringContaining('ON CONFLICT (id)'), [
    saved.id,
    1,
    saved.title,
    saved.startDateTime,
    saved.createdAt,
    saved.updatedAt,
    ownerId,
    'private',
    'owner',
    'editors',
  ]);
  expect(mockClientQuery).toHaveBeenCalledWith('DELETE FROM interactions WHERE story_id = $1', [
    saved.id,
  ]);
  expect(mockClientQuery).toHaveBeenCalledWith('COMMIT');
}

export async function runTransactionalCatalogSave() {
  mockClientQuery.mockResolvedValue({ rows: [], rowCount: 1 });
  const first = story();
  const second = { ...story(), id: 'story-2', title: 'Second demo' };

  await repository().saveMany([first, second], ownerId);

  expect(mockClientQuery.mock.calls.filter(([sql]) => sql === 'BEGIN')).toHaveLength(1);
  expect(mockClientQuery.mock.calls.filter(([sql]) => sql === 'COMMIT')).toHaveLength(1);
  expect(mockClientQuery).toHaveBeenCalledWith(expect.stringContaining('ON CONFLICT (id)'), [
    second.id,
    1,
    second.title,
    second.startDateTime,
    second.createdAt,
    second.updatedAt,
    ownerId,
    'private',
    'owner',
    'editors',
  ]);
}

export async function runRelationalGraphInsert() {
  mockClientQuery.mockResolvedValue({ rows: [], rowCount: 1 });
  const saved = graphStory();
  await repository().save(saved, ownerId);
  expectInsertedBaseRows(saved);
  expectInsertedDecorationRows(saved);
  expectInsertedCatalogRows(saved);
  expectInsertedItemsAndEffects(saved);
  expectInsertedTriggers();
}

export function expectInsertedBaseRows(saved: Story) {
  expect(mockClientQuery).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO locations'), [
    'location-1',
    saved.id,
    'Harbor',
    'A quiet harbor.',
    'Coast',
    '',
    0,
  ]);
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO interactions'),
    [expect.stringContaining('"id":"interaction-1"')],
  );
}

export function expectInsertedDecorationRows(saved: Story) {
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO graph_decorations'),
    ['frame-1', saved.id, 'frame', 5, 15, 420, 240, null, '#5b6ee1', null, null, null, null, 0],
  );
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO graph_decorations'),
    [
      'text-1',
      saved.id,
      'text',
      25,
      35,
      null,
      null,
      'Act one',
      '#273043',
      32,
      'sans',
      'bold',
      'italic',
      1,
    ],
  );
}

export function expectInsertedCatalogRows(saved: Story) {
  expect(mockClientQuery).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO characters'), [
    'character-1',
    saved.id,
    'Mira',
    'An investigator.',
    'Allies',
    '',
    false,
    0,
  ]);
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO interaction_characters'),
    [expect.stringContaining('"character_id":"character-1"')],
  );
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO stat_definitions'),
    ['definition-1', saved.id, 'Trust', 'number', 'Relationships', '', -0.5, 0],
  );
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO item_definitions'),
    ['item-definition-1', saved.id, 'Key', 'A brass key.', 'Quest items', '', 0],
  );
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO stat_assignments'),
    [expect.stringContaining('"id":"stat-1"')],
  );
}

export function expectInsertedItemsAndEffects(saved: Story) {
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO item_instances'),
    ['item-1', saved.id, 'character-1', null, 'item-definition-1', 0],
  );
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO item_instances'),
    ['item-2', saved.id, 'character-1', null, 'item-definition-1', 1],
  );
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO interaction_stat_effects'),
    [expect.stringContaining('"stat_id":"stat-1"')],
  );
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO interaction_item_effects'),
    [expect.stringContaining('"item_id":"item-1"')],
  );
}

export function expectInsertedTriggers() {
  expect(mockClientQuery).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO triggers'), [
    expect.stringContaining('"id":"trigger-2"'),
  ]);
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO trigger_inputs'),
    [expect.stringContaining('"trigger_id":"trigger-2"')],
  );
}

export async function runDeleteByOwner() {
  mockQuery.mockResolvedValue({ rowCount: 1 });
  await expect(repository().delete('story-1', ownerId)).resolves.toBe(true);
  expect(mockQuery).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM stories'), [
    'story-1',
    ownerId,
  ]);
}

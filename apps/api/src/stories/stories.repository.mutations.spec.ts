import { createStoryChangeDelta, type Story } from '@paralleax/shared';
import {
  mockClientQuery,
  database,
  ownerId,
  repository,
  resetRepositoryMocks,
  type MockQueryResult,
} from './stories.repository.test-db';
import { StoriesRepositoryHistory } from './stories.repository.history';
import {
  graphStory,
  requiredStringParameter,
  story,
  storyRow,
} from './stories.repository.test-fixtures';
import { relationalRead } from './stories.repository.test-relational';

describe('StoriesRepository mutations', () => {
  beforeEach(resetRepositoryMocks);
  it('writes only changed story fields during a mutation', runFieldLevelMutation);
  it('records a versioned authored mutation in the same transaction', runVersionedMutation);
  it('applies a compatible history inverse and appends its undo event', runHistoryInverse);
  it(
    'writes typed stat effects without replacing unchanged definitions or assignments',
    runTypedStatMutation,
  );
  it(
    'writes expression stat effects through the relational mutation path',
    runExpressionStatMutation,
  );
  it('persists interaction and trigger graph differences', runGraphDifferences);
});

export async function runFieldLevelMutation() {
  const saved = story();
  let current = saved;
  mockClientQuery.mockImplementation((sql, values) => {
    if (sql.includes('FROM stories')) {
      return Promise.resolve({ rows: [storyRow(current)], rowCount: 1 });
    }
    if (sql.startsWith('UPDATE stories SET')) {
      current = {
        ...current,
        title: requiredStringParameter(values, 1),
        updatedAt: requiredStringParameter(values, 2),
      };
    }
    return Promise.resolve({ rows: [], rowCount: 1 });
  });

  const updated = await repository().mutate(
    saved.id,
    (value) => ({
      ...value,
      title: 'Updated transactionally',
      updatedAt: '2026-01-02T00:00:00.000Z',
    }),
    ownerId,
  );

  expect(updated?.title).toBe('Updated transactionally');
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('UPDATE stories SET title = $2, updated_at = $3'),
    [saved.id, 'Updated transactionally', '2026-01-02T00:00:00.000Z'],
  );
  expect(mockClientQuery).toHaveBeenCalledWith('COMMIT');
  expect(mockClientQuery).not.toHaveBeenCalledWith(
    'DELETE FROM stat_definitions WHERE story_id = $1',
    [saved.id],
  );
}

export function readStoryWithHistoryInserts(value: Story) {
  relationalRead(mockClientQuery, value);
  const relationalImplementation = mockClientQuery.getMockImplementation();
  if (!relationalImplementation) {
    throw new Error('Expected relational query mock implementation');
  }
  mockClientQuery.mockImplementation((sql: string, values?: unknown[]) => {
    if (sql.includes('INSERT INTO story_change_events')) {
      return Promise.resolve({ rows: [{ id: 1 }], rowCount: 1 });
    }
    return relationalImplementation(sql, values);
  });
}

export async function runVersionedMutation() {
  const saved = { ...story(), revision: 1 };
  readStoryWithHistoryInserts(saved);

  await repository().mutate(
    saved.id,
    (value) => {
      const next = {
        ...value,
        revision: 2,
        title: 'Versioned title',
        updatedAt: '2026-01-02T00:00:00.000Z',
      };
      // The repository records history against the Story it reads back.
      readStoryWithHistoryInserts(next);
      return next;
    },
    ownerId,
  );

  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO story_change_events'),
    expect.arrayContaining([saved.id, ownerId, 2, 'change', 'story.updated']),
  );
  expect(mockClientQuery).toHaveBeenCalledWith('COMMIT');
}

export async function runHistoryInverse() {
  const current = {
    ...story(),
    revision: 2,
    title: 'Changed title',
    updatedAt: '2026-01-02T00:00:00.000Z',
  };
  const original = { ...current, revision: 1, title: 'Repository story' };
  const changes = createStoryChangeDelta(original, current);
  if (!changes) {
    throw new Error('Expected a story change delta');
  }
  const savedRepository = new StoriesRepositoryHistory(database);
  const hasEditAccess = jest.fn(async () => true);
  const findWith = jest.fn(async () => current);
  Object.defineProperty(savedRepository, 'hasEditAccess', {
    configurable: true,
    value: hasEditAccess,
  });
  Object.defineProperty(savedRepository, 'findWith', { configurable: true, value: findWith });
  mockClientQuery.mockImplementation((sql) =>
    Promise.resolve(historyQueryResult(sql, current, changes)),
  );

  await expect(savedRepository.revertHistory(current.id, ownerId, 'undo')).resolves.toMatchObject({
    kind: 'applied',
    result: {
      story: { title: original.title, revision: 3 },
      history: { canUndo: false, canRedo: true },
    },
  });
  expectHistoryUndoCommit(current.id, findWith);
}

export function historyQueryResult(
  sql: string,
  current: Story,
  changes: NonNullable<ReturnType<typeof createStoryChangeDelta>>,
): MockQueryResult {
  if (sql.includes('LIMIT 1')) {
    return {
      rows: [
        {
          id: 1,
          revision: 2,
          kind: 'change',
          operation: 'story.updated',
          changes,
          actor_user_id: ownerId,
          actor_display_name: 'Owner',
          created_at: current.updatedAt,
          reverted: false,
        },
      ],
    };
  }
  if (sql.includes('INSERT INTO story_change_events')) {
    return { rows: [{ id: 2 }], rowCount: 1 };
  }
  if (sql.includes('WITH recent_entries')) {
    return { rows: [{ id: null, can_undo: false, can_redo: true }] };
  }
  if (sql.includes('ORDER BY event.id DESC')) {
    return { rows: [] };
  }
  return { rows: [], rowCount: 1 };
}

export function expectHistoryUndoCommit(storyId: string, findWith: jest.Mock) {
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO story_change_events'),
    expect.arrayContaining([storyId, ownerId, 3, 'undo', 'story.updated']),
  );
  expect(findWith).toHaveBeenCalledTimes(1);
  expect(mockClientQuery).toHaveBeenCalledWith('COMMIT');
}

export async function runTypedStatMutation() {
  const saved = graphStory();
  saved.stats = [
    {
      id: 'story-stat-1',
      statDefinitionId: 'definition-1',
      initialValue: 0,
    },
  ];
  relationalRead(mockClientQuery, saved);

  await repository().mutate(
    saved.id,
    (value) => {
      value.interactions[0].statEffects = [
        {
          statId: 'story-stat-1',
          operation: 'set',
          value: 5,
        },
      ];
      return value;
    },
    ownerId,
  );

  expect(mockClientQuery).not.toHaveBeenCalledWith(
    'DELETE FROM stat_assignments WHERE story_id = $1',
    [saved.id],
  );
  expect(mockClientQuery).not.toHaveBeenCalledWith(
    'DELETE FROM stat_definitions WHERE story_id = $1',
    [saved.id],
  );
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO interaction_stat_effects'),
    [saved.id, 'interaction-1', 'story-stat-1', null, 'set', JSON.stringify(5), null, 0],
  );
}

export async function runExpressionStatMutation() {
  const saved = graphStory();
  saved.stats = [{ id: 'story-stat-1', statDefinitionId: 'definition-1', initialValue: 0 }];
  relationalRead(mockClientQuery, saved);

  await repository().mutate(
    saved.id,
    (value) => {
      value.interactions[0].statEffects = [
        { statId: 'story-stat-1', operation: 'set', expression: '@{story-stat-1} + 1' },
      ];
      return value;
    },
    ownerId,
  );

  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO interaction_stat_effects'),
    [saved.id, 'interaction-1', 'story-stat-1', null, 'set', null, '@{story-stat-1} + 1', 0],
  );
}

export async function runGraphDifferences() {
  const saved = graphStory();
  relationalRead(mockClientQuery, saved);
  await repository().mutate(saved.id, applyGraphDifferences, ownerId);
  expectInteractionWrites(saved.id);
  expectTriggerWrites(saved.id);
  expectDecorationWrites(saved.id);
}

export function applyGraphDifferences(value: Story): Story {
  value.interactions[0].title = 'Renamed start';
  value.interactions[0].position = { x: 50, y: 60 };
  value.interactions[0].triggers[0].conditionGroups = [
    { id: 'trigger-1', conditions: [{ interactionId: 'interaction-1', hasBeenVisited: false }] },
  ];
  value.interactions[0].triggers[0].position = { x: 210, y: 175 };
  value.interactions[0].triggers.push({ id: 'trigger-3', inputInteractionIds: [], conditions: [] });
  value.interactions.splice(1, 1);
  const frame = value.graphDecorations?.find(({ id }) => id === 'frame-1');
  if (frame?.kind !== 'frame') {
    throw new Error('Expected the frame decoration');
  }
  frame.position = { x: 15, y: 25 };
  frame.width = 500;
  value.graphDecorations = [frame, newTextDecoration()];
  return value;
}

export function newTextDecoration(): NonNullable<Story['graphDecorations']>[number] {
  return {
    id: 'text-2',
    kind: 'text',
    position: { x: 70, y: 80 },
    color: '#123456',
    text: 'New label',
    fontSize: 24,
    fontFamily: 'serif',
    fontWeight: 'normal',
    fontStyle: 'italic',
  };
}

export function expectInteractionWrites(storyId: string) {
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('UPDATE interactions SET title = $2'),
    ['interaction-1', 'Renamed start'],
  );
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('UPDATE interactions AS target'),
    [JSON.stringify([{ id: 'interaction-1', position_x: 50, position_y: 60 }]), storyId],
  );
  expect(mockClientQuery).toHaveBeenCalledWith(
    'DELETE FROM interactions WHERE id = $1 AND story_id = $2',
    ['interaction-2', storyId],
  );
}

export function expectTriggerWrites(storyId: string) {
  expect(mockClientQuery).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO triggers'), [
    'trigger-3',
    storyId,
    'interaction-1',
    null,
    null,
    JSON.stringify([{ id: 'trigger-3', conditions: [] }]),
    100,
    null,
    1,
    null,
  ]);
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('UPDATE triggers AS target'),
    [JSON.stringify([{ id: 'trigger-1', position_x: 210, position_y: 175 }]), storyId],
  );
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining(
      'SET condition_groups = $2, appearance_probability = $3, timer_seconds = $4',
    ),
    [
      'trigger-1',
      JSON.stringify([
        {
          id: 'trigger-1',
          conditions: [{ interactionId: 'interaction-1', hasBeenVisited: false }],
        },
      ]),
      100,
      null,
      null,
    ],
  );
  expect(mockClientQuery).not.toHaveBeenCalledWith(
    'DELETE FROM trigger_inputs WHERE trigger_id = $1',
    ['trigger-1'],
  );
}

export function expectDecorationWrites(storyId: string) {
  expect(mockClientQuery).toHaveBeenCalledWith(
    'DELETE FROM graph_decorations WHERE id = $1 AND story_id = $2',
    ['text-1', storyId],
  );
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining(
      'UPDATE graph_decorations SET position_x = $2, position_y = $3, width = $4',
    ),
    ['frame-1', 15, 25, 500],
  );
  expect(mockClientQuery).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO graph_decorations'),
    [
      'text-2',
      storyId,
      'text',
      70,
      80,
      null,
      null,
      'New label',
      '#123456',
      24,
      'serif',
      'normal',
      'italic',
      1,
    ],
  );
}

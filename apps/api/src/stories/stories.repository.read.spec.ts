import { toCanonicalTrigger, type Story } from '@paralleax/shared';
import {
  mockClientQuery,
  mockQuery,
  ownerId,
  repository,
  resetRepositoryMocks,
} from './stories.repository.test-db';
import {
  firstRequired,
  graphStory,
  story,
  storyRow,
  invalidDecorationRow,
  type InvalidDecorationCase,
  invalidDecorationCases,
} from './stories.repository.test-fixtures';
import { relationalRead } from './stories.repository.test-relational';

describe('StoriesRepository reads', () => {
  beforeEach(resetRepositoryMocks);
  it('lists lightweight story summaries without assembling graphs', runListLightweightSummaries);
  it('lists only public story summaries with anonymous capabilities', runListPublicSummaries);
  it('finds and assembles a story by id', runFindAndAssembleStory);
  it.each(invalidDecorationCases)(
    'rejects persisted $kind decorations with missing required fields',
    rejectInvalidDecoration,
  );
  it(
    'assembles typed stat definitions, owner assignments, and interaction effects',
    runTypedStatAssignments,
  );
  it(
    'returns no stories without querying graph tables when metadata is empty',
    runEmptyStoryListing,
  );
});

export async function rejectInvalidDecoration(decoration: InvalidDecorationCase) {
  const saved = graphStory();
  mockClientQuery.mockImplementation((sql) => {
    if (sql.includes('FROM stories')) {
      return Promise.resolve({ rows: [storyRow(saved)], rowCount: 1 });
    }
    if (sql.includes('FROM graph_decorations')) {
      return Promise.resolve({ rows: [invalidDecorationRow(saved.id, decoration)] });
    }
    return Promise.resolve({ rows: [] });
  });

  await expect(repository().find(saved.id, ownerId)).rejects.toThrow(decoration.expectedError);
  expect(mockClientQuery).toHaveBeenLastCalledWith('ROLLBACK');
}

export async function runListLightweightSummaries() {
  const saved = story();
  mockQuery.mockResolvedValueOnce({ rows: [lightweightSummaryRow(saved)] });
  const listed = await repository().list(ownerId);
  expect(listed).toEqual(lightweightSummaryResult(saved));
  expect(mockQuery).toHaveBeenCalledTimes(1);
  expect(mockQuery).toHaveBeenCalledWith(expect.stringContaining('AS interaction_count'), [
    ownerId,
    '',
    24,
    0,
  ]);
}

export function lightweightSummaryRow(saved: Story) {
  return {
    id: saved.id,
    revision: 1,
    title: saved.title,
    creator_user_id: ownerId,
    owner_email: 'owner@example.com',
    owner_display_name: 'Owner',
    visibility: 'private',
    edit_policy: 'owner',
    comment_policy: 'editors',
    actor_id: ownerId,
    actor_role: 'user',
    collaborator_role: null,
    start_date_time: saved.startDateTime,
    created_at: saved.createdAt,
    updated_at: saved.updatedAt,
    interaction_count: '3',
    total_count: '1',
  };
}

export function lightweightSummaryResult(saved: Story) {
  return {
    items: [
      {
        id: saved.id,
        revision: 1,
        title: saved.title,
        interactionCount: 3,
        startDateTime: saved.startDateTime,
        access: { visibility: 'private', editPolicy: 'owner', commentPolicy: 'editors' },
        capabilities: { canRead: true, canEdit: true, canManage: true, canComment: true },
        owner: { id: ownerId, displayName: 'Owner' },
        createdAt: saved.createdAt,
        updatedAt: saved.updatedAt,
      },
    ],
    page: 1,
    pageSize: 24,
    totalCount: 1,
    hasMore: false,
  };
}

export async function runListPublicSummaries() {
  const saved = story();
  const publicRow = { ...storyRow(saved) };
  Reflect.deleteProperty(publicRow, 'owner_email');
  mockQuery.mockResolvedValueOnce({
    rows: [
      {
        ...publicRow,
        visibility: 'public',
        actor_id: null,
        actor_role: null,
        interaction_count: '2',
        total_count: '1',
      },
    ],
  });

  await expect(repository().listPublic()).resolves.toEqual({
    items: [
      {
        id: saved.id,
        revision: 1,
        title: saved.title,
        interactionCount: 2,
        startDateTime: saved.startDateTime,
        access: { visibility: 'public', editPolicy: 'owner', commentPolicy: 'editors' },
        capabilities: { canRead: true, canEdit: false, canManage: false, canComment: false },
        owner: { id: ownerId, displayName: 'Owner' },
        createdAt: saved.createdAt,
        updatedAt: saved.updatedAt,
      },
    ],
    page: 1,
    pageSize: 24,
    totalCount: 1,
    hasMore: false,
  });
  expect(mockQuery.mock.calls[0]?.[0]).toEqual(expect.stringContaining("visibility = 'public'"));
  expect(mockQuery.mock.calls[0]?.[0]).toEqual(expect.not.stringContaining('owner.email'));
  expect(mockQuery.mock.calls[0]?.[1]).toEqual(['', 24, 0]);
}

export async function runFindAndAssembleStory() {
  const saved = graphStory();
  relationalRead(mockClientQuery, saved);

  await expect(repository().find(saved.id, ownerId)).resolves.toEqual({
    ...saved,
    revision: 1,
    access: { visibility: 'private', editPolicy: 'owner', commentPolicy: 'editors' },
    capabilities: { canRead: true, canEdit: true, canManage: true, canComment: true },
    owner: { id: ownerId, displayName: 'Owner' },
    groups: saved.groups ?? [],
    characters: saved.characters,
    interactions: saved.interactions.map((interaction) => ({
      ...interaction,
      characterIds: interaction.characterIds ?? [],
      statEffects: interaction.statEffects ?? [],
      itemEffects: interaction.itemEffects ?? [],
      conditionalTextBlocks: interaction.conditionalTextBlocks ?? [],
      triggers: interaction.triggers.map(toCanonicalTrigger),
    })),
  });
  expect(mockClientQuery).toHaveBeenCalledWith(expect.stringContaining('WHERE stories.id = $1'), [
    saved.id,
    ownerId,
  ]);
  expect(mockClientQuery).toHaveBeenNthCalledWith(1, 'BEGIN');
  expect(mockClientQuery).toHaveBeenNthCalledWith(
    2,
    'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY',
  );
  expect(mockClientQuery).toHaveBeenLastCalledWith('COMMIT');
  expect(mockQuery).not.toHaveBeenCalled();
}

export async function runTypedStatAssignments() {
  const saved = graphStory();
  configureTypedStatFixture(saved);
  relationalRead(mockClientQuery, saved);

  const loaded = await repository().find(saved.id, ownerId);
  expect(loaded?.statDefinitions).toEqual(saved.statDefinitions);
  expect(loaded?.stats).toEqual(saved.stats);
  expect(loaded?.characters?.[0]).toMatchObject({
    id: 'character-1',
    stats: firstRequired(saved.characters, 'saved character').stats,
  });
  expect(loaded?.itemDefinitions?.[0]).toMatchObject({
    id: 'item-definition-1',
    stats: firstRequired(saved.itemDefinitions, 'saved item definition').stats,
  });
  expect(loaded?.interactions[0]).toMatchObject({
    id: 'interaction-1',
    statEffects: saved.interactions[0].statEffects,
  });
}

export function configureTypedStatFixture(saved: Story) {
  saved.statDefinitions = [
    {
      id: 'alarm-definition',
      name: 'Alarm',
      valueType: 'boolean',
    },
    {
      id: 'charge-definition',
      name: 'Charge',
      valueType: 'number',
    },
  ];
  saved.stats = [
    {
      id: 'story-stat-1',
      statDefinitionId: 'alarm-definition',
      initialValue: false,
    },
  ];
  firstRequired(saved.characters, 'fixture character').stats = [
    {
      id: 'character-stat-1',
      statDefinitionId: 'charge-definition',
      initialValue: 2,
    },
  ];
  firstRequired(saved.itemDefinitions, 'fixture item definition').stats = [
    {
      id: 'item-stat-1',
      statDefinitionId: 'charge-definition',
      initialValue: 10,
    },
  ];
  saved.interactions[0].statEffects = [
    {
      statId: 'story-stat-1',
      operation: 'set',
      value: true,
    },
    {
      statId: 'item-stat-1',
      itemId: 'item-1',
      operation: 'add',
      value: -1,
    },
  ];
}

export async function runEmptyStoryListing() {
  mockQuery.mockResolvedValue({ rows: [] });
  await expect(repository().list(ownerId)).resolves.toEqual({
    items: [],
    page: 1,
    pageSize: 24,
    totalCount: 0,
    hasMore: false,
  });
  expect(mockQuery).toHaveBeenCalledTimes(1);
}

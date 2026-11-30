import { randomUUID } from 'node:crypto';
import { persistedStory } from './stories.postgres.test-fixtures';
import { createDemoStories, projectNativeStory, type Story } from '@paralleax/shared';
import { createPostgresTestHarness } from './stories.postgres.test-harness';
import { planNativeStoryPersistenceIds } from './persistence/native-story-identifiers.persistence';
import { StoriesRepository } from './stories.repository';
const harness = createPostgresTestHarness();
const { ownerId, pool, database, repository, storyIds } = harness;
harness.registerSuite('StoriesRepository PostgreSQL round trips', () => {
  it('plans collision-free native IDs against PostgreSQL without writing', runNativeIdPlanning);
  it(
    'preserves Trigger probability identity in PostgreSQL projections and edits',
    runProbabilityIdentityRoundTrip,
  );
  it(
    'round-trips expressions through full, editor and runtime PostgreSQL projections',
    runExpressionRoundTrip,
  );
  it(
    'persists interaction and trigger moves across repository instances',
    runInteractionAndTriggerMoves,
  );
  it('stores the story graph in relational tables', runRelationalGraphPersistence);
  it(
    'round-trips the complete demo catalog without cross-story id collisions',
    runDemoCatalogRoundTrip,
  );
});

async function runNativeIdPlanning() {
  const source = persistedStory(storyIds);
  await repository.save(source, ownerId);
  const content = projectNativeStory(source).story;
  content.interactions.push({
    id: 'fresh-native-interaction',
    title: '',
    body: '',
    position: { x: 0, y: 0 },
    triggers: [],
  });
  const targetStoryId = '2d85d945-235c-4d47-96cb-75b46da76c5f';
  const first = await planNativeStoryPersistenceIds(pool, content, targetStoryId);
  const nextId = first.interaction?.get('interaction-1');
  expect(nextId).toBeDefined();
  expect(nextId).not.toBe('interaction-1');
  expect(first.interaction?.has('fresh-native-interaction')).toBe(false);
  expect(first.trigger?.get('trigger-2')).toBeDefined();
  expect(await planNativeStoryPersistenceIds(pool, content, targetStoryId)).toEqual(first);
  if (nextId === undefined) {
    throw new Error('Missing planned identifier');
  }
  const occupied = persistedStory(storyIds);
  occupied.locations = [];
  occupied.characters = [];
  occupied.stats = [];
  occupied.statDefinitions = [];
  occupied.itemDefinitions = [];
  occupied.graphDecorations = [];
  occupied.interactions = [
    { id: nextId, title: '', body: '', position: { x: 0, y: 0 }, triggers: [] },
  ];
  await repository.save(occupied, ownerId);
  const second = await planNativeStoryPersistenceIds(pool, content, targetStoryId);
  expect(second.interaction?.get('interaction-1')).not.toBe(nextId);
}

async function runProbabilityIdentityRoundTrip() {
  const story = persistedStory(storyIds);
  story.interactions[1].triggers[0].probabilityKey = 'original-trigger';
  await repository.save(story, ownerId);
  const fresh = new StoriesRepository(database);
  expect((await fresh.find(story.id, ownerId))?.interactions[1].triggers[0].probabilityKey).toBe(
    'original-trigger',
  );
  expect(
    (await fresh.findEditorTriggerContentPage(story.id, ownerId, 1, 100))?.triggers,
  ).toContainEqual(
    expect.objectContaining({ triggerId: 'trigger-2', probabilityKey: 'original-trigger' }),
  );
  const runtime = await fresh.findRuntimeSlice(story.id, ownerId, {
    currentInteractionId: 'interaction-1',
    interactionIds: ['interaction-1'],
    page: 1,
    pageSize: 100,
  });
  expect(runtime?.interactions).toContainEqual(
    expect.objectContaining({
      id: 'interaction-2',
      triggers: [expect.objectContaining({ probabilityKey: 'original-trigger' })],
    }),
  );
  await fresh.mutate(
    story.id,
    (current) => {
      current.interactions[1].triggers[0].timerSeconds = 2;
      current.revision = (current.revision ?? 0) + 1;
      return current;
    },
    ownerId,
  );
  expect((await fresh.find(story.id, ownerId))?.interactions[1].triggers[0]).toMatchObject({
    probabilityKey: 'original-trigger',
    timerSeconds: 2,
  });
  await expectProbabilityIdentityHistory(fresh, story.id);
}

async function expectProbabilityIdentityHistory(fresh: StoriesRepository, storyId: string) {
  await expect(fresh.revertHistory(storyId, ownerId, 'undo')).resolves.toMatchObject({
    kind: 'applied',
  });
  expect((await fresh.find(storyId, ownerId))?.interactions[1].triggers[0]).toMatchObject({
    probabilityKey: 'original-trigger',
    timerSeconds: 12,
  });
  await expect(fresh.revertHistory(storyId, ownerId, 'redo')).resolves.toMatchObject({
    kind: 'applied',
  });
  expect((await fresh.find(storyId, ownerId))?.interactions[1].triggers[0]).toMatchObject({
    probabilityKey: 'original-trigger',
    timerSeconds: 2,
  });
}

async function runExpressionRoundTrip() {
  const story = persistedStory(storyIds);
  const effects: NonNullable<Story['interactions'][number]['statEffects']> = [
    { statId: 'stat-1', operation: 'set', expression: '@{stat-1} + 3' },
    { statId: 'charge-stat', itemId: 'item-1', operation: 'set', expression: '@{stat-1} * 2' },
  ];
  story.interactions[0].statEffects = effects;
  await repository.save(story, ownerId);
  const fresh = new StoriesRepository(database);
  expect((await fresh.find(story.id, ownerId))?.interactions[0].statEffects).toEqual(effects);
  expect(
    (await fresh.findEditorInteractionContentPage(story.id, ownerId, 1, 100))?.interactions[0]
      .statEffects,
  ).toEqual(effects);
  const runtime = await fresh.findRuntimeSlice(story.id, ownerId, {
    currentInteractionId: null,
    interactionIds: ['interaction-1'],
    page: 1,
    pageSize: 100,
  });
  expect(runtime?.interactions[0].statEffects).toEqual(effects);
  await fresh.mutate(
    story.id,
    (current) => {
      current.interactions[0].statEffects = [{ ...effects[0], expression: '5 + 6' }];
      return current;
    },
    ownerId,
  );
  expect((await fresh.find(story.id, ownerId))?.interactions[0].statEffects).toEqual([
    { ...effects[0], expression: '5 + 6' },
  ]);
}

async function runInteractionAndTriggerMoves() {
  const story = persistedStory(storyIds);
  await repository.save(story, ownerId);
  await repository.mutate(story.id, movePersistedGraph, ownerId);
  const reloadedRepository = new StoriesRepository(database);
  const reloaded = await reloadedRepository.find(story.id, ownerId);
  expectMovedInteractionContent(reloaded, story);
  expectMovedGraphDecorations(reloaded);
  expectPersistedStoryCatalog(reloaded, story);
  expectPersistedTriggerConfiguration(reloaded);
}

function movePersistedGraph(current: Story): Story {
  current.interactions[0].position = { x: 420, y: 360 };
  current.interactions[1].triggers[0].position = { x: 280, y: 240 };
  const frame = current.graphDecorations?.find(({ id }) => id === 'frame-1');
  if (frame?.kind === 'frame') {
    frame.position = { x: 60, y: 70 };
    frame.width = 560;
    frame.height = 300;
  }
  const text = current.graphDecorations?.find(({ id }) => id === 'text-1');
  if (text?.kind === 'text') {
    text.text = 'Opening act';
    text.fontFamily = 'serif';
    text.fontWeight = 'bold';
  }
  current.updatedAt = new Date().toISOString();
  return current;
}

function expectMovedInteractionContent(reloaded: Story | undefined, story: Story) {
  expect(reloaded?.interactions[0]).toMatchObject({
    title: 'Original title',
    body: 'Original content',
    position: { x: 420, y: 360 },
    locationId: 'location-1',
    characterIds: ['character-1'],
    statEffects: story.interactions[0].statEffects,
    itemEffects: [{ itemId: 'item-1', operation: 'obtain' }],
    durationMinutes: 45,
  });
  expect(reloaded?.interactions[1].triggers[0]).toMatchObject({
    id: 'trigger-2',
    inputInteractionIds: ['interaction-1'],
    position: { x: 280, y: 240 },
  });
}

function expectMovedGraphDecorations(reloaded: Story | undefined) {
  expect(reloaded?.graphDecorations).toEqual([
    {
      id: 'frame-1',
      kind: 'frame',
      position: { x: 60, y: 70 },
      color: '#5b6ee1',
      width: 560,
      height: 300,
    },
    {
      id: 'text-1',
      kind: 'text',
      position: { x: 40, y: 50 },
      color: '#273043',
      text: 'Opening act',
      fontSize: 32,
      fontFamily: 'serif',
      fontWeight: 'bold',
      fontStyle: 'normal',
    },
  ]);
}

function expectPersistedStoryCatalog(reloaded: Story | undefined, story: Story) {
  const loaded = requireReloadedStory(reloaded);
  expectPersistedLocations(loaded, story);
  expectPersistedCharacters(loaded, story);
  expectPersistedStatDefinitions(loaded, story);
  expectPersistedItemDefinitions(loaded, story);
}

function expectPersistedLocations(loaded: Story, story: Story) {
  expect(loaded.locations).toEqual([
    {
      id: 'location-1',
      name: 'Harbor',
      description: 'A quiet harbor.',
      category: 'Coast',
      imageUrl: 'https://images.example/harbor.png',
      stats: story.locations?.[0].stats,
    },
  ]);
}

function expectPersistedCharacters(loaded: Story, story: Story) {
  expect(loaded.characters?.[0].imageUrl).toBe('https://images.example/mira.png');
  expect(loaded.characters?.[0].category).toBe('Allies');
  expect(loaded.characters?.[0].stats).toEqual(story.characters?.[0].stats);
}

function expectPersistedStatDefinitions(loaded: Story, story: Story) {
  expect(loaded.statDefinitions).toEqual(story.statDefinitions);
  expect(loaded.stats).toEqual(story.stats);
  const trustDefinition = loaded.statDefinitions?.find(({ id }) => id === 'definition-1');
  expect(trustDefinition).toMatchObject({
    imageUrl: 'https://images.example/trust.svg',
    category: 'Relationships',
    changePerHour: -0.5,
  });
}

function expectPersistedItemDefinitions(loaded: Story, story: Story) {
  expect(loaded.itemDefinitions?.[0].imageUrl).toBe('https://images.example/key.png');
  expect(loaded.itemDefinitions?.[0].category).toBe('Quest items');
  expect(loaded.itemDefinitions?.[0].stats).toEqual(story.itemDefinitions?.[0].stats);
}

function requireReloadedStory(story: Story | undefined): Story {
  if (!story) {
    throw new Error('Expected the persisted story to reload');
  }
  return story;
}

function expectPersistedTriggerConfiguration(reloaded: Story | undefined) {
  expect(reloaded?.interactions[1].triggers[0]).toEqual({
    id: 'trigger-2',
    inputInteractionIds: ['interaction-1'],
    position: { x: 280, y: 240 },
    conditionGroups: [
      {
        id: 'trigger-2',
        conditions: [
          { interactionId: 'interaction-1', hasBeenVisited: true },
          { locationId: 'location-1', isCurrentLocation: true },
          { characterId: 'character-1', isPresent: true },
          { statId: 'stat-1', operator: 'gte', value: 3 },
          { statId: 'alarm-stat', operator: 'eq', value: true },
          { statId: 'courage-stat', operator: 'gte', value: 4 },
          { statId: 'weather-stat', operator: 'eq', value: 'calm' },
          {
            statId: 'charge-stat',
            itemId: 'item-1',
            operator: 'gte',
            value: 9,
          },
          {
            temporal: {
              weekdays: ['monday', 'tuesday'],
              timeSlots: [
                { startTime: '09:00', endTime: '12:00' },
                { startTime: '22:00', endTime: '02:00' },
              ],
            },
          },
        ],
      },
    ],
    appearanceProbability: 100,
    timerSeconds: 12,
  });
}

async function runRelationalGraphPersistence() {
  const story = persistedStory(storyIds);
  await repository.save(story, ownerId);

  const result = await pool.query(
    `SELECT
         (SELECT count(*)::int FROM interactions WHERE story_id = $1) AS interactions,
         (SELECT count(*)::int FROM locations WHERE story_id = $1) AS locations,
         (SELECT count(*)::int FROM characters WHERE story_id = $1) AS characters,
         (SELECT count(*)::int FROM interaction_characters WHERE story_id = $1)
           AS interaction_characters,
         (SELECT count(*)::int FROM stat_definitions WHERE story_id = $1)
           AS stat_definitions,
         (SELECT count(*)::int FROM stat_assignments WHERE story_id = $1)
           AS stat_assignments,
         (SELECT count(*)::int FROM interaction_stat_effects WHERE story_id = $1)
           AS interaction_stat_effects,
         (SELECT count(*)::int FROM interaction_item_effects WHERE story_id = $1)
           AS interaction_item_effects,
         (SELECT count(*)::int FROM triggers
          JOIN interactions ON interactions.id = triggers.output_interaction_id
          WHERE interactions.story_id = $1) AS triggers,
         (SELECT count(*)::int FROM trigger_inputs
          JOIN triggers ON triggers.id = trigger_inputs.trigger_id
          JOIN interactions ON interactions.id = triggers.output_interaction_id
          WHERE interactions.story_id = $1) AS inputs,
         (SELECT coalesce(sum(group_count.count), 0)::int
          FROM triggers
          CROSS JOIN LATERAL (
            SELECT coalesce(sum(jsonb_array_length(condition_group.value->'conditions')), 0) AS count
            FROM jsonb_array_elements(condition_groups) AS condition_group(value)
          ) AS group_count
          WHERE story_id = $1) AS conditions`,
    [story.id],
  );

  expect(result.rows[0]).toEqual({
    interactions: 2,
    locations: 1,
    characters: 1,
    interaction_characters: 1,
    stat_definitions: 5,
    stat_assignments: 5,
    interaction_stat_effects: 4,
    interaction_item_effects: 1,
    triggers: 2,
    inputs: 1,
    conditions: 9,
  });
}

async function runDemoCatalogRoundTrip() {
  const now = new Date().toISOString();
  const demos = createDemoStories(now, (kind) => `postgres-demo-${kind}-${randomUUID()}`);
  storyIds.push(...demos.map(({ id }) => id));

  await repository.saveMany(demos, ownerId);

  const reloaded = await Promise.all(demos.map(({ id }) => repository.find(id, ownerId)));
  expect(reloaded.map((story) => story?.title)).toEqual(demos.map(({ title }) => title));
  expect(reloaded[2]?.stats).toHaveLength(3);
  expect(reloaded[3]?.characters?.[0].items).toHaveLength(2);
  expect(
    reloaded[4]?.characters?.[0].items?.some((item) => item.relationshipType === 'equipped'),
  ).toBe(true);
  expect(reloaded[4]?.itemDefinitions?.some((definition) => definition.stats?.length === 2)).toBe(
    true,
  );
}

import * as request from 'supertest';
import {
  it,
  createStory,
  createInteraction,
  httpServer,
  getApi,
  postApi,
  patchApi,
  deleteApi,
} from './stories.e2e.harness';
import {
  parseResponse,
  parseResponseArray,
  required,
  responseNumberAt,
  responseObjectArrayAt,
  responseObjectAt,
  responseStringArrayAt,
  responseStringAt,
  responseValueAt,
  type ApiJsonObject,
} from './test/api-json';
import {
} from '@paralleax/shared';

it('GET /api/stories/:storyId returns a story', async () => {
  const story = await createStory('Story to read');
  const response = await getApi(`/api/stories/${story.id}`, 200);
  expect(parseResponse(response)).toMatchObject({
    id: story.id,
    title: 'Story to read',
  });
});
type RuntimeContextFixture = {
  storyId: string;
  rootId: string;
  childId: string;
  contextualId: string;
};

async function createRuntimeContextFixture(): Promise<RuntimeContextFixture> {
  const story = await createStory('Runtime slices');
  await request(httpServer)
    .get(`/api/stories/${story.id}/runtime/context?page=1&pageSize=1`)
    .set('Cookie', 'paralleax_session=anonymous')
    .expect(404);
  const withRoot = await createInteraction(story.id);
  const root = withRoot.interactions[0];
  const withChild = await createInteraction(story.id, { parentId: root.id });
  const child = required(
    withChild.interactions.find(({ id }) => id !== root.id),
    'The child interaction was not returned.',
  );
  const withContextual = await createInteraction(story.id);
  const contextual = required(
    withContextual.interactions.find(({ id }) => id !== root.id && id !== child.id),
    'The contextual interaction was not returned.',
  );
  await patchApi(
    `/api/stories/${story.id}/interactions/${contextual.id}/triggers/${contextual.triggers[0].id}`,
    { conditions: [{ interactionId: root.id, hasBeenVisited: true }] },
    200,
  );
  return { storyId: story.id, rootId: root.id, childId: child.id, contextualId: contextual.id };
}

it('loads paginated runtime context and only structurally relevant option triggers', async () => {
  const { storyId, rootId, childId, contextualId } = await createRuntimeContextFixture();
  const bootstrap = await getApi(`/api/stories/${storyId}/runtime`, 200);
  expect(parseResponse(bootstrap)).toMatchObject({ id: storyId, interactionCount: 3 });
  expect(parseResponse(bootstrap)).not.toHaveProperty('interactions');
  const context = await getApi(`/api/stories/${storyId}/runtime/context?page=1&pageSize=1`, 200);
  expect(parseResponse(context)).toMatchObject({ page: 1, pageSize: 1, graphDecorations: [] });
  const firstPage = await postApi(
    `/api/stories/${storyId}/runtime/slice`,
    {
      currentInteractionId: rootId,
      interactionIds: [rootId],
      page: 1,
      pageSize: 1,
    },
    200,
  );
  expect(parseResponse(firstPage)).toMatchObject({ totalOptionCount: 2, hasMore: true });
  expect(responseStringArrayAt(parseResponse(firstPage), 'optionInteractionIds')).toHaveLength(1);
  expect(responseObjectArrayAt(parseResponse(firstPage), 'interactions')).toEqual(
    expect.arrayContaining([expect.objectContaining({ id: rootId, triggers: [] })]),
  );
  const secondPage = await postApi(
    `/api/stories/${storyId}/runtime/slice`,
    {
      currentInteractionId: rootId,
      page: 2,
      pageSize: 1,
    },
    200,
  );
  const optionIds = [
    ...responseStringArrayAt(parseResponse(firstPage), 'optionInteractionIds'),
    ...responseStringArrayAt(parseResponse(secondPage), 'optionInteractionIds'),
  ];
  expect(optionIds).toEqual(expect.arrayContaining([childId, contextualId]));
  expect(optionIds).not.toContain(rootId);
});

it('omits options when requesting a journey-only runtime slice', async () => {
  const { storyId, rootId } = await createRuntimeContextFixture();
  const journeyOnly = await postApi(
    `/api/stories/${storyId}/runtime/slice`,
    {
      currentInteractionId: rootId,
      interactionIds: [rootId],
      includeOptions: false,
      page: 1,
      pageSize: 1,
    },
    200,
  );
  expect(parseResponse(journeyOnly)).toMatchObject({
    totalOptionCount: 0,
    hasMore: false,
    optionInteractionIds: [],
    interactions: [expect.objectContaining({ id: rootId, triggers: [] })],
  });
});

function expectEditorProjectionsStayLightweight(
  interactions: ApiJsonObject,
  triggers: ApiJsonObject,
): void {
  expect(responseObjectAt(interactions, 'interactions', 0)).not.toHaveProperty('body');
  expect(responseObjectAt(interactions, 'interactions', 0)).not.toHaveProperty('triggers');
  expect(responseObjectAt(triggers, 'triggers', 0)).not.toHaveProperty('conditionGroups');
}

it('loads the editor projection in revision-consistent paginated stages', async () => {
  const story = await createStory('Progressive editor');
  const withRoot = await createInteraction(story.id);
  const root = withRoot.interactions[0];
  const withChild = await createInteraction(story.id, { parentId: root.id });
  const child = required(
    withChild.interactions.find(({ id }) => id !== root.id),
    'The child interaction was not returned.',
  );
  await patchApi(
    `/api/stories/${story.id}/interactions/${child.id}`,
    { body: '<p>Deferred body</p>', durationMinutes: 5 },
    200,
  );
  const bootstrap = await getApi(`/api/stories/${story.id}/editor`, 200);
  const interactions = await getApi(
    `/api/stories/${story.id}/editor/interactions?page=1&pageSize=1`,
    200,
  );
  const triggers = await getApi(`/api/stories/${story.id}/editor/triggers?page=1&pageSize=1`, 200);
  const interactionContent = await getApi(
    `/api/stories/${story.id}/editor/content/interactions?page=2&pageSize=1`,
    200,
  );
  const triggerContent = await getApi(
    `/api/stories/${story.id}/editor/content/triggers?page=1&pageSize=1`,
    200,
  );
  expect(parseResponse(bootstrap)).toMatchObject({ interactionCount: 2, triggerCount: 2 });
  expect(parseResponse(interactions)).toMatchObject({
    revision: responseNumberAt(parseResponse(bootstrap), 'revision'),
    page: 1,
    pageSize: 1,
    hasMore: true,
  });
  expectEditorProjectionsStayLightweight(parseResponse(interactions), parseResponse(triggers));
  expect(responseObjectAt(parseResponse(interactionContent), 'interactions', 0)).toMatchObject({
    interactionId: child.id,
    body: '<p>Deferred body</p>',
    durationMinutes: 5,
  });
  expect(responseObjectAt(parseResponse(triggerContent), 'triggers', 0)).toHaveProperty(
    'conditionGroups',
  );
});
it('PATCH /api/stories/:storyId renames a story', async () => {
  const story = await createStory('Old title');
  const response = await patchApi(`/api/stories/${story.id}`, { title: 'Renamed title' }, 200);
  expect(responseStringAt(parseResponse(response), 'title')).toBe('Renamed title');
});
it('updates and validates the story-local start date and time', async () => {
  const story = await createStory('Timed story');
  const response = await patchApi(
    `/api/stories/${story.id}`,
    { startDateTime: '2026-07-27T09:30' },
    200,
  );
  expect(responseStringAt(parseResponse(response), 'startDateTime')).toBe('2026-07-27T09:30');
  await patchApi(`/api/stories/${story.id}`, { startDateTime: '2026-02-30T09:30' }, 400);
});
it('DELETE /api/stories/:storyId deletes a story', async () => {
  const story = await createStory('Story to delete');
  await deleteApi(`/api/stories/${story.id}`, 204);
  await getApi(`/api/stories/${story.id}`, 404);
});

type ReaderProgressFixture = {
  storyId: string;
  rootId: string;
  childId: string;
  statId: string;
  itemId: string;
};

async function createReaderProgressItemsAndStats(
  storyId: string,
  rootId: string,
): Promise<Pick<ReaderProgressFixture, 'statId' | 'itemId'>> {
  const definition = await postApi(`/api/stories/${storyId}/stat-definitions`, { name: 'Trust' });
  const character = await postApi(`/api/stories/${storyId}/characters`, { name: 'Mira' });
  const stat = await postApi(
    `/api/stories/${storyId}/characters/${responseStringAt(parseResponse(character), 'character', 'id')}/stats`,
    {
      statDefinitionId: responseStringAt(parseResponse(definition), 'statDefinition', 'id'),
      initialValue: 1,
    },
  );
  const itemDefinition = await postApi(`/api/stories/${storyId}/item-definitions`, { name: 'Key' });
  const item = await postApi(
    `/api/stories/${storyId}/characters/${responseStringAt(parseResponse(character), 'character', 'id')}/items`,
    { itemDefinitionId: responseStringAt(parseResponse(itemDefinition), 'itemDefinition', 'id') },
  );
  const statId = responseStringAt(parseResponse(stat), 'stat', 'id');
  const itemId = responseStringAt(parseResponse(item), 'item', 'id');
  await patchApi(`/api/stories/${storyId}/interactions/${rootId}`, {
    durationMinutes: 15,
    statEffects: [{ statId, operation: 'add', value: 2 }],
    itemEffects: [{ itemId, operation: 'obtain' }],
  });
  return { statId, itemId };
}

async function createReaderProgressFixture(): Promise<ReaderProgressFixture> {
  const story = await createStory('Progress story');
  await patchApi(`/api/stories/${story.id}`, { startDateTime: '2026-07-27T09:00' });
  const root = (await createInteraction(story.id)).interactions[0];
  const childGraph = await createInteraction(story.id, { parentId: root.id });
  const child = required(
    childGraph.interactions.find(({ id }) => id !== root.id),
    'The child interaction was not returned.',
  );
  const entities = await createReaderProgressItemsAndStats(story.id, root.id);
  return { storyId: story.id, rootId: root.id, childId: child.id, ...entities };
}

function expectReaderProgressState(progress: ApiJsonObject, fixture: ReaderProgressFixture): void {
  const state = responseObjectAt(progress, 'state');
  expect(typeof required(state, 'Expected this response value to be present.').randomSeed).toBe(
    'string',
  );
  expect(required(state, 'Expected this response value to be present.').stepStartedAt).toEqual(
    expect.arrayContaining([expect.any(String)]),
  );
  expect(state).toMatchObject({
    version: 4,
    journeyInteractionIds: [fixture.rootId, fixture.childId, fixture.rootId],
    currentInteractionId: fixture.rootId,
    visitedInteractionIds: [fixture.rootId, fixture.childId],
    currentDateTime: '2026-07-27T09:30',
    statValues: { [fixture.statId]: 5 },
    ownedItemIds: [fixture.itemId],
  });
}

async function saveAndExpectReaderProgress(fixture: ReaderProgressFixture): Promise<ApiJsonObject> {
  const { storyId, rootId, childId, itemId } = fixture;
  const invalid = await patchApi(
    `/api/stories/${storyId}/progress`,
    {
      journeyInteractionIds: [rootId, childId, rootId],
      ownedItemIds: [itemId],
      currentDateTime: '2099-01-01T00:00',
      statValues: { forged: 999 },
    },
    400,
  );
  expect(responseValueAt(parseResponse(invalid), 'message')).toEqual(
    expect.arrayContaining([
      'property currentDateTime should not exist',
      'property statValues should not exist',
    ]),
  );
  const progress = await patchApi(`/api/stories/${storyId}/progress`, {
    journeyInteractionIds: [rootId, childId, rootId],
    ownedItemIds: [itemId],
  });
  const parsed = parseResponse(progress);
  expectReaderProgressState(parsed, fixture);
  return parsed;
}

async function expectProgressSaveSlots(storyId: string, manualSaveId: string): Promise<void> {
  const saves = await getApi(`/api/stories/${storyId}/progress/saves`, 200);
  expect(parseResponseArray(saves)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ kind: 'reader-autosave' }),
      expect.objectContaining({ kind: 'simulation-autosave' }),
      expect.objectContaining({ id: manualSaveId, kind: 'manual', name: 'Before the gate' }),
    ]),
  );
}

it('saves, resumes, reconciles, and resets reader progress', async () => {
  const fixture = await createReaderProgressFixture();
  const progress = await saveAndExpectReaderProgress(fixture);
  await expect(
    request(httpServer).get(`/api/stories/${fixture.storyId}/progress`).expect(200),
  ).resolves.toMatchObject({
    body: { progress: { state: responseObjectAt(progress, 'state') } },
  });
  await deleteApi(`/api/stories/${fixture.storyId}/progress`, 204);
  await request(httpServer)
    .get(`/api/stories/${fixture.storyId}/progress`)
    .expect(200)
    .expect({ progress: null });
});
it('keeps reader and simulation autosaves beside shared named saves', async () => {
  const story = await createStory('Save slots story');
  const withRoot = await createInteraction(story.id);
  const root = withRoot.interactions[0];
  const snapshot = { journeyInteractionIds: [root.id], ownedItemIds: [] };
  await patchApi(`/api/stories/${story.id}/progress`, snapshot, 200);
  await patchApi(`/api/stories/${story.id}/progress/simulation`, snapshot, 200);
  const manual = await postApi(
    `/api/stories/${story.id}/progress/saves`,
    { ...snapshot, name: 'Before the gate' },
    201,
  );
  expect(parseResponse(manual)).toMatchObject({ kind: 'manual', name: 'Before the gate' });
  await expectProgressSaveSlots(story.id, responseStringAt(parseResponse(manual), 'id'));
  await request(httpServer)
    .get(`/api/stories/${story.id}/progress/saves/${responseStringAt(parseResponse(manual), 'id')}`)
    .expect(200)
    .expect((response) => {
      expect(responseValueAt(parseResponse(response), 'state', 'journeyInteractionIds')).toEqual([
        root.id,
      ]);
    });
  await request(httpServer)
    .patch(
      `/api/stories/${story.id}/progress/saves/${responseStringAt(parseResponse(manual), 'id')}`,
    )
    .send({ journeyInteractionIds: [], name: 'After debugging' })
    .expect(200)
    .expect((response) => {
      expect(parseResponse(response)).toMatchObject({ name: 'After debugging' });
      expect(responseValueAt(parseResponse(response), 'state', 'journeyInteractionIds')).toEqual(
        [],
      );
    });
  await deleteApi(
    `/api/stories/${story.id}/progress/saves/${responseStringAt(parseResponse(manual), 'id')}`,
    204,
  );
  await getApi(
    `/api/stories/${story.id}/progress/saves/${responseStringAt(parseResponse(manual), 'id')}`,
    404,
  );
});

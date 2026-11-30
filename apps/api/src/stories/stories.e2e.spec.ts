import * as request from 'supertest';
import {
  it,
  createStory,
  createInteraction,
  pool,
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
  type Story,
} from '@paralleax/shared';

it('GET /api/stories lists stories', async () => {
  const response = await getApi('/api/stories', 200);
  expect(parseResponse(response)).toEqual({
    items: [],
    page: 1,
    pageSize: 24,
    totalCount: 0,
    hasMore: false,
  });
});
interface GroupTransferFixture {
  story: Story;
  interactions: [Story['interactions'][number], Story['interactions'][number]];
  openingGroupId: string;
  rootOnlyGroupId: string;
}

async function createGroupTransferFixture(): Promise<GroupTransferFixture> {
  const story = await createStory('Grouped story');
  const withRoot = await createInteraction(story.id);
  const withChild = await createInteraction(story.id, { parentId: withRoot.interactions[0].id });
  const [root, child] = withChild.interactions;
  const opening = await postApi(`/api/stories/${story.id}/groups`, {
    title: 'Opening',
    interactionIds: [root.id, child.id],
  });
  const rootOnly = await postApi(`/api/stories/${story.id}/groups`, {
    title: 'Root only',
    interactionIds: [root.id],
  });
  return {
    story,
    interactions: [root, child],
    openingGroupId: responseStringAt(parseResponse(opening), 'group', 'id'),
    rootOnlyGroupId: responseStringAt(parseResponse(rootOnly), 'group', 'id'),
  };
}

async function transferGroupInteractions(fixture: GroupTransferFixture): Promise<void> {
  const { story, interactions, openingGroupId, rootOnlyGroupId } = fixture;
  const [root, child] = interactions;
  const reloaded = parseResponse(await getApi(`/api/stories/${story.id}`));
  expect(reloaded.groups).toEqual([
    expect.objectContaining({ title: 'Opening', interactionIds: [child.id] }),
    expect.objectContaining({ title: 'Root only', interactionIds: [root.id] }),
  ]);
  expect(reloaded.interactions).toEqual(interactions);
  await patchApi(`/api/stories/${story.id}/groups/${rootOnlyGroupId}`, {
    parentGroupId: openingGroupId,
  });
  await patchApi(`/api/stories/${story.id}/groups/${openingGroupId}`, {
    interactionIds: [root.id, child.id],
  });
  const transferred = parseResponse(await getApi(`/api/stories/${story.id}`));
  expect(responseStringArrayAt(transferred, 'groups', 0, 'interactionIds')).toEqual([
    root.id,
    child.id,
  ]);
  expect(responseObjectAt(transferred, 'groups', 1)).toMatchObject({
    parentGroupId: openingGroupId,
    interactionIds: [],
  });
}

async function undoGroupTransfer(fixture: GroupTransferFixture): Promise<void> {
  const { story, interactions, openingGroupId } = fixture;
  const [root, child] = interactions;
  const undone = parseResponse(await postApi(`/api/stories/${story.id}/history/undo`, {}));
  expect(responseStringArrayAt(undone, 'story', 'groups', 0, 'interactionIds')).toEqual([child.id]);
  expect(responseObjectAt(undone, 'story', 'groups', 1)).toMatchObject({
    parentGroupId: openingGroupId,
    interactionIds: [root.id],
  });
  await postApi(
    `/api/stories/${story.id}/groups`,
    { title: 'Invalid', interactionIds: ['another-story-interaction'] },
    400,
  );
}

it('creates Groups and transfers Interactions without changing reader structure', async () => {
  const fixture = await createGroupTransferFixture();
  await transferGroupInteractions(fixture);
  await undoGroupTransfer(fixture);
});
interface NestedGroupFixture {
  story: Story;
  otherStory: Story;
  interactionId: string;
  parentGroupId: string;
  childGroupId: string;
}

async function createNestedGroupFixture(): Promise<NestedGroupFixture> {
  const story = await createStory('Groups');
  const otherStory = await createStory('Other');
  const interaction = await createInteraction(story.id);
  const interactionId = interaction.interactions[0].id;
  const parent = await postApi(`/api/stories/${story.id}/groups`, {
    title: 'Parent',
    interactionIds: [interactionId],
  });
  const child = await postApi(`/api/stories/${story.id}/groups`, {
    title: 'Child',
    interactionIds: [interactionId],
  });
  const parentGroupId = responseStringAt(parseResponse(parent), 'group', 'id');
  const childGroupId = responseStringAt(parseResponse(child), 'group', 'id');
  await patchApi(`/api/stories/${story.id}/groups/${childGroupId}`, {
    title: 'Renamed',
    parentGroupId,
    interactionIds: [],
  });
  return { story, otherStory, interactionId, parentGroupId, childGroupId };
}

it('validates nested group cycles, ownership, titles, and duplicate interactions', async () => {
  const { story, otherStory, interactionId, parentGroupId, childGroupId } =
    await createNestedGroupFixture();
  await patchApi(
    `/api/stories/${story.id}/groups/${parentGroupId}`,
    { parentGroupId: childGroupId },
    400,
  );
  await patchApi(`/api/stories/${otherStory.id}/groups/${childGroupId}`, { title: 'Foreign' }, 404);
  await patchApi(`/api/stories/${story.id}/groups/${childGroupId}`, { title: '  ' }, 400);
  await patchApi(
    `/api/stories/${story.id}/groups/${childGroupId}`,
    { interactionIds: [interactionId, interactionId] },
    400,
  );
  const loaded = parseResponse(await getApi(`/api/stories/${story.id}`));
  expect(responseObjectAt(loaded, 'groups', 1)).toMatchObject({
    title: 'Renamed',
    parentGroupId,
    interactionIds: [],
  });
});

it('deletes a parent group, supports undo, and cleans groups after interaction deletion', async () => {
  const { story, interactionId, parentGroupId, childGroupId } = await createNestedGroupFixture();
  const loaded = parseResponse(await getApi(`/api/stories/${story.id}`));
  const deleted = parseResponse(
    await deleteApi(`/api/stories/${story.id}/groups/${parentGroupId}`),
  );
  expect(deleted.groupId).toBe(parentGroupId);
  expect(
    responseObjectArrayAt(parseResponse(await getApi(`/api/stories/${story.id}`)), 'groups'),
  ).toEqual([{ id: childGroupId, title: 'Renamed', interactionIds: [] }]);
  const undone = parseResponse(await postApi(`/api/stories/${story.id}/history/undo`, {}));
  expect(responseObjectArrayAt(undone, 'story', 'groups')).toEqual(
    responseObjectArrayAt(loaded, 'groups'),
  );
  await deleteApi(`/api/stories/${story.id}/interactions/${interactionId}`);
  const cleaned = parseResponse(await getApi(`/api/stories/${story.id}`));
  expect(responseStringArrayAt(cleaned, 'groups', 0, 'interactionIds')).toEqual([]);
  expect(responseObjectArrayAt(cleaned, 'groups')).toHaveLength(2);
});
it('persists authored Story history and supports undo and redo', async () => {
  const created = await createStory('Original title');
  await patchApi(`/api/stories/${created.id}`, { title: 'Changed title' }, 200);
  const history = await getApi(`/api/stories/${created.id}/history`, 200);
  expect(parseResponse(history)).toMatchObject({
    canUndo: true,
    canRedo: false,
    entries: [{ kind: 'change', revision: 2, reverted: false }],
  });
  const undone = await request(httpServer)
    .post(`/api/stories/${created.id}/history/undo`)
    .expect(201);
  expect(responseObjectAt(parseResponse(undone), 'story')).toMatchObject({
    title: 'Original title',
    revision: 3,
  });
  expect(responseObjectAt(parseResponse(undone), 'history')).toMatchObject({
    canUndo: false,
    canRedo: true,
  });
  const reloadedHistory = await getApi(`/api/stories/${created.id}/history`, 200);
  expect(parseResponse(reloadedHistory)).toMatchObject({ canUndo: false, canRedo: true });
  const redone = await request(httpServer)
    .post(`/api/stories/${created.id}/history/redo`)
    .expect(201);
  expect(responseObjectAt(parseResponse(redone), 'story')).toMatchObject({
    title: 'Changed title',
    revision: 4,
  });
  expect(responseObjectAt(parseResponse(redone), 'history')).toMatchObject({
    canUndo: true,
    canRedo: false,
  });
});
async function revertHistory(storyId: string, action: 'undo' | 'redo'): Promise<ApiJsonObject> {
  const response = await request(httpServer)
    .post(`/api/stories/${storyId}/history/${action}`)
    .expect(201);
  return responseObjectAt(parseResponse(response), 'story');
}
it('undoes and redoes an Interaction creation from stored history', async () => {
  const story = await createStory();
  const interactionId = (await createInteraction(story.id)).interactions[0].id;
  expect(responseObjectArrayAt(await revertHistory(story.id, 'undo'), 'interactions')).toEqual([]);
  expect(responseObjectArrayAt(await revertHistory(story.id, 'redo'), 'interactions')).toEqual([
    expect.objectContaining({ id: interactionId }),
  ]);
});
it('undoes and redoes clearing an Interaction location', async () => {
  const story = await createStory();
  const interactionId = (await createInteraction(story.id)).interactions[0].id;
  const created = await postApi(`/api/stories/${story.id}/locations`, { name: 'Harbor' }, 201);
  const locationId = responseStringAt(parseResponse(created), 'location', 'id');
  const path = `/api/stories/${story.id}/interactions/${interactionId}`;
  await patchApi(path, { locationId }, 200);
  const cleared = await patchApi(path, { locationId: null }, 200);
  expect(responseObjectAt(parseResponse(cleared), 'interaction')).not.toHaveProperty('locationId');
  const undone = await revertHistory(story.id, 'undo');
  expect(responseObjectAt(undone, 'interactions', 0)).toHaveProperty('locationId', locationId);
  const redone = await revertHistory(story.id, 'redo');
  expect(responseObjectAt(redone, 'interactions', 0)).not.toHaveProperty('locationId');
});
async function recordLegacyLocationClear(
  storyId: string,
  interactionId: string,
  locationId: string,
) {
  // Before Interactions without a location were read back without locationId,
  // clearing a location stored `after: null`; such events remain in production.
  const changes = {
    kind: 'object',
    fields: {
      interactions: {
        kind: 'entities',
        entries: {
          [interactionId]: {
            before: { index: 0 },
            after: { index: 0 },
            delta: {
              kind: 'object',
              fields: {
                locationId: {
                  kind: 'value',
                  beforeExists: true,
                  before: locationId,
                  afterExists: true,
                  after: null,
                },
              },
            },
          },
        },
      },
    },
  };
  await pool.query('UPDATE interactions SET location_id = NULL WHERE id = $1', [interactionId]);
  const revision = await pool.query<{ revision: number }>(
    'UPDATE stories SET revision = revision + 1 WHERE id = $1 RETURNING revision',
    [storyId],
  );
  await pool.query(
    `INSERT INTO story_change_events
       (story_id, actor_user_id, revision, kind, operation, changes, created_at)
     VALUES ($1, 'test-user', $2, 'change', 'interaction.updated', $3::jsonb, now())`,
    [storyId, revision.rows[0].revision, JSON.stringify(changes)],
  );
}
it('undoes and redoes a location clear recorded in the legacy null format', async () => {
  const story = await createStory();
  const interactionId = (await createInteraction(story.id)).interactions[0].id;
  const created = await postApi(`/api/stories/${story.id}/locations`, { name: 'Harbor' }, 201);
  const locationId = responseStringAt(parseResponse(created), 'location', 'id');
  await patchApi(`/api/stories/${story.id}/interactions/${interactionId}`, { locationId }, 200);
  await recordLegacyLocationClear(story.id, interactionId, locationId);
  const undone = await revertHistory(story.id, 'undo');
  expect(responseObjectAt(undone, 'interactions', 0)).toHaveProperty('locationId', locationId);
  const redone = await revertHistory(story.id, 'redo');
  expect(responseObjectAt(redone, 'interactions', 0)).not.toHaveProperty('locationId');
});
it('refuses to undo over a later overlapping collaborator change', async () => {
  const ownerCookie = 'paralleax_session=user-one';
  const collaboratorCookie = 'paralleax_session=user-two';
  const created = await request(httpServer)
    .post('/api/stories')
    .set('Cookie', ownerCookie)
    .send({ title: 'Original title' })
    .expect(201);
  await request(httpServer)
    .patch(`/api/stories/${responseStringAt(parseResponse(created), 'id')}/access`)
    .set('Cookie', ownerCookie)
    .send({ visibility: 'invitation', editPolicy: 'collaborators', commentPolicy: 'editors' })
    .expect(200);
  await request(httpServer)
    .post(`/api/stories/${responseStringAt(parseResponse(created), 'id')}/access/collaborators`)
    .set('Cookie', ownerCookie)
    .send({ email: 'user-two@paralleax.invalid', role: 'editor' })
    .expect(201);
  await request(httpServer)
    .patch(`/api/stories/${responseStringAt(parseResponse(created), 'id')}`)
    .set('Cookie', ownerCookie)
    .send({ title: 'Owner title' })
    .expect(200);
  await request(httpServer)
    .patch(`/api/stories/${responseStringAt(parseResponse(created), 'id')}`)
    .set('Cookie', collaboratorCookie)
    .send({ title: 'Collaborator title' })
    .expect(200);
  await request(httpServer)
    .post(`/api/stories/${responseStringAt(parseResponse(created), 'id')}/history/undo`)
    .set('Cookie', ownerCookie)
    .expect(409);
  const current = await request(httpServer)
    .get(`/api/stories/${responseStringAt(parseResponse(created), 'id')}`)
    .set('Cookie', ownerCookie)
    .expect(200);
  expect(responseStringAt(parseResponse(current), 'title')).toBe('Collaborator title');
});
interface GraphMoveScenario {
  story: Story;
  root: Story['interactions'][number];
  child: Story['interactions'][number];
  trigger: Story['interactions'][number]['triggers'][number];
}

async function createGraphMoveScenario(): Promise<GraphMoveScenario> {
  const story = await createStory('Grouped graph move');
  const rootStory = await createInteraction(story.id);
  const root = rootStory.interactions[0];
  const childStory = await createInteraction(story.id, { parentId: root.id });
  const child = childStory.interactions[1];
  return { story, root, child, trigger: child.triggers[0] };
}

async function recordGroupedGraphMove(scenario: GraphMoveScenario): Promise<void> {
  const { story, root, child, trigger } = scenario;
  const before = parseResponse(await getApi(`/api/stories/${story.id}/history`));
  await patchApi(`/api/stories/${story.id}/graph/positions`, {
    interactionUpdates: [
      { interactionId: root.id, position: { x: 300, y: 200 } },
      { interactionId: child.id, position: { x: 300, y: 500 } },
    ],
    triggerUpdates: [
      { interactionId: child.id, triggerIds: [trigger.id], position: { x: 310, y: 360 } },
    ],
  });
  const after = parseResponse(await getApi(`/api/stories/${story.id}/history`));
  expect(responseObjectArrayAt(after, 'entries')).toHaveLength(
    responseObjectArrayAt(before, 'entries').length + 1,
  );
}

async function undoGroupedGraphMove(scenario: GraphMoveScenario): Promise<void> {
  const { story, root, child, trigger } = scenario;
  const undone = parseResponse(await postApi(`/api/stories/${story.id}/history/undo`, {}));
  expect(undone.story).toBeUndefined();
  expect(typeof responseNumberAt(undone, 'revision')).toBe('number');
  expect(undone).toMatchObject({
    storyId: story.id,
    graphPositions: {
      interactionUpdates: [
        { interactionId: root.id, position: root.position },
        { interactionId: child.id, position: child.position },
      ],
      triggerUpdates: [{ interactionId: child.id, triggerIds: [trigger.id] }],
    },
  });
  const restored = parseResponse(await getApi(`/api/stories/${story.id}`));
  expect(responseObjectAt(restored, 'interactions', 0, 'position')).toEqual(root.position);
  expect(responseObjectAt(restored, 'interactions', 1, 'position')).toEqual(child.position);
  expect(responseValueAt(restored, 'interactions', 1, 'triggers', 0, 'position')).toBeUndefined();
}

it('records one reversible history event for a grouped graph position gesture', async () => {
  const scenario = await createGraphMoveScenario();
  await recordGroupedGraphMove(scenario);
  await undoGroupedGraphMove(scenario);
});
it('POST /api/stories creates a story', async () => {
  const response = await postApi('/api/stories', { title: 'New API story' }, 201);
  expect(parseResponse(response)).toMatchObject({
    title: 'New API story',
    access: { visibility: 'private', editPolicy: 'owner', commentPolicy: 'editors' },
    interactions: [
      {
        title: '',
        body: '',
        position: { x: 80, y: 120 },
        triggers: [{ inputInteractionIds: [], conditionGroups: [{ conditions: [] }] }],
      },
      {
        title: '',
        body: '',
        position: { x: 80, y: 496 },
        triggers: [{ conditionGroups: [{ conditions: [] }] }],
      },
    ],
  });
});
it('POST /api/stories/demo is admin-only and creates the populated demo catalog', async () => {
  await request(httpServer)
    .post('/api/stories/demo')
    .set('Cookie', 'paralleax_session=user-one')
    .send({})
    .expect(403);
  const response = await request(httpServer)
    .post('/api/stories/demo')
    .set('Cookie', 'paralleax_session=admin')
    .send({})
    .expect(201);
  const stories = parseResponseArray(response);
  expect(stories.map(({ title }) => title)).toEqual([
    'Demo 1: paths only',
    'Demo 2: visited interaction conditions',
    'Demo 3: world variables',
    'Demo 4: character stats and simple items',
    'Demo 5: body, equipment, and item stats',
  ]);
  expect(stories.every((story) => typeof story.id === 'string')).toBe(true);
  expect(stories[2].stats).toHaveLength(3);
  expect(
    required(stories[3].characters?.[0], 'Expected this response value to be present.').items,
  ).toHaveLength(2);
  const equippedItems = required(
    required(stories[4].characters?.[0], 'Expected this response value to be present.').items,
    'Expected this response value to be present.',
  );
  expect(equippedItems.some((item) => item.relationshipType === 'equipped')).toBe(true);
  const listResponse = await request(httpServer)
    .get('/api/stories')
    .set('Cookie', 'paralleax_session=admin')
    .expect(200);
  for (const story of stories) {
    expect(responseObjectArrayAt(parseResponse(listResponse), 'items')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: story.id,
          interactionCount: required(
            story.interactions,
            'Expected this response value to be present.',
          ).length,
        }),
      ]),
    );
  }
});

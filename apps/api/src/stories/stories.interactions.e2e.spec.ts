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
  required,
  requiredString,
  responseNumberAt,
  responseObjectArrayAt,
  responseObjectAt,
  responseStringAt,
  responseValueAt,
  type ApiJsonObject,
} from './test/api-json';
import {
} from '@paralleax/shared';

it('POST /api/stories/:storyId/interactions creates a root interaction', async () => {
  const story = await createStory();
  const response = await postApi(
    `/api/stories/${story.id}/interactions`,
    { position: { x: 10, y: 20 } },
    201,
  );
  const result = parseResponse(response);
  expect(result.interaction).toMatchObject({
    title: '',
    position: { x: 10, y: 20 },
  });
  expect(
    required(
      required(result.interaction, 'Expected this response value to be present.').triggers,
      'Expected this response value to be present.',
    )[0].inputInteractionIds,
  ).toEqual([]);
  expect(result.revision).toBe(2);
});

type GraphDecorationFixture = { frame: ApiJsonObject; text: ApiJsonObject };

async function createAndUpdateGraphDecorations(storyId: string): Promise<GraphDecorationFixture> {
  const createdFrame = await postApi(
    `/api/stories/${storyId}/graph-decorations`,
    { kind: 'frame', position: { x: 40, y: 60 }, color: '#123abc' },
    201,
  );
  const frame = responseObjectAt(parseResponse(createdFrame), 'decoration');
  expect(frame).toMatchObject({
    kind: 'frame',
    position: { x: 40, y: 60 },
    color: '#123abc',
    width: 420,
    height: 240,
  });
  const updated = await patchApi(
    `/api/stories/${storyId}/graph-decorations/${requiredString(frame.id, 'The frame id is missing.')}`,
    { position: { x: 80, y: 90 }, width: 560, height: 300 },
  );
  expect(responseObjectAt(parseResponse(updated), 'decoration')).toMatchObject({
    kind: 'frame',
    position: { x: 80, y: 90 },
    width: 560,
    height: 300,
  });
  const createdText = await postApi(`/api/stories/${storyId}/graph-decorations`, {
    kind: 'text',
    position: { x: 120, y: 140 },
    text: 'Act one',
    color: '#654321',
    fontSize: 48,
    fontFamily: 'serif',
    fontWeight: 'bold',
    fontStyle: 'italic',
  });
  const text = responseObjectAt(parseResponse(createdText), 'decoration');
  expect(text).toMatchObject({
    kind: 'text',
    text: 'Act one',
    fontSize: 48,
    fontFamily: 'serif',
    fontWeight: 'bold',
    fontStyle: 'italic',
  });
  return { frame, text };
}

it('creates, updates, persists, and deletes visual graph decorations', async () => {
  const story = await createStory();
  const interactionGraph = await createInteraction(story.id, { position: { x: 10, y: 20 } });
  const { frame, text } = await createAndUpdateGraphDecorations(story.id);
  const loaded = await getApi(`/api/stories/${story.id}`, 200);
  expect(responseObjectArrayAt(parseResponse(loaded), 'graphDecorations')).toHaveLength(2);
  expect(responseObjectArrayAt(parseResponse(loaded), 'interactions')).toEqual(
    interactionGraph.interactions,
  );
  const deletion = await deleteApi(
    `/api/stories/${story.id}/graph-decorations/${requiredString(frame.id, 'The frame id is missing.')}`,
    200,
  );
  expect(typeof responseNumberAt(parseResponse(deletion), 'revision')).toBe('number');
  expect(typeof responseStringAt(parseResponse(deletion), 'updatedAt')).toBe('string');
  expect(parseResponse(deletion)).toMatchObject({
    decorationId: requiredString(frame.id, 'The frame id is missing.'),
  });
  expect(parseResponse(deletion)).not.toHaveProperty('interactions');
  const afterDelete = await getApi(`/api/stories/${story.id}`, 200);
  expect(responseObjectArrayAt(parseResponse(afterDelete), 'graphDecorations')).toEqual([text]);
});
it('POST /api/stories/:storyId/interactions creates a child interaction linked to its parent', async () => {
  const story = await createStory();
  const withRoot = await createInteraction(story.id);
  const parent = withRoot.interactions[0];
  const response = await postApi(
    `/api/stories/${story.id}/interactions`,
    { parentId: parent.id, position: { x: 100, y: 120 } },
    201,
  );
  const result = parseResponse(response);
  expect(
    required(
      required(result.interaction, 'Expected this response value to be present.').triggers,
      'Expected this response value to be present.',
    )[0].inputInteractionIds,
  ).toEqual([parent.id]);
});
it('PATCH /api/stories/:storyId/interactions/:interactionId updates an interaction', async () => {
  const story = await createStory();
  const withInteraction = await createInteraction(story.id);
  const interaction = withInteraction.interactions[0];
  const response = await patchApi(
    `/api/stories/${story.id}/interactions/${interaction.id}`,
    {
      title: 'Renamed interaction',
      body: 'New content',
      position: { x: 42, y: 84 },
      durationMinutes: 45,
    },
    200,
  );
  expect(responseObjectAt(parseResponse(response), 'interaction')).toMatchObject({
    id: interaction.id,
    title: 'Renamed interaction',
    body: 'New content',
    position: { x: 42, y: 84 },
    durationMinutes: 45,
  });
  await patchApi(
    `/api/stories/${story.id}/interactions/${interaction.id}`,
    { durationMinutes: -1 },
    400,
  );
  const clearedTitle = await patchApi(
    `/api/stories/${story.id}/interactions/${interaction.id}`,
    { title: '' },
    200,
  );
  expect(parseResponse(clearedTitle)).toMatchObject({ interaction: { title: '' } });
});
it('keeps persisted title and content when PATCH updates only an interaction position', async () => {
  const story = await createStory();
  const withInteraction = await createInteraction(story.id);
  const interaction = withInteraction.interactions[0];
  await patchApi(
    `/api/stories/${story.id}/interactions/${interaction.id}`,
    { position: { x: 240, y: 360 } },
    200,
  );
  const response = await getApi(`/api/stories/${story.id}`, 200);
  expect(responseObjectAt(parseResponse(response), 'interactions', 0)).toMatchObject({
    id: interaction.id,
    title: interaction.title,
    body: interaction.body,
    position: { x: 240, y: 360 },
  });
});
it('serializes concurrent partial updates without losing either field', async () => {
  const story = await createStory();
  const withInteraction = await createInteraction(story.id);
  const interaction = withInteraction.interactions[0];
  const path = `/api/stories/${story.id}/interactions/${interaction.id}`;
  await Promise.all([
    request(httpServer).patch(path).send({ title: 'Concurrent title' }).expect(200),
    request(httpServer).patch(path).send({ body: 'Concurrent content' }).expect(200),
  ]);
  const response = await getApi(`/api/stories/${story.id}`, 200);
  expect(responseObjectAt(parseResponse(response), 'interactions', 0)).toMatchObject({
    title: 'Concurrent title',
    body: 'Concurrent content',
  });
});
it('rejects null interaction titles and positions but normalizes a null body', async () => {
  const story = await createStory();
  const withInteraction = await createInteraction(story.id);
  const interaction = withInteraction.interactions[0];
  const path = `/api/stories/${story.id}/interactions/${interaction.id}`;
  await patchApi(path, { title: null }, 400);
  await patchApi(path, { position: null }, 400);
  const response = await patchApi(path, { body: null }, 200);
  expect(responseObjectAt(parseResponse(response), 'interaction')).toMatchObject({
    title: interaction.title,
    body: '',
    position: interaction.position,
  });
});
it('rejects an over-quota edit atomically with a stable 422 response, while allowing deletion', async () => {
  const story = await createStory();
  const first = await createInteraction(story.id);
  const second = await createInteraction(story.id);
  const previous = process.env.PARALLEAX_STORY_QUOTA_INTERACTIONS;
  process.env.PARALLEAX_STORY_QUOTA_INTERACTIONS = '1';
  try {
    const rejected = await postApi(`/api/stories/${story.id}/interactions`, {}, 422);
    expect(parseResponse(rejected)).toMatchObject({
      code: 'STORY_QUOTA_EXCEEDED',
      details: { resource: 'interactions', limit: 1, current: 2, attempted: 3 },
    });
    const unchanged = await getApi(`/api/stories/${story.id}`, 200);
    expect(responseObjectArrayAt(parseResponse(unchanged), 'interactions')).toHaveLength(2);
    expect(responseNumberAt(parseResponse(unchanged), 'revision')).toBe(second.revision);
    await deleteApi(`/api/stories/${story.id}/interactions/${first.interactions[0].id}`, 200);
    const reduced = await getApi(`/api/stories/${story.id}`, 200);
    expect(responseObjectArrayAt(parseResponse(reduced), 'interactions')).toHaveLength(1);
    const undo = await request(httpServer)
      .post(`/api/stories/${story.id}/history/undo`)
      .expect(422);
    expect(parseResponse(undo)).toMatchObject({
      code: 'STORY_QUOTA_EXCEEDED',
      details: { resource: 'interactions', limit: 1, current: 1, attempted: 2 },
    });
    const afterUndo = await getApi(`/api/stories/${story.id}`, 200);
    expect(parseResponse(afterUndo)).toMatchObject({
      revision: responseNumberAt(parseResponse(reduced), 'revision'),
    });
    expect(responseObjectArrayAt(parseResponse(afterUndo), 'interactions')).toHaveLength(1);
  } finally {
    if (previous === undefined) {
      delete process.env.PARALLEAX_STORY_QUOTA_INTERACTIONS;
    } else {
      process.env.PARALLEAX_STORY_QUOTA_INTERACTIONS = previous;
    }
  }
});
it('rejects an over-quota ChoiceScript import without creating a Story', async () => {
  const previous = process.env.PARALLEAX_STORY_QUOTA_INTERACTIONS;
  process.env.PARALLEAX_STORY_QUOTA_INTERACTIONS = '1';
  try {
    const rejected = await postApi(
      '/api/stories/imports/choicescript',
      {
        files: [
          {
            name: 'startup.txt',
            content:
              '*title Quota import\nOpening.\n*choice\n  #Continue\n    Ending.\n    *ending',
          },
        ],
      },
      422,
    );
    expect(parseResponse(rejected)).toMatchObject({
      code: 'STORY_QUOTA_EXCEEDED',
      details: { resource: 'interactions', limit: 1, current: 0 },
    });
    expect(responseNumberAt(parseResponse(rejected), 'details', 'attempted')).toBeGreaterThan(1);
    const stories = await getApi('/api/stories', 200);
    expect(responseNumberAt(parseResponse(stories), 'totalCount')).toBe(0);
  } finally {
    if (previous === undefined) {
      delete process.env.PARALLEAX_STORY_QUOTA_INTERACTIONS;
    } else {
      process.env.PARALLEAX_STORY_QUOTA_INTERACTIONS = previous;
    }
  }
});
it('rejects redo when it would restore an over-quota entity', async () => {
  const story = await createStory();
  await createInteraction(story.id);
  await createInteraction(story.id);
  await request(httpServer).post(`/api/stories/${story.id}/history/undo`).expect(201);
  const previous = process.env.PARALLEAX_STORY_QUOTA_INTERACTIONS;
  process.env.PARALLEAX_STORY_QUOTA_INTERACTIONS = '1';
  try {
    const before = await getApi(`/api/stories/${story.id}`, 200);
    const rejected = await request(httpServer)
      .post(`/api/stories/${story.id}/history/redo`)
      .expect(422);
    expect(parseResponse(rejected)).toMatchObject({
      code: 'STORY_QUOTA_EXCEEDED',
      details: { resource: 'interactions', limit: 1, current: 1, attempted: 2 },
    });
    const after = await getApi(`/api/stories/${story.id}`, 200);
    expect(parseResponse(after)).toMatchObject({
      revision: responseNumberAt(parseResponse(before), 'revision'),
    });
    expect(responseObjectArrayAt(parseResponse(after), 'interactions')).toHaveLength(1);
  } finally {
    if (previous === undefined) {
      delete process.env.PARALLEAX_STORY_QUOTA_INTERACTIONS;
    } else {
      process.env.PARALLEAX_STORY_QUOTA_INTERACTIONS = previous;
    }
  }
});
it('sanitizes rich interaction content while preserving supported media', async () => {
  const story = await createStory();
  const withInteraction = await createInteraction(story.id);
  const interaction = withInteraction.interactions[0];
  const body =
    '<h2>Arrival</h2><p><strong>Hello</strong></p>' +
    '<img src="https://media.example/scene.gif" onerror="alert(1)">' +
    '<video src="https://media.example/scene.mp4"></video>' +
    '<div data-conditional-text-target="next" onclick="alert(1)">' +
    '<button type="button" contenteditable="false" data-conditional-text-link="next">Next</button>' +
    '<p>Conditional clue</p></div>' +
    `<span data-interaction-link-target="${interaction.id}">Continue</span>` +
    '<span data-stat-value="score" data-stat-item="item-1" onclick="alert(1)"></span>' +
    '<iframe src="https://www.youtube-nocookie.com/embed/video-1"></iframe>' +
    '<iframe src="https://evil.example/embed"></iframe><script>alert(1)</script>';
  const response = await patchApi(
    `/api/stories/${story.id}/interactions/${interaction.id}`,
    { body },
    200,
  );
  const sanitized = responseValueAt(parseResponse(response), 'interaction', 'body');
  expect(sanitized).toContain('<h2>Arrival</h2>');
  expect(sanitized).toContain('https://media.example/scene.gif');
  expect(sanitized).toContain('https://media.example/scene.mp4');
  expect(sanitized).toContain('data-conditional-text-target="next"');
  expect(sanitized).toContain('data-conditional-text-link="next"');
  expect(sanitized).toContain(`data-interaction-link-target="${interaction.id}"`);
  expect(sanitized).toContain('data-stat-value="score"');
  expect(sanitized).toContain('data-stat-item="item-1"');
  expect(sanitized).not.toContain('onclick');
  expect(sanitized).toContain('https://www.youtube-nocookie.com/embed/video-1');
  expect(sanitized).not.toContain('onerror');
  expect(sanitized).not.toContain('evil.example');
  expect(sanitized).not.toContain('<script');
});
it('DELETE /api/stories/:storyId/interactions/:interactionId deletes an interaction and turns orphaned triggers into root triggers', async () => {
  const story = await createStory();
  const withParent = await createInteraction(story.id);
  const parent = withParent.interactions[0];
  const withChild = await createInteraction(story.id, { parentId: parent.id });
  const child = required(
    withChild.interactions.find((item) => item.id !== parent.id),
    'The child interaction was not returned.',
  );
  const response = await deleteApi(`/api/stories/${story.id}/interactions/${parent.id}`, 200);
  expect(typeof responseNumberAt(parseResponse(response), 'revision')).toBe('number');
  expect(typeof responseStringAt(parseResponse(response), 'updatedAt')).toBe('string');
  expect(parseResponse(response)).toMatchObject({
    interactionId: parent.id,
  });
  expect(parseResponse(response)).not.toHaveProperty('interactions');
  const afterDelete = await getApi(`/api/stories/${story.id}`, 200);
  expect(responseObjectArrayAt(parseResponse(afterDelete), 'interactions')).toHaveLength(1);
  expect(responseStringAt(parseResponse(afterDelete), 'interactions', 0, 'id')).toBe(child.id);
  expect(
    responseObjectAt(parseResponse(afterDelete), 'interactions', 0, 'triggers', 0),
  ).toMatchObject({
    inputInteractionIds: [],
    conditionGroups: [{ conditions: [] }],
  });
});
it('DELETE /api/stories/:storyId/interactions/:interactionId keeps triggers that still have other inputs', async () => {
  const story = await createStory();
  const withFirstParent = await createInteraction(story.id);
  const firstParent = withFirstParent.interactions[0];
  const withSecondParent = await createInteraction(story.id);
  const secondParent = required(
    withSecondParent.interactions.find((item) => item.id !== firstParent.id),
    'The second parent interaction was not returned.',
  );
  const withChild = await createInteraction(story.id, { parentId: firstParent.id });
  const child = required(
    withChild.interactions.find(
      (item) => item.id !== firstParent.id && item.id !== secondParent.id,
    ),
    'The child interaction was not returned.',
  );
  const trigger = child.triggers[0];
  await patchApi(
    `/api/stories/${story.id}/interactions/${child.id}/triggers/${trigger.id}`,
    {
      inputInteractionIds: [firstParent.id, secondParent.id],
      conditions: [{ interactionId: firstParent.id, hasBeenVisited: true }],
    },
    200,
  );
  const response = await deleteApi(`/api/stories/${story.id}/interactions/${firstParent.id}`, 200);
  expect(parseResponse(response)).toMatchObject({
    interactionId: firstParent.id,
  });
  const afterDelete = await getApi(`/api/stories/${story.id}`, 200);
  const updatedChild = required(
    responseObjectArrayAt(parseResponse(afterDelete), 'interactions').find(
      (item) => item.id === child.id,
    ),
    'The child interaction was not found after deletion.',
  );
  expect(updatedChild.triggers).toHaveLength(1);
  expect(
    required(updatedChild.triggers, 'Expected this response value to be present.')[0]
      .inputInteractionIds,
  ).toEqual([secondParent.id]);
  expect(
    required(updatedChild.triggers, 'Expected this response value to be present.')[0]
      .conditionGroups,
  ).toEqual([expect.objectContaining({ conditions: [] })]);
});
it('POST /api/stories/:storyId/interactions/:interactionId/triggers adds a trigger', async () => {
  const story = await createStory();
  const withInteraction = await createInteraction(story.id);
  const interaction = withInteraction.interactions[0];
  const response = await request(httpServer)
    .post(`/api/stories/${story.id}/interactions/${interaction.id}/triggers`)
    .expect(201);
  const result = parseResponse(response);
  expect(result.interactionId).toBe(interaction.id);
  expect(result.trigger).toMatchObject({
    inputInteractionIds: [],
    conditionGroups: [{ conditions: [] }],
    appearanceProbability: 100,
  });
});
it('PATCH /api/stories/:storyId/interactions/:interactionId/triggers/:triggerId updates a trigger', async () => {
  const story = await createStory();
  const withParent = await createInteraction(story.id);
  const parent = withParent.interactions[0];
  const withChild = await createInteraction(story.id, { parentId: parent.id });
  const child = required(
    withChild.interactions.find((item) => item.id !== parent.id),
    'The child interaction was not returned.',
  );
  const trigger = child.triggers[0];
  const response = await patchApi(
    `/api/stories/${story.id}/interactions/${child.id}/triggers/${trigger.id}`,
    {
      inputInteractionIds: [parent.id, parent.id],
      conditions: [{ interactionId: parent.id, hasBeenVisited: true }],
      timerSeconds: 0,
    },
    200,
  );
  const result = parseResponse(response);
  expect(result.interactionId).toBe(child.id);
  expect(
    required(result.trigger, 'Expected this response value to be present.').inputInteractionIds,
  ).toEqual([parent.id]);
  expect(
    required(
      required(result.trigger, 'Expected this response value to be present.').conditionGroups,
      'Expected this response value to be present.',
    )[0].conditions,
  ).toEqual([{ interactionId: parent.id, hasBeenVisited: true }]);
  expect(required(result.trigger, 'Expected this response value to be present.').timerSeconds).toBe(
    0,
  );
  await patchApi(
    `/api/stories/${story.id}/interactions/${child.id}/triggers/${trigger.id}`,
    { timerSeconds: -1 },
    400,
  );
  const cleared = await patchApi(
    `/api/stories/${story.id}/interactions/${child.id}/triggers/${trigger.id}`,
    { timerSeconds: null },
    200,
  );
  expect(responseValueAt(parseResponse(cleared), 'trigger', 'timerSeconds')).toBeNull();
});
it('updates only a trigger canvas position without changing its narrative rules', async () => {
  const story = await createStory();
  const withParent = await createInteraction(story.id);
  const parent = withParent.interactions[0];
  const withChild = await createInteraction(story.id, { parentId: parent.id });
  const child = required(
    withChild.interactions.find((item) => item.id !== parent.id),
    'The child interaction was not returned.',
  );
  const trigger = child.triggers[0];
  const response = await patchApi(
    `/api/stories/${story.id}/interactions/${child.id}/triggers/${trigger.id}`,
    { position: { x: 245, y: 180 } },
    200,
  );
  const result = parseResponse(response);
  expect(result.trigger).toEqual({
    ...trigger,
    position: { x: 245, y: 180 },
  });
});
it('stores several temporal dates, weekdays, and time slots on a trigger', async () => {
  const story = await createStory();
  const graph = await createInteraction(story.id);
  const interaction = graph.interactions[0];
  const trigger = interaction.triggers[0];
  const temporal = {
    dates: ['2026-08-15'],
    dateRanges: [{ startDate: '2026-09-01', endDate: '2026-09-03' }],
    weekdays: ['monday', 'tuesday'],
    timeSlots: [
      { startTime: '09:00', endTime: '12:00' },
      { startTime: '22:00', endTime: '02:00' },
    ],
  };
  const response = await patchApi(
    `/api/stories/${story.id}/interactions/${interaction.id}/triggers/${trigger.id}`,
    { inputInteractionIds: [], conditions: [{ temporal }] },
    200,
  );
  expect(
    responseObjectArrayAt(parseResponse(response), 'trigger', 'conditionGroups', 0, 'conditions'),
  ).toEqual([{ temporal }]);
  await patchApi(
    `/api/stories/${story.id}/interactions/${interaction.id}/triggers/${trigger.id}`,
    {
      inputInteractionIds: [],
      conditions: [{ temporal: { timeSlots: [{ startTime: '09:00', endTime: '09:00' }] } }],
    },
    400,
  );
});
it('rejects trigger references to interactions from another story', async () => {
  const first = await createStory('First story');
  const firstGraph = await createInteraction(first.id);
  const target = firstGraph.interactions[0];
  const second = await createStory('Second story');
  const secondGraph = await createInteraction(second.id);
  const foreign = secondGraph.interactions[0];
  await patchApi(
    `/api/stories/${first.id}/interactions/${target.id}/triggers/${target.triggers[0].id}`,
    {
      inputInteractionIds: [foreign.id],
      conditions: [{ interactionId: foreign.id, hasBeenVisited: true }],
    },
    400,
  );
});

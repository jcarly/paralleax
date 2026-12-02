import { expect, it } from 'vitest';
import { api } from './api';
import {
  assertApiCallSequence,
  createApiFetchMock,
  jsonResponse,
  type ApiCallExpectation,
} from './test/apiTestSupport';

const fetchMock = createApiFetchMock();
const story = {
  id: 'story-1',
  title: 'Story',
  interactions: [],
  createdAt: 'now',
  updatedAt: 'now',
};
const mutationMetadata = { revision: 1, updatedAt: 'now' };
const storyHistory = { entries: [], canUndo: false, canRedo: false };
const storyHistoryMutation = { story, history: storyHistory };
const emptyResponse = () => jsonResponse('', { status: 204 });
const storyPage = () =>
  jsonResponse({ items: [], page: 1, pageSize: 24, totalCount: 0, hasMore: false });
const runtimeBootstrap = () =>
  jsonResponse({
    id: 'story-1',
    title: 'Story',
    createdAt: 'now',
    updatedAt: 'now',
    contextCounts: {
      locations: 0,
      characters: 0,
      statDefinitions: 0,
      statAssignments: 0,
      itemDefinitions: 0,
      itemInstances: 0,
      groups: 0,
      graphDecorations: 0,
    },
    interactionCount: 0,
    triggerCount: 0,
  });
const runtimeContextPage = (page = 1, pageSize = 50) =>
  jsonResponse({
    revision: 1,
    page,
    pageSize,
    hasMore: false,
    locations: [],
    characters: [],
    statDefinitions: [],
    statAssignments: [],
    itemDefinitions: [],
    itemInstances: [],
    groups: [],
    graphDecorations: [],
  });
const runtimeSlice = () =>
  jsonResponse({
    revision: 1,
    page: 1,
    pageSize: 100,
    totalOptionCount: 0,
    hasMore: false,
    optionInteractionIds: [],
    interactionReferences: [],
    interactions: [],
  });
const readerProgress = () =>
  jsonResponse({
    state: {
      version: 1,
      journeyInteractionIds: [],
      currentInteractionId: null,
      visitedInteractionIds: [],
      currentDateTime: '2000-01-03T08:00',
      currentLocationId: null,
      statValues: {},
      ownedItemIds: [],
    },
    updatedAt: 'now',
  });
const storyCalls = [
  {
    request: () => api.renameStory('story-1', 'Renamed'),
    path: '/api/stories/story-1',
    init: { method: 'PATCH', body: JSON.stringify({ title: 'Renamed' }) },
    response: jsonResponse(story),
  },
  {
    request: () => api.updateStory('story-1', { startDateTime: '2026-07-27T09:30' }),
    path: '/api/stories/story-1',
    init: { method: 'PATCH', body: JSON.stringify({ startDateTime: '2026-07-27T09:30' }) },
    response: jsonResponse(story),
  },
  {
    request: () =>
      api.updateStoryGraphPositions('story-1', {
        interactionUpdates: [{ interactionId: 'interaction-1', position: { x: 100, y: 200 } }],
        triggerUpdates: [],
      }),
    path: '/api/stories/story-1/graph/positions',
    init: {
      method: 'PATCH',
      body: JSON.stringify({
        interactionUpdates: [{ interactionId: 'interaction-1', position: { x: 100, y: 200 } }],
        triggerUpdates: [],
      }),
    },
    response: jsonResponse(mutationMetadata),
  },
  {
    request: () => api.getStoryHistory('story-1'),
    path: '/api/stories/story-1/history',
    response: jsonResponse(storyHistory),
  },
  {
    request: () => api.undoStoryChange('story-1'),
    path: '/api/stories/story-1/history/undo',
    init: { method: 'POST' },
    response: jsonResponse(storyHistoryMutation),
  },
  {
    request: () => api.redoStoryChange('story-1'),
    path: '/api/stories/story-1/history/redo',
    init: { method: 'POST' },
    response: jsonResponse(storyHistoryMutation),
  },
  {
    request: () => api.deleteStory('story-1'),
    path: '/api/stories/story-1',
    init: { method: 'DELETE' },
    response: emptyResponse(),
  },
] satisfies readonly ApiCallExpectation[];

const interactionCalls = [
  {
    request: () => api.listStories(),
    path: '/api/stories?page=1&pageSize=24&filter=all&sort=updated',
    response: storyPage(),
  },
  {
    request: () => api.listStories({ page: 2, query: 'forest', filter: 'editable', sort: 'title' }),
    path: '/api/stories?page=2&pageSize=24&filter=editable&sort=title&query=forest',
    response: jsonResponse({ items: [], page: 2, pageSize: 24, totalCount: 0, hasMore: false }),
  },
  {
    request: () => api.listPublicStories(),
    path: '/api/stories/public?page=1&pageSize=24&filter=all&sort=updated',
    response: storyPage(),
  },
  {
    request: () => api.getStory('story-1'),
    path: '/api/stories/story-1',
    response: jsonResponse(story),
  },
  {
    request: () => api.getStoryRuntimeBootstrap('story-1'),
    path: '/api/stories/story-1/runtime',
    response: runtimeBootstrap(),
  },
  {
    request: () => api.getStoryRuntimeContextPage('story-1', 2, 50),
    path: '/api/stories/story-1/runtime/context?page=2&pageSize=50',
    response: runtimeContextPage(2, 50),
  },
  {
    request: () =>
      api.getStoryRuntimeSlice('story-1', {
        currentInteractionId: 'interaction-1',
        interactionIds: ['interaction-1'],
      }),
    path: '/api/stories/story-1/runtime/slice',
    init: {
      method: 'POST',
      body: JSON.stringify({
        currentInteractionId: 'interaction-1',
        interactionIds: ['interaction-1'],
        page: 1,
        pageSize: 100,
      }),
    },
    response: runtimeSlice(),
  },
  {
    request: () =>
      api.saveReaderProgress('story-1', {
        journeyInteractionIds: ['interaction-1', 'interaction-1'],
        ownedItemIds: ['item-1'],
      }),
    path: '/api/stories/story-1/progress',
    init: {
      method: 'PATCH',
      body: JSON.stringify({
        journeyInteractionIds: ['interaction-1', 'interaction-1'],
        ownedItemIds: ['item-1'],
      }),
    },
    response: readerProgress(),
  },
  {
    request: () => api.deleteReaderProgress('story-1'),
    path: '/api/stories/story-1/progress',
    init: { method: 'DELETE' },
    response: emptyResponse(),
  },
  {
    request: () =>
      api.createInteraction('story-1', { parentId: 'parent-1', position: { x: 1, y: 2 } }),
    path: '/api/stories/story-1/interactions',
    init: {
      method: 'POST',
      body: JSON.stringify({ parentId: 'parent-1', position: { x: 1, y: 2 } }),
    },
    response: jsonResponse(story),
  },
  {
    request: () => api.updateInteraction('story-1', 'interaction-1', { title: 'Title' }),
    path: '/api/stories/story-1/interactions/interaction-1',
    init: { method: 'PATCH', body: JSON.stringify({ title: 'Title' }) },
    response: jsonResponse(story),
  },
  {
    request: () => api.deleteInteraction('story-1', 'interaction-1'),
    path: '/api/stories/story-1/interactions/interaction-1',
    init: { method: 'DELETE' },
    response: jsonResponse({ ...mutationMetadata, interactionId: 'interaction-1' }),
  },
  {
    request: () =>
      api.addTrigger('story-1', 'interaction-1', {
        inputInteractionIds: ['source-1'],
        conditions: [{ interactionId: 'source-1', hasBeenVisited: true }],
      }),
    path: '/api/stories/story-1/interactions/interaction-1/triggers',
    init: {
      method: 'POST',
      body: JSON.stringify({
        inputInteractionIds: ['source-1'],
        conditions: [{ interactionId: 'source-1', hasBeenVisited: true }],
      }),
    },
    response: jsonResponse(story),
  },
  {
    request: () =>
      api.updateTrigger('story-1', 'interaction-1', 'trigger-1', {
        inputInteractionIds: ['source-1'],
        conditions: [{ interactionId: 'source-1', hasBeenVisited: true }],
      }),
    path: '/api/stories/story-1/interactions/interaction-1/triggers/trigger-1',
    init: {
      method: 'PATCH',
      body: JSON.stringify({
        inputInteractionIds: ['source-1'],
        conditions: [{ interactionId: 'source-1', hasBeenVisited: true }],
      }),
    },
    response: jsonResponse(story),
  },
  {
    request: () => api.deleteTrigger('story-1', 'interaction-1', 'trigger-1'),
    path: '/api/stories/story-1/interactions/interaction-1/triggers/trigger-1',
    init: { method: 'DELETE' },
    response: jsonResponse({
      ...mutationMetadata,
      interactionId: 'interaction-1',
      triggerId: 'trigger-1',
      triggerRemoved: true,
    }),
  },
  {
    request: () => api.createLocation('story-1', { name: 'Harbor', description: '' }),
    path: '/api/stories/story-1/locations',
    init: { method: 'POST', body: JSON.stringify({ name: 'Harbor', description: '' }) },
    response: jsonResponse({
      ...mutationMetadata,
      location: { id: 'location-1', name: 'Harbor', description: '' },
    }),
  },
  {
    request: () => api.updateLocation('story-1', 'location-1', { name: 'Old harbor' }),
    path: '/api/stories/story-1/locations/location-1',
    init: { method: 'PATCH', body: JSON.stringify({ name: 'Old harbor' }) },
    response: jsonResponse({
      ...mutationMetadata,
      location: { id: 'location-1', name: 'Old harbor', description: '' },
    }),
  },
  {
    request: () => api.createCharacter('story-1', { name: 'Mira', description: '' }),
    path: '/api/stories/story-1/characters',
    init: { method: 'POST', body: JSON.stringify({ name: 'Mira', description: '' }) },
    response: jsonResponse({
      ...mutationMetadata,
      character: { id: 'character-1', name: 'Mira', description: '' },
    }),
  },
  {
    request: () => api.updateCharacter('story-1', 'character-1', { name: 'Mira Vale' }),
    path: '/api/stories/story-1/characters/character-1',
    init: { method: 'PATCH', body: JSON.stringify({ name: 'Mira Vale' }) },
    response: jsonResponse({
      ...mutationMetadata,
      character: { id: 'character-1', name: 'Mira Vale', description: '' },
    }),
  },
  {
    request: () => api.createStatDefinition('story-1', { name: 'Trust' }),
    path: '/api/stories/story-1/stat-definitions',
    init: { method: 'POST', body: JSON.stringify({ name: 'Trust' }) },
    response: jsonResponse({
      ...mutationMetadata,
      statDefinition: { id: 'definition-1', name: 'Trust' },
    }),
  },
  {
    request: () => api.updateStatDefinition('story-1', 'definition-1', { name: 'Confidence' }),
    path: '/api/stories/story-1/stat-definitions/definition-1',
    init: { method: 'PATCH', body: JSON.stringify({ name: 'Confidence' }) },
    response: jsonResponse({
      ...mutationMetadata,
      statDefinition: { id: 'definition-1', name: 'Confidence' },
    }),
  },
  {
    request: () =>
      api.createCharacterStat('story-1', 'character-1', {
        statDefinitionId: 'definition-1',
        initialValue: 2,
      }),
    path: '/api/stories/story-1/characters/character-1/stats',
    init: {
      method: 'POST',
      body: JSON.stringify({ statDefinitionId: 'definition-1', initialValue: 2 }),
    },
    response: jsonResponse({
      ...mutationMetadata,
      characterId: 'character-1',
      stat: { id: 'stat-1', statDefinitionId: 'definition-1', initialValue: 2 },
    }),
  },
  {
    request: () => api.updateCharacterStat('story-1', 'character-1', 'stat-1', { initialValue: 3 }),
    path: '/api/stories/story-1/characters/character-1/stats/stat-1',
    init: { method: 'PATCH', body: JSON.stringify({ initialValue: 3 }) },
    response: jsonResponse({
      ...mutationMetadata,
      characterId: 'character-1',
      stat: { id: 'stat-1', statDefinitionId: 'definition-1', initialValue: 3 },
    }),
  },
  {
    request: () =>
      api.createItemDefinition('story-1', { name: 'Key', description: 'A brass key.' }),
    path: '/api/stories/story-1/item-definitions',
    init: { method: 'POST', body: JSON.stringify({ name: 'Key', description: 'A brass key.' }) },
    response: jsonResponse({
      ...mutationMetadata,
      itemDefinition: { id: 'item-definition-1', name: 'Key', description: 'A brass key.' },
    }),
  },
  {
    request: () =>
      api.updateItemDefinition('story-1', 'item-definition-1', { name: 'Archive key' }),
    path: '/api/stories/story-1/item-definitions/item-definition-1',
    init: { method: 'PATCH', body: JSON.stringify({ name: 'Archive key' }) },
    response: jsonResponse({
      ...mutationMetadata,
      itemDefinition: { id: 'item-definition-1', name: 'Archive key', description: 'A brass key.' },
    }),
  },
  {
    request: () =>
      api.createCharacterItem('story-1', 'character-1', { itemDefinitionId: 'item-definition-1' }),
    path: '/api/stories/story-1/characters/character-1/items',
    init: { method: 'POST', body: JSON.stringify({ itemDefinitionId: 'item-definition-1' }) },
    response: jsonResponse({
      ...mutationMetadata,
      characterId: 'character-1',
      item: { id: 'item-1', itemDefinitionId: 'item-definition-1' },
    }),
  },
  {
    request: () =>
      api.moveItemInstance('story-1', 'item-1', {
        parentItemId: 'bag-1',
        relationshipType: 'contained',
      }),
    path: '/api/stories/story-1/items/item-1/placement',
    init: {
      method: 'PATCH',
      body: JSON.stringify({ parentItemId: 'bag-1', relationshipType: 'contained' }),
    },
    response: jsonResponse(story),
  },
] satisfies readonly ApiCallExpectation[];

it('calls story endpoints with JSON headers and bodies', async () => {
  fetchMock.mockResolvedValue(jsonResponse(story));
  await expect(api.createStory('New')).resolves.toEqual(story);
  expect(fetchMock).toHaveBeenLastCalledWith('/api/stories', {
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
    body: JSON.stringify({ title: 'New' }),
  });
  fetchMock.mockResolvedValueOnce(jsonResponse([story]));
  await expect(api.createDemoStories()).resolves.toEqual([story]);
  expect(fetchMock).toHaveBeenLastCalledWith('/api/stories/demo', {
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
    body: JSON.stringify({}),
  });
  await assertApiCallSequence(fetchMock, storyCalls);
});

it('calls interaction and trigger endpoints', async () => {
  fetchMock.mockResolvedValue(jsonResponse(story));
  fetchMock.mockResolvedValueOnce(jsonResponse({ progress: null }));
  await expect(api.getReaderProgress('story-1')).resolves.toBeNull();
  expect(fetchMock).toHaveBeenLastCalledWith('/api/stories/story-1/progress', {
    headers: { 'Content-Type': 'application/json' },
  });
  await assertApiCallSequence(fetchMock, interactionCalls);
});

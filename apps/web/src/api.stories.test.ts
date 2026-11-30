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
const storyCalls = [
  {
    request: () => api.renameStory('story-1', 'Renamed'),
    path: '/api/stories/story-1',
    init: { method: 'PATCH', body: JSON.stringify({ title: 'Renamed' }) },
  },
  {
    request: () => api.updateStory('story-1', { startDateTime: '2026-07-27T09:30' }),
    path: '/api/stories/story-1',
    init: { method: 'PATCH', body: JSON.stringify({ startDateTime: '2026-07-27T09:30' }) },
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
  },
  { request: () => api.getStoryHistory('story-1'), path: '/api/stories/story-1/history' },
  {
    request: () => api.undoStoryChange('story-1'),
    path: '/api/stories/story-1/history/undo',
    init: { method: 'POST' },
  },
  {
    request: () => api.redoStoryChange('story-1'),
    path: '/api/stories/story-1/history/redo',
    init: { method: 'POST' },
  },
  {
    request: () => api.deleteStory('story-1'),
    path: '/api/stories/story-1',
    init: { method: 'DELETE' },
  },
] satisfies readonly ApiCallExpectation[];

const interactionCalls = [
  {
    request: () => api.listStories(),
    path: '/api/stories?page=1&pageSize=24&filter=all&sort=updated',
  },
  {
    request: () => api.listStories({ page: 2, query: 'forest', filter: 'editable', sort: 'title' }),
    path: '/api/stories?page=2&pageSize=24&filter=editable&sort=title&query=forest',
  },
  {
    request: () => api.listPublicStories(),
    path: '/api/stories/public?page=1&pageSize=24&filter=all&sort=updated',
  },
  { request: () => api.getStory('story-1'), path: '/api/stories/story-1' },
  { request: () => api.getStoryRuntimeBootstrap('story-1'), path: '/api/stories/story-1/runtime' },
  {
    request: () => api.getStoryRuntimeContextPage('story-1', 2, 50),
    path: '/api/stories/story-1/runtime/context?page=2&pageSize=50',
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
  },
  {
    request: () => api.deleteReaderProgress('story-1'),
    path: '/api/stories/story-1/progress',
    init: { method: 'DELETE' },
  },
  {
    request: () =>
      api.createInteraction('story-1', { parentId: 'parent-1', position: { x: 1, y: 2 } }),
    path: '/api/stories/story-1/interactions',
    init: {
      method: 'POST',
      body: JSON.stringify({ parentId: 'parent-1', position: { x: 1, y: 2 } }),
    },
  },
  {
    request: () => api.updateInteraction('story-1', 'interaction-1', { title: 'Title' }),
    path: '/api/stories/story-1/interactions/interaction-1',
    init: { method: 'PATCH', body: JSON.stringify({ title: 'Title' }) },
  },
  {
    request: () => api.deleteInteraction('story-1', 'interaction-1'),
    path: '/api/stories/story-1/interactions/interaction-1',
    init: { method: 'DELETE' },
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
  },
  {
    request: () => api.deleteTrigger('story-1', 'interaction-1', 'trigger-1'),
    path: '/api/stories/story-1/interactions/interaction-1/triggers/trigger-1',
    init: { method: 'DELETE' },
  },
  {
    request: () => api.createLocation('story-1', { name: 'Harbor', description: '' }),
    path: '/api/stories/story-1/locations',
    init: { method: 'POST', body: JSON.stringify({ name: 'Harbor', description: '' }) },
  },
  {
    request: () => api.updateLocation('story-1', 'location-1', { name: 'Old harbor' }),
    path: '/api/stories/story-1/locations/location-1',
    init: { method: 'PATCH', body: JSON.stringify({ name: 'Old harbor' }) },
  },
  {
    request: () => api.createCharacter('story-1', { name: 'Mira', description: '' }),
    path: '/api/stories/story-1/characters',
    init: { method: 'POST', body: JSON.stringify({ name: 'Mira', description: '' }) },
  },
  {
    request: () => api.updateCharacter('story-1', 'character-1', { name: 'Mira Vale' }),
    path: '/api/stories/story-1/characters/character-1',
    init: { method: 'PATCH', body: JSON.stringify({ name: 'Mira Vale' }) },
  },
  {
    request: () => api.createStatDefinition('story-1', { name: 'Trust' }),
    path: '/api/stories/story-1/stat-definitions',
    init: { method: 'POST', body: JSON.stringify({ name: 'Trust' }) },
  },
  {
    request: () => api.updateStatDefinition('story-1', 'definition-1', { name: 'Confidence' }),
    path: '/api/stories/story-1/stat-definitions/definition-1',
    init: { method: 'PATCH', body: JSON.stringify({ name: 'Confidence' }) },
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
  },
  {
    request: () => api.updateCharacterStat('story-1', 'character-1', 'stat-1', { initialValue: 3 }),
    path: '/api/stories/story-1/characters/character-1/stats/stat-1',
    init: { method: 'PATCH', body: JSON.stringify({ initialValue: 3 }) },
  },
  {
    request: () =>
      api.createItemDefinition('story-1', { name: 'Key', description: 'A brass key.' }),
    path: '/api/stories/story-1/item-definitions',
    init: { method: 'POST', body: JSON.stringify({ name: 'Key', description: 'A brass key.' }) },
  },
  {
    request: () =>
      api.updateItemDefinition('story-1', 'item-definition-1', { name: 'Archive key' }),
    path: '/api/stories/story-1/item-definitions/item-definition-1',
    init: { method: 'PATCH', body: JSON.stringify({ name: 'Archive key' }) },
  },
  {
    request: () =>
      api.createCharacterItem('story-1', 'character-1', { itemDefinitionId: 'item-definition-1' }),
    path: '/api/stories/story-1/characters/character-1/items',
    init: { method: 'POST', body: JSON.stringify({ itemDefinitionId: 'item-definition-1' }) },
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

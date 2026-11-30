import { expect, it } from 'vitest';
import {
  deleteInteractionFromStory,
  deleteGraphDecorationFromStory,
  deleteTriggerInStory,
  buildReaderProgressState,
  getAvailableInteractions,
  mergeServerStory,
  normalizeTriggerInputIds,
  updateTriggerInStory,
  updateGraphDecorationInStory,
} from './index.js';
import {
  storyFixture,
} from './story-operations.fixtures.js';

it('updates and deletes graph decorations without changing narrative interactions', () => {
  const story = storyFixture();
  story.graphDecorations = [
    {
      id: 'frame-1',
      kind: 'frame',
      position: { x: 20, y: 30 },
      color: '#5b6ee1',
      width: 420,
      height: 240,
    },
    {
      id: 'text-1',
      kind: 'text',
      position: { x: 40, y: 50 },
      color: '#273043',
      text: 'Act one',
      fontSize: 32,
      fontFamily: 'sans',
      fontWeight: 'normal',
      fontStyle: 'normal',
    },
  ];
  const interactions = structuredClone(story.interactions);

  const updated = updateGraphDecorationInStory(story, 'text-1', {
    text: 'Opening act',
    fontSize: 44,
    fontWeight: 'bold',
    position: { x: 90, y: 110 },
    width: 999,
  });
  const deleted = deleteGraphDecorationFromStory(updated, 'frame-1');

  expect(deleted.graphDecorations).toEqual([
    {
      id: 'text-1',
      kind: 'text',
      position: { x: 90, y: 110 },
      color: '#273043',
      text: 'Opening act',
      fontSize: 44,
      fontFamily: 'sans',
      fontWeight: 'bold',
      fontStyle: 'normal',
    },
  ]);
  expect(deleted.interactions).toEqual(interactions);
});

it('keeps graph decorations out of reader availability and replay state', () => {
  const plain = storyFixture();
  const decorated = structuredClone(plain);
  decorated.graphDecorations = [
    {
      id: 'frame-1',
      kind: 'frame',
      position: { x: 0, y: 0 },
      color: '#5b6ee1',
      width: 420,
      height: 240,
    },
  ];

  expect(getAvailableInteractions(decorated, 'root', ['root'])).toEqual(
    getAvailableInteractions(plain, 'root', ['root']),
  );
  expect(buildReaderProgressState(decorated, ['root', 'middle'])).toEqual(
    buildReaderProgressState(plain, ['root', 'middle']),
  );
});

it('deduplicates trigger inputs when updating a trigger', () => {
  const updated = updateTriggerInStory(storyFixture(), 'end', 'trigger-end', {
    inputInteractionIds: ['root', 'root', 'middle'],
    conditions: [],
  });

  expect(updated.interactions[2].triggers[0].inputInteractionIds).toEqual(['root', 'middle']);
});

it('updates only a trigger canvas position when given a position patch', () => {
  const updated = updateTriggerInStory(storyFixture(), 'middle', 'trigger-middle', {
    position: { x: 240, y: 315 },
  });

  expect(updated.interactions[1].triggers[0]).toEqual({
    id: 'trigger-middle',
    inputInteractionIds: ['root'],
    conditionGroups: [{ id: 'trigger-middle', conditions: [] }],
    appearanceProbability: 100,
    timerSeconds: null,
    position: { x: 240, y: 315 },
  });
});

it('removes only the requested trigger from its output interaction', () => {
  const story = storyFixture();
  story.interactions[2].triggers.push({
    id: 'trigger-alt',
    inputInteractionIds: ['middle'],
    conditions: [],
  });

  const updated = deleteTriggerInStory(story, 'end', 'trigger-end');

  expect(updated.interactions[2].triggers).toEqual([
    { id: 'trigger-alt', inputInteractionIds: ['middle'], conditions: [] },
  ]);
});

it('turns the last trigger of an interaction into a root trigger', () => {
  const updated = deleteTriggerInStory(storyFixture(), 'middle', 'trigger-middle');

  expect(updated.interactions[1].triggers).toEqual([
    {
      id: 'trigger-middle',
      inputInteractionIds: [],
      conditionGroups: [{ id: 'trigger-middle', conditions: [] }],
      appearanceProbability: 100,
      timerSeconds: null,
    },
  ]);
});

it('keeps triggers as root triggers when deleting their only input interaction', () => {
  const story = storyFixture();
  story.groups = [
    { id: 'group-1', title: 'Beginning', interactionIds: ['root', 'middle'] },
    { id: 'group-2', title: 'Shared', interactionIds: ['root'] },
  ];
  const updated = deleteInteractionFromStory(story, 'root');

  expect(updated.interactions.map((item) => item.id)).toEqual(['middle', 'end']);
  expect(updated.interactions[0].triggers).toEqual([
    {
      id: 'trigger-middle',
      inputInteractionIds: [],
      conditionGroups: [{ id: 'trigger-middle', conditions: [] }],
      appearanceProbability: 100,
      timerSeconds: null,
    },
  ]);
  expect(updated.interactions[1].triggers[0].inputInteractionIds).toEqual(['middle']);
  expect(updated.interactions[1].triggers[0].conditionGroups).toEqual([
    { id: 'trigger-end', conditions: [] },
  ]);
  expect(updated.interactions[1].triggers[0].appearanceProbability).toBe(100);
  expect(updated.groups).toEqual([
    { id: 'group-1', title: 'Beginning', interactionIds: ['middle'] },
    { id: 'group-2', title: 'Shared', interactionIds: [] },
  ]);
});

it('does not restore locally deleted triggers from stale server stories', () => {
  const story = storyFixture();
  story.interactions[1].triggers.push({
    id: 'trigger-middle-alt',
    inputInteractionIds: [],
    conditions: [],
  });
  const current = deleteTriggerInStory(story, 'middle', 'trigger-middle');
  const staleIncoming = structuredClone(story);

  const merged = mergeServerStory(current, staleIncoming, undefined, {
    deletedTriggerIds: new Set(['trigger-middle']),
  });

  expect(merged.interactions[1].triggers).toEqual([
    { id: 'trigger-middle-alt', inputInteractionIds: [], conditions: [] },
  ]);
});

it('does not replace a newer local revision with an older complete Story response', () => {
  const current = storyFixture();
  current.revision = 3;
  current.title = 'Latest title';
  current.interactions.push({
    id: 'new-child',
    title: 'New child',
    body: '',
    position: { x: 0, y: 400 },
    triggers: [{ id: 'new-child-trigger', inputInteractionIds: ['middle'], conditions: [] }],
  });
  const staleIncoming = storyFixture();
  staleIncoming.revision = 2;
  staleIncoming.title = 'Older response';

  expect(mergeServerStory(current, staleIncoming)).toBe(current);
});

it('does not restore locally deleted trigger inputs from stale server stories', () => {
  const current = updateTriggerInStory(storyFixture(), 'middle', 'trigger-middle', {
    inputInteractionIds: [],
    conditions: [],
  });
  const staleIncoming = storyFixture();

  const merged = mergeServerStory(current, staleIncoming, undefined, {
    deletedTriggerInputKeys: new Set(['trigger-middle:root']),
  });

  expect(merged.interactions[1].triggers).toEqual([
    { id: 'trigger-middle', inputInteractionIds: [], conditions: [] },
  ]);
});

it('preserves local triggers when merging interaction-only saves', () => {
  const story = storyFixture();
  story.interactions[1].triggers.push({
    id: 'trigger-middle-alt',
    inputInteractionIds: [],
    conditions: [],
  });
  const current = deleteTriggerInStory(story, 'middle', 'trigger-middle');
  const staleIncoming = structuredClone(story);
  staleIncoming.interactions[1].position = { x: 445, y: 275 };

  const merged = mergeServerStory(
    current,
    staleIncoming,
    {
      interactionId: 'middle',
      patch: { position: { x: 445, y: 275 } },
    },
    { preserveCurrentTriggers: true },
  );

  expect(merged.interactions[1].position).toEqual({ x: 445, y: 275 });
  expect(merged.interactions[1].triggers).toEqual([
    { id: 'trigger-middle-alt', inputInteractionIds: [], conditions: [] },
  ]);
});

it('normalizes trigger inputs without changing their first-seen order', () => {
  expect(normalizeTriggerInputIds(['b', 'a', 'b', 'c'])).toEqual(['b', 'a', 'c']);
});

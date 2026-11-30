import { expect, it } from 'vitest';
import { storySchema } from './apiResponseSchemas.base';

const validStory = {
  id: 'story-1',
  title: 'Story',
  interactions: [
    {
      id: 'interaction-1',
      title: '',
      body: '',
      position: { x: 0, y: 0 },
      locationId: null,
      statEffects: [{ statId: 'stat-1', operation: 'set', value: false }],
      itemEffects: [{ itemDefinitionId: 'item-1', operation: 'obtain' }],
      triggers: [
        {
          id: 'trigger-1',
          inputInteractionIds: [],
          conditions: [{ interactionId: 'interaction-1', hasBeenVisited: false }],
          timerSeconds: 0,
        },
      ],
    },
  ],
  locations: [{ id: 'location-1', name: '', description: '', items: [] }],
  characters: [
    {
      id: 'character-1',
      name: '',
      description: '',
      isPlayable: false,
      stats: [{ id: 'assignment-1', statDefinitionId: 'stat-1', initialValue: false }],
      items: [{ id: 'instance-1', itemDefinitionId: 'item-1' }],
    },
  ],
  stats: [{ id: 'story-assignment-1', statDefinitionId: 'stat-1', initialValue: 0 }],
  statDefinitions: [{ id: 'stat-1', name: '', valueType: 'boolean' }],
  itemDefinitions: [{ id: 'item-1', name: '', description: '' }],
  groups: [{ id: 'group-1', title: '', interactionIds: ['interaction-1'] }],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function withServerMetadata<Value extends object>(value: Value) {
  return { ...value, serverMetadata: true };
}

function temporalConditionWithServerMetadata() {
  return withServerMetadata({
    temporal: withServerMetadata({
      dates: [],
      dateRanges: [withServerMetadata({ startDate: '', endDate: '' })],
      weekdays: [],
      timeSlots: [withServerMetadata({ startTime: '', endTime: '' })],
    }),
  });
}

function conditionGroupWithServerMetadata() {
  return withServerMetadata({
    id: 'condition-group-1',
    conditions: [withServerMetadata({ statId: 'stat-1', operator: 'eq', value: false })],
  });
}

function triggerWithServerMetadata() {
  return withServerMetadata({
    ...validStory.interactions[0].triggers[0],
    timerSeconds: null,
    conditions: [temporalConditionWithServerMetadata()],
    conditionGroups: [conditionGroupWithServerMetadata()],
  });
}

function interactionWithServerMetadata() {
  return withServerMetadata({
    ...validStory.interactions[0],
    statEffects: [withServerMetadata({ statId: 'stat-1', operation: 'set', value: 0 })],
    itemEffects: [withServerMetadata({ itemDefinitionId: 'item-1', operation: 'obtain' })],
    conditionalTextBlocks: [
      withServerMetadata({
        id: 'conditional-text-1',
        conditions: [withServerMetadata({ interactionId: 'interaction-1', hasBeenVisited: false })],
      }),
    ],
    triggers: [triggerWithServerMetadata()],
  });
}

function locationWithServerMetadata() {
  return withServerMetadata({
    ...validStory.locations[0],
    stats: [
      withServerMetadata({ id: 'location-stat', statDefinitionId: 'stat-1', initialValue: 0 }),
    ],
    items: [withServerMetadata({ id: 'location-item', itemDefinitionId: 'item-1' })],
  });
}

function characterWithServerMetadata() {
  return withServerMetadata({
    ...validStory.characters[0],
    stats: [
      withServerMetadata({ id: 'character-stat', statDefinitionId: 'stat-1', initialValue: false }),
    ],
    items: [withServerMetadata({ id: 'character-item', itemDefinitionId: 'item-1' })],
  });
}

function storyWithAdditionalResponseProperties() {
  return withServerMetadata({
    ...validStory,
    traceId: 'request-1',
    interactions: [interactionWithServerMetadata()],
    locations: [locationWithServerMetadata()],
    characters: [characterWithServerMetadata()],
    stats: [withServerMetadata({ id: 'story-stat', statDefinitionId: 'stat-1', initialValue: 0 })],
    statDefinitions: [
      withServerMetadata({
        id: 'stat-1',
        name: '',
        valueType: 'boolean',
        category: '',
        changePerHour: 0,
      }),
    ],
    itemDefinitions: [
      withServerMetadata({
        id: 'item-1',
        name: '',
        description: '',
        stats: [
          withServerMetadata({ id: 'item-stat', statDefinitionId: 'stat-1', initialValue: 0 }),
        ],
      }),
    ],
    groups: [withServerMetadata({ id: 'group-1', title: '', interactionIds: ['interaction-1'] })],
    graphDecorations: [
      withServerMetadata({
        id: 'frame-1',
        kind: 'frame',
        position: withServerMetadata({ x: 0, y: 0 }),
        color: '',
        width: 0,
        height: 0,
      }),
    ],
  });
}

function expectNoServerMetadata(value: unknown) {
  if (Array.isArray(value)) {
    for (const entry of value) {
      expectNoServerMetadata(entry);
    }
    return;
  }
  if (typeof value !== 'object' || value === null) {
    return;
  }
  expect(value).not.toHaveProperty('serverMetadata');
  for (const entry of Object.values(value)) {
    expectNoServerMetadata(entry);
  }
}

it('strips additive HTTP response properties at every Story level', () => {
  const parsed = storySchema.safeParse(storyWithAdditionalResponseProperties());

  expect(parsed.success).toBe(true);
  if (parsed.success) {
    expect(parsed.data).not.toHaveProperty('traceId');
    expectNoServerMetadata(parsed.data);
    expect(parsed.data).toMatchObject({
      title: 'Story',
      interactions: [
        {
          title: '',
          body: '',
          position: { x: 0, y: 0 },
          statEffects: [{ value: 0 }],
          conditionalTextBlocks: [{ conditions: [{ hasBeenVisited: false }] }],
          triggers: [
            {
              timerSeconds: null,
              conditions: [
                { temporal: { dates: [], dateRanges: [{ startDate: '', endDate: '' }] } },
              ],
              conditionGroups: [{ conditions: [{ value: false }] }],
            },
          ],
        },
      ],
      locations: [{ name: '', stats: [{ initialValue: 0 }], items: [{}] }],
      characters: [{ name: '', isPlayable: false, stats: [{ initialValue: false }], items: [{}] }],
      stats: [{ initialValue: 0 }],
      statDefinitions: [{ name: '', category: '', changePerHour: 0 }],
      itemDefinitions: [{ name: '', description: '', stats: [{ initialValue: 0 }] }],
      groups: [{ title: '' }],
      graphDecorations: [{ position: { x: 0, y: 0 }, color: '', width: 0, height: 0 }],
    });
  }
});

it('still rejects malformed required nested Story properties', () => {
  const interactionWithoutPosition = Object.fromEntries(
    Object.entries(validStory.interactions[0]).filter(([property]) => property !== 'position'),
  );

  expect(
    storySchema.safeParse({
      ...validStory,
      interactions: [interactionWithoutPosition],
    }).success,
  ).toBe(false);
});

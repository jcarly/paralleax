import { expect } from 'vitest';
import {
  buildReaderProgressState,
  getAvailableInteractions,
  getItemDefinitionIdForInstance,
  getItemOwnerIdForInstance,
  getJourneyStatValues,
  type Story,
} from './index.js';

export function storyFixture(): Story {
  return {
    id: 'story-1',
    title: 'Story',
    createdAt: '2026-07-14T08:00:00.000Z',
    updatedAt: '2026-07-14T08:00:00.000Z',
    interactions: [
      {
        id: 'root',
        title: 'Root',
        body: 'Start',
        position: { x: 80, y: 120 },
        triggers: [{ id: 'trigger-root', inputInteractionIds: [], conditions: [] }],
      },
      {
        id: 'middle',
        title: 'Middle',
        body: 'Middle body',
        position: { x: 80, y: 270 },
        triggers: [{ id: 'trigger-middle', inputInteractionIds: ['root'], conditions: [] }],
      },
      {
        id: 'end',
        title: 'End',
        body: 'End body',
        position: { x: 80, y: 420 },
        triggers: [
          {
            id: 'trigger-end',
            inputInteractionIds: ['root', 'middle'],
            conditions: [{ interactionId: 'root', hasBeenVisited: true }],
          },
        ],
      },
    ],
  };
}

export function typedStatsFixture(): Story {
  const story = storyFixture();
  story.statDefinitions = [
    { id: 'score-definition', name: 'Score', valueType: 'number', changePerHour: 2 },
    { id: 'open-definition', name: 'Door open', valueType: 'boolean' },
    { id: 'name-definition', name: 'Alias', valueType: 'string' },
  ];
  story.stats = [
    { id: 'score', statDefinitionId: 'score-definition', initialValue: 2 },
    { id: 'door-open', statDefinitionId: 'open-definition', initialValue: false },
    { id: 'alias', statDefinitionId: 'name-definition', initialValue: 'Mira' },
  ];
  story.interactions[0].statEffects = [
    { statId: 'score', operation: 'add', value: 3 },
    { statId: 'door-open', operation: 'set', value: true },
  ];
  story.interactions[0].durationMinutes = 30;
  story.interactions[1].triggers[0].conditions = [
    { statId: 'door-open', operator: 'eq', value: true },
    { statId: 'alias', operator: 'neq', value: 'Unknown' },
  ];
  return story;
}

export function expectTypedStatConditions(story: Story): void {
  const values = getJourneyStatValues(story, ['root']);
  expect(values).toEqual({ score: 6, 'door-open': true, alias: 'Mira' });
  const available = getAvailableInteractions(story, 'root', ['root'], null, [], values);
  expect(available).toContainEqual(story.interactions[1]);

  story.interactions[1].triggers[0].conditions = [{ statId: 'missing', operator: 'eq', value: 0 }];
  expect(getAvailableInteractions(story, 'root', ['root'], null, [], values)).not.toContain(
    story.interactions[1],
  );
}

export function independentItemStatFixture(): Story {
  const story = storyFixture();
  story.statDefinitions = [{ id: 'charge-definition', name: 'Charge', valueType: 'number' }];
  story.itemDefinitions = [
    {
      id: 'battery-definition',
      name: 'Battery',
      description: '',
      stats: [{ id: 'battery-charge', statDefinitionId: 'charge-definition', initialValue: 10 }],
    },
  ];
  story.stats = [{ id: 'bonus', statDefinitionId: 'charge-definition', initialValue: 2 }];
  story.characters = [
    {
      id: 'mira',
      name: 'Mira',
      description: '',
      items: [
        { id: 'battery-1', itemDefinitionId: 'battery-definition' },
        { id: 'battery-2', itemDefinitionId: 'battery-definition' },
      ],
    },
  ];
  story.interactions[0].statEffects = [
    {
      statId: 'battery-charge',
      itemId: 'battery-1',
      operation: 'set',
      expression: '@{bonus} + @{battery-charge|battery-2}',
    },
  ];
  return story;
}

export function expectIndependentItemStatReplay(story: Story): void {
  const progress = buildReaderProgressState(story, ['root']);
  expect(progress.itemStatValues).toEqual({
    'battery-1': { 'battery-charge': 12 },
    'battery-2': { 'battery-charge': 10 },
  });
  story.interactions[0].statEffects = [
    { statId: 'battery-charge', itemId: 'battery-1', operation: 'set', value: 7 },
    { statId: 'bonus', operation: 'set', expression: '@{battery-charge|battery-1} * 2' },
    {
      statId: 'battery-charge',
      itemId: 'battery-2',
      operation: 'set',
      expression: '@{bonus} + @{battery-charge|battery-1}',
    },
  ];
  const ordered = buildReaderProgressState(story, ['root']);
  expect(ordered.statValues).toEqual({ bonus: 14 });
  expect(ordered.itemStatValues).toEqual({
    'battery-1': { 'battery-charge': 7 },
    'battery-2': { 'battery-charge': 21 },
  });
  expect(getJourneyStatValues(story, ['root'])).toEqual(ordered.statValues);
}

export function targetedItemStatFixture(): Story {
  const story = storyFixture();
  story.statDefinitions = [{ id: 'durability-definition', name: 'Durability' }];
  story.itemDefinitions = [
    {
      id: 'key-definition',
      name: 'Key',
      description: '',
      stats: [
        { id: 'key-durability', statDefinitionId: 'durability-definition', initialValue: 10 },
      ],
    },
  ];
  story.characters = [
    {
      id: 'mira',
      name: 'Mira',
      description: '',
      items: [
        { id: 'key-1', itemDefinitionId: 'key-definition' },
        { id: 'key-2', itemDefinitionId: 'key-definition' },
      ],
    },
  ];
  return story;
}

export function expectTargetedItemStatConditions(story: Story): void {
  const itemStatValues = {
    'key-1': { 'key-durability': 6 },
    'key-2': { 'key-durability': 2 },
  };
  story.interactions[1].triggers[0].conditions = [
    { statId: 'key-durability', itemId: 'key-1', operator: 'gte', value: 5 },
  ];
  expect(
    getAvailableInteractions(story, 'root', ['root'], null, [], {}, undefined, [], itemStatValues),
  ).toContain(story.interactions[1]);

  story.interactions[1].triggers[0].conditions = [
    { statId: 'key-durability', itemId: 'key-2', operator: 'gte', value: 5 },
  ];
  expect(
    getAvailableInteractions(story, 'root', ['root'], null, [], {}, undefined, [], itemStatValues),
  ).not.toContain(story.interactions[1]);
}

export function readerProgressFixture(): Story {
  const story = storyFixture();
  story.startDateTime = '2026-07-27T09:00';
  story.interactions[0].durationMinutes = 15;
  story.interactions[0].locationId = 'harbor';
  story.characters = [
    {
      id: 'mira',
      name: 'Mira',
      description: '',
      stats: [{ id: 'trust', statDefinitionId: 'trust-definition', initialValue: 1 }],
      items: [{ id: 'key-1', itemDefinitionId: 'key-definition' }],
    },
  ];
  story.interactions[0].statEffects = [{ statId: 'trust', operation: 'add', value: 2 }];
  story.interactions[0].itemEffects = [{ itemId: 'key-1', operation: 'obtain' }];
  story.statDefinitions = [
    { id: 'trust-definition', name: 'Trust', changePerHour: 0 },
    { id: 'durability-definition', name: 'Durability', changePerHour: -2 },
  ];
  story.itemDefinitions = [
    {
      id: 'key-definition',
      name: 'Key',
      description: '',
      stats: [
        {
          id: 'key-durability',
          statDefinitionId: 'durability-definition',
          initialValue: 10,
        },
      ],
    },
  ];
  story.interactions[0].statEffects = [
    { statId: 'trust', operation: 'add', value: 2 },
    { itemId: 'key-1', statId: 'key-durability', operation: 'add', value: 3 },
  ];
  return story;
}

export function addCharacterRootedItems(story: Story): void {
  story.characters = [
    {
      id: 'mira',
      name: 'Mira',
      description: '',
      items: [
        { id: 'backpack-1', itemDefinitionId: 'backpack-definition' },
        {
          id: 'key-1',
          itemDefinitionId: 'key-definition',
          parentItemId: 'backpack-1',
          relationshipType: 'contained',
        },
        {
          id: 'charm-1',
          itemDefinitionId: 'charm-definition',
          parentItemId: 'key-1',
          relationshipType: 'attached',
        },
        {
          id: 'orphan-1',
          itemDefinitionId: 'orphan-definition',
          parentItemId: 'missing-parent',
          relationshipType: 'contained',
        },
      ],
    },
  ];
}

export function addCharacterRootedItemDefinitions(story: Story): void {
  story.itemDefinitions = [
    {
      id: 'backpack-definition',
      name: 'Backpack',
      description: '',
      stats: [
        { id: 'backpack-durability', statDefinitionId: 'durability-definition', initialValue: 20 },
      ],
    },
    {
      id: 'key-definition',
      name: 'Key',
      description: '',
      stats: [
        { id: 'key-durability', statDefinitionId: 'durability-definition', initialValue: 10 },
      ],
    },
    {
      id: 'charm-definition',
      name: 'Charm',
      description: '',
      stats: [
        { id: 'charm-durability', statDefinitionId: 'durability-definition', initialValue: 5 },
      ],
    },
    {
      id: 'orphan-definition',
      name: 'Orphan',
      description: '',
      stats: [
        { id: 'orphan-durability', statDefinitionId: 'durability-definition', initialValue: 1 },
      ],
    },
  ];
}

export function characterRootedItemFixture(): Story {
  const story = storyFixture();
  story.statDefinitions = [
    { id: 'durability-definition', name: 'Durability', valueType: 'number' },
  ];
  addCharacterRootedItems(story);
  addCharacterRootedItemDefinitions(story);
  story.interactions[0].itemEffects = [{ itemId: 'key-1', operation: 'obtain' }];
  return story;
}

export function expectCharacterRootedItems(story: Story): void {
  const progress = buildReaderProgressState(story, ['root']);
  expect(getItemDefinitionIdForInstance(story, 'key-1')).toBe('key-definition');
  expect(getItemDefinitionIdForInstance(story, 'charm-1')).toBe('charm-definition');
  expect(getItemDefinitionIdForInstance(story, 'orphan-1')).toBeUndefined();
  expect(getItemOwnerIdForInstance(story, 'key-1')).toBe('mira');
  expect(getItemOwnerIdForInstance(story, 'charm-1')).toBe('mira');
  expect(getItemOwnerIdForInstance(story, 'orphan-1')).toBeUndefined();
  expect(progress.ownedItemIds).toEqual(['key-1']);
  expect(progress.itemStatValues).toEqual({
    'backpack-1': { 'backpack-durability': 20 },
    'key-1': { 'key-durability': 10 },
    'charm-1': { 'charm-durability': 5 },
  });
}

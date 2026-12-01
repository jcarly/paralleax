import { expect, it } from 'vitest';
import {
  addStoryMinutes,
  buildReaderProgressState,
  getJourneyStatValues,
  getJourneyDateTime,
  getAvailableInteractions,
  getInputReachableInteractions,
  getItemDefinitionIdForInstance,
  getItemOwnerIdForInstance,
  getTriggerConditionFailures,
} from './index.js';
import {
  storyFixture,
  typedStatsFixture,
  expectTypedStatConditions,
  independentItemStatFixture,
  expectIndependentItemStatReplay,
  targetedItemStatFixture,
  expectTargetedItemStatConditions,
  readerProgressFixture,
  characterRootedItemFixture,
  expectCharacterRootedItems,
} from './story-operations.fixtures.js';

it('keeps inputless triggers without conditions available only at story start', () => {
  const story = storyFixture();

  expect(getAvailableInteractions(story, null, []).map((item) => item.id)).toEqual(['root']);
  expect(getAvailableInteractions(story, 'root', ['root']).map((item) => item.id)).toEqual([
    'middle',
    'end',
  ]);
});

it('evaluates inputless triggers with conditions during reading', () => {
  const story = storyFixture();
  story.interactions.push({
    id: 'contextual',
    title: 'Contextual',
    body: 'Available after root without a direct input.',
    position: { x: 320, y: 270 },
    triggers: [
      {
        id: 'trigger-contextual',
        inputInteractionIds: [],
        conditions: [{ interactionId: 'root', hasBeenVisited: true }],
      },
    ],
  });

  expect(getAvailableInteractions(story, null, []).map((item) => item.id)).toEqual(['root']);
  expect(
    getAvailableInteractions(story, 'middle', ['root', 'middle']).map((item) => item.id),
  ).toEqual(['end', 'contextual']);
});

it('evaluates not-visited interaction conditions', () => {
  const story = storyFixture();
  story.interactions[1].triggers[0].conditions = [{ interactionId: 'end', hasBeenVisited: false }];

  expect(getAvailableInteractions(story, 'root', ['root']).map(({ id }) => id)).toContain('middle');
  expect(
    getAvailableInteractions(story, 'root', ['root', 'end']).map(({ id }) => id),
  ).not.toContain('middle');
});

it('deduplicates interactions made available by several eligible triggers', () => {
  const story = storyFixture();
  story.interactions[2].triggers.push({
    id: 'trigger-end-contextual',
    inputInteractionIds: [],
    conditions: [{ interactionId: 'middle', hasBeenVisited: true }],
  });

  expect(
    getAvailableInteractions(story, 'middle', ['root', 'middle']).map((item) => item.id),
  ).toEqual(['end']);
});

it('lists input-reachable interactions without applying trigger conditions', () => {
  const story = storyFixture();
  story.interactions.push({
    id: 'unrelated',
    title: 'Unrelated',
    body: 'Not reachable from the current input.',
    position: { x: 320, y: 270 },
    triggers: [
      {
        id: 'trigger-unrelated',
        inputInteractionIds: ['end'],
        conditions: [],
      },
    ],
  });

  expect(getInputReachableInteractions(story, 'root').map((item) => item.id)).toEqual([
    'middle',
    'end',
  ]);
  expect(getAvailableInteractions(story, 'root', []).map((item) => item.id)).toEqual(['middle']);
});

it('explains failed trigger conditions for input-reachable interactions', () => {
  const story = storyFixture();

  expect(getTriggerConditionFailures(story.interactions[2], 'root', [])).toEqual([
    {
      triggerId: 'trigger-end',
      conditionGroupId: 'trigger-end',
      condition: { interactionId: 'root', hasBeenVisited: true },
    },
  ]);
});

it('does not report condition failures when another matching trigger is eligible', () => {
  const story = storyFixture();
  story.interactions[2].triggers.push({
    id: 'trigger-end-unconditional',
    inputInteractionIds: ['root'],
    conditions: [],
  });

  expect(getTriggerConditionFailures(story.interactions[2], 'root', [])).toEqual([]);
});

it('evaluates current-location trigger conditions', () => {
  const story = storyFixture();
  story.locations = [{ id: 'harbor', name: 'Harbor', description: '' }];
  story.interactions[1].triggers[0].conditions = [
    { locationId: 'harbor', isCurrentLocation: true },
  ];

  expect(
    getAvailableInteractions(story, 'root', ['root'], 'harbor').map((item) => item.id),
  ).toContain('middle');
  expect(
    getAvailableInteractions(story, 'root', ['root'], null).map((item) => item.id),
  ).not.toContain('middle');
  expect(getTriggerConditionFailures(story.interactions[1], 'root', [], null)).toEqual([
    {
      triggerId: 'trigger-middle',
      conditionGroupId: 'trigger-middle',
      condition: { locationId: 'harbor', isCurrentLocation: true },
    },
  ]);
});

it('supports triggers that forbid the current location', () => {
  const story = storyFixture();
  story.interactions[1].triggers[0].conditions = [
    { locationId: 'harbor', isCurrentLocation: false },
  ];

  expect(getAvailableInteractions(story, 'root', ['root'], null).map((item) => item.id)).toContain(
    'middle',
  );
  expect(
    getAvailableInteractions(story, 'root', ['root'], 'harbor').map((item) => item.id),
  ).not.toContain('middle');
});

it('evaluates character presence conditions from the current interaction', () => {
  const story = storyFixture();
  story.characters = [{ id: 'mira', name: 'Mira', description: '' }];
  story.interactions[1].triggers[0].conditions = [{ characterId: 'mira', isPresent: true }];

  expect(
    getAvailableInteractions(story, 'root', ['root'], null, ['mira']).map((item) => item.id),
  ).toContain('middle');
  expect(
    getAvailableInteractions(story, 'root', ['root'], null, []).map((item) => item.id),
  ).not.toContain('middle');
  expect(getTriggerConditionFailures(story.interactions[1], 'root', [], null, [])).toEqual([
    {
      triggerId: 'trigger-middle',
      conditionGroupId: 'trigger-middle',
      condition: { characterId: 'mira', isPresent: true },
    },
  ]);
});

it('supports triggers that require a character to be absent', () => {
  const story = storyFixture();
  story.interactions[1].triggers[0].conditions = [{ characterId: 'mira', isPresent: false }];

  expect(
    getAvailableInteractions(story, 'root', ['root'], null, []).map((item) => item.id),
  ).toContain('middle');
  expect(
    getAvailableInteractions(story, 'root', ['root'], null, ['mira']).map((item) => item.id),
  ).not.toContain('middle');
});

it('applies add and set effects in journey order and evaluates stat conditions', () => {
  const story = storyFixture();
  story.characters = [
    {
      id: 'mira',
      name: 'Mira',
      description: '',
      stats: [{ id: 'trust', statDefinitionId: 'trust-definition', initialValue: 2 }],
    },
  ];
  story.statDefinitions = [{ id: 'trust-definition', name: 'Trust' }];
  story.interactions[0].statEffects = [{ statId: 'trust', operation: 'add', value: 3 }];
  story.interactions[1].statEffects = [{ statId: 'trust', operation: 'set', value: 10 }];
  story.interactions[1].triggers[0].conditions = [{ statId: 'trust', operator: 'gte', value: 5 }];

  const afterRoot = getJourneyStatValues(story, ['root']);
  expect(afterRoot).toEqual({ trust: 5 });
  expect(getAvailableInteractions(story, 'root', ['root'], null, [], afterRoot)).toContainEqual(
    story.interactions[1],
  );
  expect(getJourneyStatValues(story, ['root', 'middle'])).toEqual({ trust: 10 });
});

it('applies positive and negative hourly changes before explicit interaction effects', () => {
  const story = storyFixture();
  story.characters = [
    {
      id: 'mira',
      name: 'Mira',
      description: '',
      stats: [
        { id: 'energy', statDefinitionId: 'energy-definition', initialValue: 10 },
        { id: 'trust', statDefinitionId: 'trust-definition', initialValue: 2 },
      ],
    },
  ];
  story.statDefinitions = [
    { id: 'energy-definition', name: 'Energy', changePerHour: -2 },
    { id: 'trust-definition', name: 'Trust', changePerHour: 1 },
  ];
  story.interactions[0].durationMinutes = 90;
  story.interactions[0].statEffects = [{ statId: 'energy', operation: 'add', value: 1 }];

  expect(getJourneyStatValues(story, ['root'])).toEqual({ energy: 8, trust: 3.5 });
  expect(getJourneyStatValues(story, ['root', 'root'])).toEqual({ energy: 6, trust: 5 });
});

it('evaluates typed expression effects against the ordered replay state', () => {
  const story = storyFixture();
  story.statDefinitions = [{ id: 'number-definition', name: 'Number', valueType: 'number' }];
  story.stats = [
    { id: 'score', statDefinitionId: 'number-definition', initialValue: 2 },
    { id: 'bonus', statDefinitionId: 'number-definition', initialValue: 3 },
  ];
  story.interactions[0].statEffects = [
    { statId: 'score', operation: 'set', expression: '@{score} + @{bonus}' },
    { statId: 'bonus', operation: 'set', expression: '@{score} * 2' },
  ];

  expect(getJourneyStatValues(story, ['root'])).toEqual({ score: 5, bonus: 10 });
  story.interactions[0].statEffects = [
    { statId: 'score', operation: 'set', expression: '@{bonus} / 0' },
    { statId: 'bonus', operation: 'set', expression: 'true' },
  ];
  expect(getJourneyStatValues(story, ['root'])).toEqual({ score: 2, bonus: 3 });
});

it('advances time for every interaction visit and across calendar boundaries', () => {
  const story = storyFixture();
  story.startDateTime = '2026-07-26T23:50';
  story.interactions[0].durationMinutes = 15;
  story.interactions[1].durationMinutes = 30;

  expect(addStoryMinutes('2024-02-28T23:50', 20)).toBe('2024-02-29T00:10');
  expect(getJourneyDateTime(story, ['root', 'middle', 'root'])).toBe('2026-07-27T00:50');
});

it('matches several dates, weekdays, and time slots with overnight support', () => {
  const story = storyFixture();
  story.interactions[1].triggers[0].conditions = [
    {
      temporal: {
        dateRanges: [{ startDate: '2026-07-27', endDate: '2026-07-31' }],
        weekdays: ['monday', 'tuesday'],
        timeSlots: [
          { startTime: '09:00', endTime: '12:00' },
          { startTime: '22:00', endTime: '02:00' },
        ],
      },
    },
  ];

  expect(
    getAvailableInteractions(story, 'root', ['root'], null, [], {}, '2026-07-27T10:30'),
  ).toContainEqual(story.interactions[1]);
  expect(
    getAvailableInteractions(story, 'root', ['root'], null, [], {}, '2026-07-28T23:30'),
  ).toContainEqual(story.interactions[1]);
  expect(
    getAvailableInteractions(story, 'root', ['root'], null, [], {}, '2026-07-29T10:30'),
  ).not.toContainEqual(story.interactions[1]);
  expect(
    getAvailableInteractions(story, 'root', ['root'], null, [], {}, '2026-07-27T12:00'),
  ).not.toContainEqual(story.interactions[1]);
});

it('treats exact dates and date ranges as alternatives', () => {
  const story = storyFixture();
  story.interactions[1].triggers[0].conditions = [
    {
      temporal: {
        dates: ['2026-08-15'],
        dateRanges: [{ startDate: '2026-09-01', endDate: '2026-09-03' }],
      },
    },
  ];

  expect(
    getAvailableInteractions(story, 'root', ['root'], null, [], {}, '2026-08-15T08:00'),
  ).toContainEqual(story.interactions[1]);
  expect(
    getAvailableInteractions(story, 'root', ['root'], null, [], {}, '2026-09-02T08:00'),
  ).toContainEqual(story.interactions[1]);
});

it('replays typed effects and evaluates stat conditions without defaulting missing values', () => {
  expectTypedStatConditions(typedStatsFixture());
});

it('keeps independent item stat values per exact instance', () => {
  expectIndependentItemStatReplay(independentItemStatFixture());
});

it('evaluates trigger conditions against the targeted item instance value', () => {
  expectTargetedItemStatConditions(targetedItemStatFixture());
});

it('materializes replayable state while keeping repeated journey visits', () => {
  expect(
    buildReaderProgressState(readerProgressFixture(), ['root', 'middle', 'root'], ['key-1']),
  ).toEqual({
    version: 4,
    randomSeed: 'legacy-reader:story-1',
    journeyInteractionIds: ['root', 'middle', 'root'],
    currentInteractionId: 'root',
    visitedInteractionIds: ['root', 'middle'],
    currentDateTime: '2026-07-27T09:30',
    currentLocationId: 'harbor',
    statValues: { trust: 5 },
    ownedItemIds: ['key-1'],
    itemStatValues: { 'key-1': { 'key-durability': 15 } },
  });
});

it('reconciles deleted interactions, unknown items, and duplicate items', () => {
  const story = storyFixture();
  story.characters = [
    {
      id: 'mira',
      name: 'Mira',
      description: '',
      items: [{ id: 'key-1', itemDefinitionId: 'key-definition' }],
    },
  ];
  story.interactions[0].itemEffects = [{ itemId: 'key-1', operation: 'obtain' }];

  expect(
    buildReaderProgressState(story, ['root', 'deleted', 'middle'], ['key-1', 'unknown', 'key-1']),
  ).toMatchObject({
    journeyInteractionIds: ['root', 'middle'],
    currentInteractionId: 'middle',
    visitedInteractionIds: ['root', 'middle'],
    ownedItemIds: ['key-1'],
  });
});

it('obtains and loses distinct item instances deterministically', () => {
  const story = storyFixture();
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
  story.interactions[0].itemEffects = [
    { itemId: 'key-1', operation: 'obtain' },
    { itemId: 'key-2', operation: 'obtain' },
  ];
  story.interactions[1].itemEffects = [{ itemId: 'key-1', operation: 'lose' }];

  expect(buildReaderProgressState(story, ['root', 'root', 'middle']).ownedItemIds).toEqual([
    'key-2',
  ]);
});

it('resolves character-rooted item trees and ignores disconnected instances', () => {
  expectCharacterRootedItems(characterRootedItemFixture());
});

it('resolves location-rooted item trees during replay', () => {
  const story = storyFixture();
  story.statDefinitions = [
    { id: 'durability-definition', name: 'Durability', valueType: 'number' },
  ];
  story.locations = [
    {
      id: 'home',
      name: 'Home',
      description: '',
      items: [
        { id: 'cabinet-1', itemDefinitionId: 'cabinet-definition' },
        {
          id: 'supply-1',
          itemDefinitionId: 'supply-definition',
          parentItemId: 'cabinet-1',
          relationshipType: 'contained',
        },
      ],
    },
  ];
  story.itemDefinitions = [
    { id: 'cabinet-definition', name: 'Cabinet', description: '' },
    {
      id: 'supply-definition',
      name: 'Supply',
      description: '',
      stats: [
        { id: 'supply-durability', statDefinitionId: 'durability-definition', initialValue: 10 },
      ],
    },
  ];
  story.interactions[0].itemEffects = [{ itemId: 'supply-1', operation: 'obtain' }];

  const progress = buildReaderProgressState(story, ['root']);

  expect(getItemDefinitionIdForInstance(story, 'supply-1')).toBe('supply-definition');
  expect(getItemOwnerIdForInstance(story, 'supply-1')).toBe('home');
  expect(progress.ownedItemIds).toEqual(['supply-1']);
  expect(progress.itemStatValues['supply-1']).toEqual({ 'supply-durability': 10 });
});

it('obtains reusable item definitions and evaluates item ownership conditions', () => {
  const story = storyFixture();
  story.itemDefinitions = [
    { id: 'key-definition', name: 'Key', description: '' },
    { id: 'map-definition', name: 'Map', description: '' },
  ];
  story.characters = [{ id: 'mira', name: 'Mira', description: '' }];
  story.interactions[0].itemEffects = [
    { itemDefinitionId: 'key-definition', characterId: 'mira', operation: 'obtain' },
  ];
  story.interactions[1].itemEffects = [
    { itemDefinitionId: 'key-definition', characterId: 'mira', operation: 'obtain' },
  ];
  story.interactions[2].triggers[0].conditions = [
    { itemDefinitionId: 'key-definition', isOwned: true },
    { itemDefinitionId: 'map-definition', isOwned: false },
  ];

  const progress = buildReaderProgressState(story, ['root', 'middle']);
  expect(progress.ownedItemIds).toHaveLength(2);
  expect(new Set(progress.ownedItemIds).size).toBe(2);
  expect(getItemOwnerIdForInstance(story, progress.ownedItemIds[0])).toBe('mira');
  expect(
    getAvailableInteractions(
      story,
      'middle',
      ['root', 'middle'],
      null,
      [],
      {},
      story.startDateTime,
      ['key-definition', 'key-definition'],
    ).map(({ id }) => id),
  ).toContain('end');
  expect(
    getTriggerConditionFailures(
      story.interactions[2],
      'middle',
      ['root', 'middle'],
      null,
      [],
      {},
      story.startDateTime,
      [],
    ),
  ).toHaveLength(1);
});

it('keeps independent runtime stat values for instances of one item definition', () => {
  const story = storyFixture();
  story.statDefinitions = [{ id: 'durability', name: 'Durability' }];
  story.itemDefinitions = [
    {
      id: 'key-definition',
      name: 'Key',
      description: '',
      stats: [{ id: 'key-durability', statDefinitionId: 'durability', initialValue: 10 }],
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
  story.interactions[0].statEffects = [
    {
      itemId: 'key-1',
      statId: 'key-durability',
      operation: 'add',
      value: -4,
    },
    {
      itemId: 'key-2',
      statId: 'key-durability',
      operation: 'set',
      value: 3,
    },
  ];

  expect(buildReaderProgressState(story, ['root']).itemStatValues).toEqual({
    'key-1': { 'key-durability': 6 },
    'key-2': { 'key-durability': 3 },
  });
});

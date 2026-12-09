import { randomUUID } from 'node:crypto';
import type { Story } from '@paralleax/shared';

export function persistedStory(storyIds: string[]): Story {
  const now = new Date().toISOString();
  const id = `postgres-test-${randomUUID()}`;
  storyIds.push(id);
  return {
    id,
    title: 'PostgreSQL round trip',
    startDateTime: '2026-07-27T09:30',
    createdAt: now,
    updatedAt: now,
    locations: createPersistedLocations(),
    statDefinitions: createPersistedStatDefinitions(),
    stats: createPersistedStats(),
    itemDefinitions: createPersistedItemDefinitions(),
    characters: createPersistedCharacters(),
    graphDecorations: createPersistedGraphDecorations(),
    interactions: createPersistedInteractions(),
  };
}

export function createPersistedLocations(): NonNullable<Story['locations']> {
  return [
    {
      id: 'location-1',
      name: 'Harbor',
      description: 'A quiet harbor.',
      category: 'Coast',
      imageUrl: 'https://images.example/harbor.png',
      stats: [
        {
          id: 'weather-stat',
          statDefinitionId: 'weather-definition',
          initialValue: 'calm',
        },
      ],
    },
  ];
}

export function createPersistedStatDefinitions(): NonNullable<Story['statDefinitions']> {
  return [
    { id: 'alarm-definition', name: 'Alarm', valueType: 'boolean' },
    {
      id: 'courage-definition',
      name: 'Courage',
      valueType: 'number',
      changePerHour: 2,
    },
    { id: 'weather-definition', name: 'Weather', valueType: 'string' },
    { id: 'charge-definition', name: 'Charge', valueType: 'number' },
    {
      id: 'definition-1',
      name: 'Trust',
      valueType: 'number',
      category: 'Relationships',
      imageUrl: 'https://images.example/trust.svg',
      changePerHour: -0.5,
    },
  ];
}

export function createPersistedStats(): NonNullable<Story['stats']> {
  return [
    {
      id: 'alarm-stat',
      statDefinitionId: 'alarm-definition',
      initialValue: false,
    },
  ];
}

export function createPersistedItemDefinitions(): NonNullable<Story['itemDefinitions']> {
  return [
    {
      id: 'item-definition-1',
      name: 'Key',
      description: 'A brass key.',
      category: 'Quest items',
      imageUrl: 'https://images.example/key.png',
      stats: [
        {
          id: 'charge-stat',
          statDefinitionId: 'charge-definition',
          initialValue: 10,
        },
      ],
    },
  ];
}

export function createPersistedCharacters(): NonNullable<Story['characters']> {
  return [
    {
      id: 'character-1',
      name: 'Mira',
      description: 'An investigator.',
      category: 'Allies',
      imageUrl: 'https://images.example/mira.png',
      stats: [
        {
          id: 'courage-stat',
          statDefinitionId: 'courage-definition',
          initialValue: 1,
        },
        { id: 'stat-1', statDefinitionId: 'definition-1', initialValue: 2 },
      ],
      items: [
        { id: 'item-1', itemDefinitionId: 'item-definition-1' },
        { id: 'item-2', itemDefinitionId: 'item-definition-1' },
      ],
    },
  ];
}

export function createPersistedGraphDecorations(): NonNullable<Story['graphDecorations']> {
  return [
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
}

export function createPersistedInteractions(): Story['interactions'] {
  return [createPersistedFirstInteraction(), createPersistedSecondInteraction()];
}

export function createPersistedFirstInteraction(): Story['interactions'][number] {
  return {
    id: 'interaction-1',
    title: 'Original title',
    body: 'Original content',
    position: { x: 80, y: 120 },
    locationId: 'location-1',
    characterIds: ['character-1'],
    statEffects: [
      { statId: 'stat-1', operation: 'add', value: 1 },
      {
        statId: 'alarm-stat',
        operation: 'set',
        value: true,
      },
      {
        statId: 'courage-stat',
        operation: 'add',
        value: 2,
      },
      {
        statId: 'charge-stat',
        itemId: 'item-1',
        operation: 'add',
        value: -1,
      },
    ],
    itemEffects: [{ itemId: 'item-1', operation: 'obtain' }],
    durationMinutes: 45,
    triggers: [{ id: 'trigger-1', inputInteractionIds: [], conditions: [] }],
  };
}

export function createPersistedSecondInteraction(): Story['interactions'][number] {
  return {
    id: 'interaction-2',
    title: 'Next scene',
    body: 'A linked scene',
    position: { x: 320, y: 120 },
    triggers: [
      {
        id: 'trigger-2',
        inputInteractionIds: ['interaction-1'],
        timerSeconds: 12,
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
  };
}

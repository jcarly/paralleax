
import type { Story } from '@paralleax/shared';
import { ownerId } from './stories.repository.test-db';

export function story(id = 'story-1'): Story {
  return {
    id,
    title: 'Repository story',
    startDateTime: '2026-01-01T08:00',
    interactions: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

export function firstRequired<T>(values: T[] | undefined, description: string): T {
  const value = values?.at(0);
  if (value === undefined) {
    throw new Error(`Expected ${description}`);
  }
  return value;
}

export function requiredStringParameter(values: unknown[] | undefined, index: number): string {
  const value = values?.[index];
  if (typeof value !== 'string') {
    throw new Error(`Expected SQL parameter ${index} to be a string`);
  }
  return value;
}

export function graphStory(): Story {
  const saved = story();
  saved.graphDecorations = createGraphDecorations();
  saved.locations = createLocations();
  saved.statDefinitions = createStatDefinitions();
  saved.itemDefinitions = createItemDefinitions();
  saved.characters = createCharacters();
  saved.interactions = createInteractions();
  return saved;
}

export function createGraphDecorations(): NonNullable<Story['graphDecorations']> {
  return [
    {
      id: 'frame-1',
      kind: 'frame',
      position: { x: 5, y: 15 },
      color: '#5b6ee1',
      width: 420,
      height: 240,
    },
    {
      id: 'text-1',
      kind: 'text',
      position: { x: 25, y: 35 },
      color: '#273043',
      text: 'Act one',
      fontSize: 32,
      fontFamily: 'sans',
      fontWeight: 'bold',
      fontStyle: 'italic',
    },
  ];
}

export function createLocations(): NonNullable<Story['locations']> {
  return [{ id: 'location-1', name: 'Harbor', description: 'A quiet harbor.', category: 'Coast' }];
}

export function createStatDefinitions(): NonNullable<Story['statDefinitions']> {
  return [
    {
      id: 'definition-1',
      name: 'Trust',
      valueType: 'number',
      category: 'Relationships',
      changePerHour: -0.5,
    },
  ];
}

export function createItemDefinitions(): NonNullable<Story['itemDefinitions']> {
  return [
    {
      id: 'item-definition-1',
      name: 'Key',
      description: 'A brass key.',
      category: 'Quest items',
      stats: [{ id: 'item-stat-1', statDefinitionId: 'definition-1', initialValue: 8 }],
    },
  ];
}

export function createCharacters(): NonNullable<Story['characters']> {
  return [
    {
      id: 'character-1',
      name: 'Mira',
      description: 'An investigator.',
      category: 'Allies',
      stats: [{ id: 'stat-1', statDefinitionId: 'definition-1', initialValue: 2 }],
      items: [
        { id: 'item-1', itemDefinitionId: 'item-definition-1' },
        { id: 'item-2', itemDefinitionId: 'item-definition-1' },
      ],
    },
  ];
}

export function createInteractions(): NonNullable<Story['interactions']> {
  return [createGraphFirstInteraction(), createGraphSecondInteraction()];
}

export function createGraphFirstInteraction(): Story['interactions'][number] {
  return {
    id: 'interaction-1',
    title: 'Start',
    body: 'Begin here',
    position: { x: 10, y: 20 },
    locationId: 'location-1',
    characterIds: ['character-1'],
    statEffects: [
      { statId: 'stat-1', operation: 'add', value: 1 },
      { itemId: 'item-1', statId: 'item-stat-1', operation: 'add', value: -1 },
    ],
    itemEffects: [{ itemId: 'item-1', operation: 'obtain' }],
    durationMinutes: 15,
    triggers: [{ id: 'trigger-1', inputInteractionIds: [], conditions: [] }],
  };
}

export function createGraphSecondInteraction(): Story['interactions'][number] {
  return {
    id: 'interaction-2',
    title: 'Next',
    body: 'Continue here',
    position: { x: 30, y: 40 },
    durationMinutes: 0,
    triggers: [
      {
        id: 'trigger-2',
        inputInteractionIds: ['interaction-1'],
        conditions: [{ interactionId: 'interaction-1', hasBeenVisited: true }],
        position: { x: 220, y: 160 },
      },
    ],
  };
}

export function storyRow(value = story()) {
  return {
    id: value.id,
    revision: value.revision ?? 1,
    title: value.title,
    creator_user_id: ownerId,
    owner_email: 'owner@example.com',
    owner_display_name: 'Owner',
    visibility: 'private',
    edit_policy: 'owner',
    comment_policy: 'editors',
    actor_id: ownerId,
    actor_role: 'user',
    collaborator_role: null,
    start_date_time: value.startDateTime,
    created_at: new Date(value.createdAt),
    updated_at: new Date(value.updatedAt),
  };
}

export type InvalidDecorationCase = {
  kind: 'frame' | 'text';
  width: number | null;
  height: number | null;
  text_content: string | null;
  font_size: number | null;
  font_family: string | null;
  font_weight: string | null;
  font_style: string | null;
  expectedError: string;
};

export const invalidDecorationCases: InvalidDecorationCase[] = [
  {
    kind: 'frame',
    width: null,
    height: 240,
    text_content: null,
    font_size: null,
    font_family: null,
    font_weight: null,
    font_style: null,
    expectedError: 'Invalid persisted frame decoration: dimensions are missing',
  },
  {
    kind: 'text',
    width: null,
    height: null,
    text_content: 'Act one',
    font_size: null,
    font_family: 'sans',
    font_weight: 'bold',
    font_style: 'italic',
    expectedError: 'Invalid persisted text decoration: content or style is missing',
  },
];

export function invalidDecorationRow(storyId: string, decoration: InvalidDecorationCase) {
  return {
    id: `${decoration.kind}-1`,
    story_id: storyId,
    kind: decoration.kind,
    position_x: 5,
    position_y: 15,
    width: decoration.width,
    height: decoration.height,
    text_content: decoration.text_content,
    color: '#273043',
    font_size: decoration.font_size,
    font_family: decoration.font_family,
    font_weight: decoration.font_weight,
    font_style: decoration.font_style,
    sort_order: 0,
  };
}

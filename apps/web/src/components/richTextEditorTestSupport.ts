import type { Story } from '@paralleax/shared';

export function variableStoryFixture(): Story {
  return {
    id: 'demo',
    title: 'Demo',
    statDefinitions: [
      { id: 'score-definition', name: 'Score' },
      { id: 'health-definition', name: 'Health' },
      { id: 'danger-definition', name: 'Danger' },
      { id: 'charge-definition', name: 'Charge' },
    ],
    stats: [{ id: 'score', statDefinitionId: 'score-definition', initialValue: 0 }],
    characters: [
      {
        id: 'mira',
        name: 'Mira',
        description: '',
        stats: [{ id: 'health', statDefinitionId: 'health-definition', initialValue: 10 }],
        items: [
          { id: 'bag', itemDefinitionId: 'bag-definition' },
          {
            id: 'battery',
            itemDefinitionId: 'battery-definition',
            parentItemId: 'bag',
            relationshipType: 'contained',
          },
        ],
      },
    ],
    locations: [
      {
        id: 'lab',
        name: 'Lab',
        description: '',
        stats: [{ id: 'danger', statDefinitionId: 'danger-definition', initialValue: 1 }],
      },
    ],
    itemDefinitions: [
      { id: 'bag-definition', name: 'Bag', description: '' },
      {
        id: 'battery-definition',
        name: 'Battery',
        description: '',
        stats: [{ id: 'charge', statDefinitionId: 'charge-definition', initialValue: 3 }],
      },
    ],
    interactions: [],
    createdAt: '2026-08-30T00:00:00.000Z',
    updatedAt: '2026-08-30T00:00:00.000Z',
  };
}

export function conditionalTextStoryFixture(): Story {
  return {
    id: 'conditional-story',
    title: 'Conditional story',
    interactions: [
      {
        id: 'root',
        title: 'Root',
        body: '',
        position: { x: 0, y: 0 },
        triggers: [],
      },
      {
        id: 'next',
        title: 'Next',
        body: '',
        position: { x: 0, y: 100 },
        triggers: [],
      },
    ],
    createdAt: '2026-08-30T00:00:00.000Z',
    updatedAt: '2026-08-30T00:00:00.000Z',
  };
}

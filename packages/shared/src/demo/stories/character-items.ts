import type { Story } from '../../model/index.js';
import { buildDemoStory, buildDemoTrigger, demoEntityId } from '../builders.js';

type DemoId = (localId: string) => string;

export function createCharacterItemsDemoStory(storyId: string, timestamp: string): Story {
  const id: DemoId = (localId) => demoEntityId(storyId, localId);
  return buildDemoStory(storyId, timestamp, {
    title: 'Demo 4: character stats and simple items',
    statDefinitions: createCharacterItemStatDefinitions(id),
    itemDefinitions: createCharacterItemDefinitions(id),
    characters: createMaraCharacter(id),
    interactions: [
      ...createExpeditionInteractions(storyId, id),
      ...createRuinsRouteInteractions(storyId, id),
    ],
  });
}

function createCharacterItemStatDefinitions(id: DemoId): NonNullable<Story['statDefinitions']> {
  return [
    { id: id('courage-definition'), name: 'Courage', valueType: 'number' },
    { id: id('injured-definition'), name: 'Injured', valueType: 'boolean' },
  ];
}

function createCharacterItemDefinitions(id: DemoId): NonNullable<Story['itemDefinitions']> {
  return [
    {
      id: id('lantern-definition'),
      name: 'Explorer lantern',
      description: 'A reliable lantern with a protected flame.',
    },
    {
      id: id('map-definition'),
      name: 'Ruins map',
      description: 'A hand-drawn plan of the upper galleries.',
    },
  ];
}

function createMaraCharacter(id: DemoId): NonNullable<Story['characters']> {
  const lanternDefinition = id('lantern-definition');
  const mapDefinition = id('map-definition');
  return [
    {
      id: id('mara'),
      name: 'Mara',
      description: 'An archaeologist preparing to enter the cliffside ruins.',
      isPlayable: true,
      stats: [
        {
          id: id('mara-courage'),
          statDefinitionId: id('courage-definition'),
          initialValue: 2,
        },
        {
          id: id('mara-injured'),
          statDefinitionId: id('injured-definition'),
          initialValue: false,
        },
      ],
      items: [
        { id: id('mara-lantern'), itemDefinitionId: lanternDefinition },
        { id: id('mara-map'), itemDefinitionId: mapDefinition },
      ],
    },
  ];
}

function createExpeditionInteractions(storyId: string, id: DemoId): Story['interactions'] {
  const mara = id('mara');
  const courage = id('mara-courage');
  return [
    {
      id: id('prepare'),
      title: 'Prepare the expedition',
      body: 'Mara can carry one tool into the unstable ruins.',
      position: { x: 600, y: 20 },
      characterIds: [mara],
      triggers: [buildDemoTrigger(storyId, 'prepare', [])],
    },
    {
      id: id('take-lantern'),
      title: 'Take the explorer lantern',
      body: 'The familiar light gives Mara confidence.',
      position: { x: 300, y: 270 },
      characterIds: [mara],
      statEffects: [{ statId: courage, operation: 'add', value: 2 }],
      itemEffects: [{ itemId: id('mara-lantern'), operation: 'obtain' }],
      triggers: [buildDemoTrigger(storyId, 'take-lantern', [id('prepare')])],
    },
    {
      id: id('take-map'),
      title: 'Take the ruins map',
      body: 'The map reveals a longer route through the upper galleries.',
      position: { x: 900, y: 270 },
      characterIds: [mara],
      itemEffects: [{ itemId: id('mara-map'), operation: 'obtain' }],
      triggers: [buildDemoTrigger(storyId, 'take-map', [id('prepare')])],
    },
    {
      id: id('entrance'),
      title: 'Enter the ruins',
      body: 'Dust drifts through the entrance chamber as the stone settles.',
      position: { x: 600, y: 510 },
      characterIds: [mara],
      triggers: [buildDemoTrigger(storyId, 'entrance', [id('take-lantern'), id('take-map')])],
    },
  ];
}

function createRuinsRouteInteractions(storyId: string, id: DemoId): Story['interactions'] {
  return [
    createDarkGalleryInteraction(storyId, id),
    createMappedRouteInteraction(storyId, id),
    createRetreatInteraction(storyId, id),
  ];
}

function createDarkGalleryInteraction(storyId: string, id: DemoId): Story['interactions'][number] {
  const mara = id('mara');
  const courage = id('mara-courage');
  const injured = id('mara-injured');
  const lanternDefinition = id('lantern-definition');
  return {
    id: id('dark-gallery'),
    title: 'Cross the dark gallery',
    body: 'With enough courage and a lantern, Mara crosses before the ceiling shifts.',
    position: { x: 250, y: 760 },
    characterIds: [mara],
    statEffects: [{ statId: injured, operation: 'set', value: true }],
    triggers: [
      buildDemoTrigger(
        storyId,
        'dark-gallery',
        [id('entrance')],
        [
          { itemDefinitionId: lanternDefinition, isOwned: true },
          { statId: courage, operator: 'gte', value: 3 },
        ],
      ),
    ],
  };
}

function createMappedRouteInteraction(storyId: string, id: DemoId): Story['interactions'][number] {
  return {
    id: id('mapped-route'),
    title: 'Follow the mapped route',
    body: 'The map leads Mara around the unstable gallery.',
    position: { x: 600, y: 760 },
    characterIds: [id('mara')],
    statEffects: [{ statId: id('mara-courage'), operation: 'add', value: 1 }],
    triggers: [
      buildDemoTrigger(
        storyId,
        'mapped-route',
        [id('entrance')],
        [{ itemDefinitionId: id('map-definition'), isOwned: true }],
      ),
    ],
  };
}

function createRetreatInteraction(storyId: string, id: DemoId): Story['interactions'][number] {
  return {
    id: id('retreat'),
    title: 'Retreat from the ruins',
    body: 'Without enough confidence, Mara returns to camp.',
    position: { x: 950, y: 760 },
    characterIds: [id('mara')],
    triggers: [
      buildDemoTrigger(
        storyId,
        'retreat',
        [id('entrance')],
        [{ statId: id('mara-courage'), operator: 'lt', value: 3 }],
      ),
    ],
  };
}
